import { NextRequest } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { getAuthContext, requirePermission } from "@/lib/rbac";
import { writeAudit } from "@/lib/audit";
import { ok, created, fail, handleError } from "@/lib/api";
import { dec } from "@/lib/money";

const createSchema = z.object({
  sourceLocationId: z.string().uuid(),
  destinationLocationId: z.string().uuid(),
  notes: z.string().optional(),
  lines: z
    .array(
      z.object({
        productVariantId: z.string().uuid(),
        requestedQty: z.coerce.number().positive(),
        notes: z.string().optional(),
      })
    )
    .min(1),
});

export async function GET(req: NextRequest) {
  try {
    const ctx = await getAuthContext();
    requirePermission(ctx, "inventory.view");

    const status = req.nextUrl.searchParams.get("status") || undefined;
    const transfers = await prisma.stockTransfer.findMany({
      where: {
        businessId: ctx.session.businessId,
        AND: [
          { OR: [
            { sourceLocationId: { in: ctx.locationIds } },
            { destinationLocationId: { in: ctx.locationIds } },
          ] },
          status ? { status } : {},
        ],
      },
      include: {
        sourceLocation: { select: { id: true, name: true, code: true } },
        destinationLocation: { select: { id: true, name: true, code: true } },
        lines: { select: { id: true, requestedQty: true, dispatchedQty: true, receivedQty: true, discrepancyQty: true } },
      },
      orderBy: { createdAt: "desc" },
      take: 200,
    });

    return ok(
      transfers.map((t) => ({
        id: t.id,
        transferNumber: t.transferNumber,
        status: t.status,
        source: t.sourceLocation,
        destination: t.destinationLocation,
        linesCount: t.lines.length,
        createdAt: t.createdAt,
        dispatchedAt: t.dispatchedAt,
        receivedAt: t.receivedAt,
      }))
    );
  } catch (e) {
    return handleError(e);
  }
}

export async function POST(req: NextRequest) {
  try {
    const ctx = await getAuthContext();
    requirePermission(ctx, "transfer.create");
    const input = createSchema.parse(await req.json());

    if (input.sourceLocationId === input.destinationLocationId) {
      return fail("Source and destination cannot be the same", 400);
    }
    if (!ctx.locationIds.includes(input.sourceLocationId)) {
      return fail("No access to source branch", 403);
    }
    // Destination can be any active location in this business — the user
    // does not need operational access to it, only source access.
    const destination = await prisma.location.findFirst({
      where: {
        id: input.destinationLocationId,
        businessId: ctx.session.businessId,
        status: "active",
      },
      select: { id: true },
    });
    if (!destination) {
      return fail("Destination branch not found or inactive", 404);
    }

    // Validate variants
    const variantIds = input.lines.map((l) => l.productVariantId);
    const found = await prisma.productVariant.findMany({
      where: { id: { in: variantIds }, product: { businessId: ctx.session.businessId } },
      select: { id: true },
    });
    if (found.length !== new Set(variantIds).size) {
      return fail("One or more product variants are invalid", 400);
    }

    // Increment transfer sequence
    const seqRows = await prisma.$queryRaw<Array<{ transferSeq: number }>>`
      UPDATE "businesses" SET "transferSeq" = "transferSeq" + 1
      WHERE id = ${ctx.session.businessId}
      RETURNING "transferSeq"
    `;
    if (!seqRows.length) return fail("Business not found", 500);
    const seq = seqRows[0].transferSeq;
    const transferNumber = `TRF-${String(seq).padStart(6, "0")}`;

    const transfer = await prisma.stockTransfer.create({
      data: {
        businessId: ctx.session.businessId,
        transferNumber,
        sourceLocationId: input.sourceLocationId,
        destinationLocationId: input.destinationLocationId,
        status: "draft",
        notes: input.notes || null,
        requestedBy: ctx.session.userId,
      },
    });

    await prisma.stockTransferLine.createMany({
      data: input.lines.map((l) => ({
        transferId: transfer.id,
        productVariantId: l.productVariantId,
        requestedQty: dec(l.requestedQty),
        notes: l.notes || null,
      })),
    });

    await writeAudit({
      businessId: ctx.session.businessId,
      userId: ctx.session.userId,
      action: "transfer.create",
      entityType: "StockTransfer",
      entityId: transfer.id,
      afterData: { transferNumber },
    });

    return created({ id: transfer.id, transferNumber });
  } catch (e) {
    return handleError(e);
  }
}
