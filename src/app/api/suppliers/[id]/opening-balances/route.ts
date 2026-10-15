import { NextRequest } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { getAuthContext, requirePermission } from "@/lib/rbac";
import { writeAudit } from "@/lib/audit";
import { createSupplierOpeningBalance, OpeningBalanceError } from "@/lib/opening-balances";
import { ok, created, fail, handleError } from "@/lib/api";

const createSchema = z.object({
  amount: z.coerce.number().refine((n) => n !== 0, "Amount cannot be zero"),
  asOfDate: z.string().optional().nullable(),
  notes: z.string().optional().nullable(),
});

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const ctx = await getAuthContext();
    if (!ctx) return fail("Unauthorized", 401);
    if (
      !ctx.permissions.has("purchase.view") &&
      !ctx.permissions.has("supplier.opening_balance.manage")
    ) {
      return fail("Forbidden", 403);
    }
    const { id } = await params;

    const supplier = await prisma.supplier.findFirst({
      where: { id, businessId: ctx.session.businessId },
      select: { id: true },
    });
    if (!supplier) return fail("Supplier not found", 404);

    const rows = await prisma.supplierOpeningBalance.findMany({
      where: { supplierId: id, businessId: ctx.session.businessId },
      include: {
        createdByUser: { select: { name: true } },
        paymentAllocations: { select: { amountAllocated: true } },
      },
      orderBy: { createdAt: "desc" },
    });

    return ok(
      rows.map((r) => {
        const allocated = r.paymentAllocations.reduce(
          (s, a) => s + Number(a.amountAllocated),
          0
        );
        const amount = Number(r.amount);
        return {
          id: r.id,
          amount,
          allocated,
          remaining: Math.max(0, amount - allocated),
          asOfDate: r.asOfDate,
          notes: r.notes,
          createdBy: r.createdByUser.name,
          createdAt: r.createdAt,
        };
      })
    );
  } catch (e) {
    return handleError(e);
  }
}

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const ctx = await getAuthContext();
    requirePermission(ctx, "supplier.opening_balance.manage");
    const { id } = await params;
    const input = createSchema.parse(await req.json());

    try {
      const result = await prisma.$transaction(async (tx) =>
        createSupplierOpeningBalance(tx, {
          businessId: ctx.session.businessId,
          supplierId: id,
          amount: input.amount,
          asOfDate: input.asOfDate ? new Date(input.asOfDate) : null,
          notes: input.notes ?? null,
          userId: ctx.session.userId,
        })
      );

      await writeAudit({
        businessId: ctx.session.businessId,
        userId: ctx.session.userId,
        action: "supplier.opening_balance.created",
        entityType: "SupplierOpeningBalance",
        entityId: result.id,
        afterData: { supplierId: id, amount: input.amount, notes: input.notes ?? null },
      });

      return created(result);
    } catch (e) {
      if (e instanceof OpeningBalanceError) return fail(e.message, e.status);
      throw e;
    }
  } catch (e) {
    return handleError(e);
  }
}
