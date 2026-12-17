import { NextRequest } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { getAuthContext, requirePermission } from "@/lib/rbac";
import { finalizeSale, SaleValidationError } from "@/lib/sales";
import { writeAudit } from "@/lib/audit";
import { notifyLowStockAfterMovement } from "@/lib/notification-hooks";
import { ok, created, fail, handleError } from "@/lib/api";

// ── POST ────────────────────────────────────────────
const saleSchema = z.object({
  idempotencyKey: z.string().uuid(),
  locationId: z.string().uuid(),
  customerId: z.string().uuid().nullable().optional(),
  notes: z.string().optional(),
  items: z
    .array(
      z.object({
        variantId: z.string().uuid(),
        quantity: z.coerce.number().positive(),
        unitPrice: z.coerce.number().nonnegative().optional(),
        discount: z.coerce.number().nonnegative().optional(),
        remark: z.string().max(50).optional().nullable(),
        soldCartons: z.number().int().nonnegative().optional().nullable(),
        soldPieces: z.number().int().nonnegative().optional().nullable(),
        piecesPerCartonSnap: z.number().int().positive().optional().nullable(),
        piecePrice: z.coerce.number().nonnegative().optional().nullable(),
      })
    )
    .min(1),
  payments: z
    .array(
      z.object({
        method: z.enum(["cash", "transfer", "pos"]),
        amount: z.coerce.number().nonnegative(),
        reference: z.string().optional(),
      })
    )
    .default([]),
});

export async function POST(req: NextRequest) {
  try {
    const ctx = await getAuthContext();
    requirePermission(ctx, "sales.create");

    const body = await req.json();
    const input = saleSchema.parse(body);

    // Branch access
    if (!ctx.locationIds.includes(input.locationId)) {
      return fail("You don't have access to this branch", 403);
    }

    try {
      const result = await prisma.$transaction(
        async (tx) =>
          finalizeSale(tx, {
            businessId: ctx.session.businessId,
            locationId: input.locationId,
            cashierId: ctx.session.userId,
            customerId: input.customerId ?? null,
            items: input.items,
            payments: input.payments,
            notes: input.notes,
            idempotencyKey: input.idempotencyKey,
            hasCreditPermission: ctx.permissions.has("credit.sale"),
          }),
        { isolationLevel: "Serializable" }
      );

      // Best-effort: low-stock notifications (never fails the request)
      if (!result.idempotentReplay) {
        try {
          const variantIds = Array.from(
            new Set(input.items.map((i) => i.variantId))
          );
          await notifyLowStockAfterMovement(
            prisma,
            ctx.session.businessId,
            input.locationId,
            variantIds
          );
        } catch (e) {
          console.error("[notifications] low-stock hook failed:", e);
        }
      }

      // Best-effort: audit
      await writeAudit({
        businessId: ctx.session.businessId,
        userId: ctx.session.userId,
        action: "sale.finalize",
        entityType: "Sale",
        entityId: result.saleId,
        afterData: {
          invoiceNumber: result.invoiceNumber,
          total: result.total,
          paidTotal: result.paidTotal,
          balanceDue: result.balanceDue,
        },
        ipAddress: req.headers.get("x-forwarded-for"),
        userAgent: req.headers.get("user-agent"),
      });

      return created(result);
    } catch (e) {
      if (e instanceof SaleValidationError) {
        return fail(e.message, e.status);
      }
      // Safety net: any error mentioning "insufficient stock" is a 400,
      // not a server error.
      if (
        e instanceof Error &&
        /insufficient stock/i.test(e.message)
      ) {
        return fail(e.message, 400);
      }
      throw e;
    }
  } catch (e) {
    return handleError(e);
  }
}

// ── GET ─────────────────────────────────────────────
export async function GET(req: NextRequest) {
  try {
    const ctx = await getAuthContext();
    requirePermission(ctx, "sales.view");

    const sp = req.nextUrl.searchParams;
    const locationId = sp.get("locationId") || undefined;
    const status = sp.get("status") || undefined;
    const q = sp.get("q")?.trim() || "";
    const from = sp.get("from") || undefined;
    const to = sp.get("to") || undefined;
    const remark = sp.get("remark") || undefined;

    if (locationId && !ctx.locationIds.includes(locationId)) return ok([]);
    const allowedLocationIds = locationId ? [locationId] : ctx.locationIds;

    const sales = await prisma.sale.findMany({
      where: {
        businessId: ctx.session.businessId,
        locationId: { in: allowedLocationIds },
        ...(status ? { status } : {}),
        ...(from || to
          ? {
              createdAt: {
                ...(from ? { gte: new Date(from) } : {}),
                ...(to ? { lte: new Date(to) } : {}),
              },
            }
          : {}),
        ...(q
          ? {
              OR: [
                { invoiceNumber: { contains: q, mode: "insensitive" } },
                { customer: { name: { contains: q, mode: "insensitive" } } },
              ],
            }
          : {}),
        ...(remark
          ? { lines: { some: { remark } } }
          : {}),
      },
      include: {
        location: { select: { id: true, name: true, code: true } },
        cashier: { select: { id: true, name: true } },
        customer: { select: { id: true, name: true } },
        _count: { select: { lines: true, payments: true } },
        lines: { select: { remark: true } },
      },
      orderBy: { createdAt: "desc" },
      take: 200,
    });

    return ok(
      sales.map((s) => {
        // Distinct remark tags for this sale — quantity was removed because
        // piece-tracked lines sum in PIECES while legacy lines sum in cartons,
        // so "China×13" was ambiguous (13 pieces? 13 cartons?).
        const remarkSet = new Set<string>();
        for (const l of s.lines) {
          remarkSet.add(l.remark ?? "Unmarked");
        }
        const remarks = Array.from(remarkSet).join(", ");

        return {
        id: s.id,
        invoiceNumber: s.invoiceNumber,
        status: s.status,
        location: s.location,
        cashier: s.cashier,
        customer: s.customer,
        subtotal: Number(s.subtotal),
        discountTotal: Number(s.discountTotal),
        total: Number(s.total),
        paidTotal: Number(s.paidTotal),
        balanceDue: Number(s.balanceDue),
        linesCount: s._count.lines,
        paymentsCount: s._count.payments,
        remarks,
        createdAt: s.createdAt,
        };
      })
    );
  } catch (e) {
    return handleError(e);
  }
}
