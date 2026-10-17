import { NextRequest } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { getAuthContext, requirePermission } from "@/lib/rbac";
import { writeAudit } from "@/lib/audit";
import { issueTaxInvoice, InvoiceError } from "@/lib/order-invoices";
import { ok, fail, handleError } from "@/lib/api";

const schema = z.object({
  locationId: z.string().uuid().optional(),
});

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const ctx = await getAuthContext();
    requirePermission(ctx, "orders.invoice");

    const { id } = await params;
    const input = schema.parse(await req.json().catch(() => ({})));

    // Location picker: use provided, or first accessible
    const locationId = input.locationId ?? ctx.locationIds[0];
    if (!locationId) return fail("No location available", 400);
    if (!ctx.locationIds.includes(locationId)) {
      return fail("No access to this location", 403);
    }

    try {
      const result = await prisma.$transaction(
        async (tx) =>
          issueTaxInvoice(tx, {
            businessId: ctx.session.businessId,
            orderId: id,
            userId: ctx.session.userId,
            locationId,
          }),
        { isolationLevel: "Serializable" }
      );

      await writeAudit({
        businessId: ctx.session.businessId,
        userId: ctx.session.userId,
        action: "order.issue_tax_invoice",
        entityType: "Order",
        entityId: id,
        afterData: {
          saleId: result.saleId,
          invoiceNumber: result.invoiceNumber,
          locationId,
        },
      });

      return ok(result);
    } catch (e) {
      if (e instanceof InvoiceError) return fail(e.message, e.status);
      throw e;
    }
  } catch (e) {
    return handleError(e);
  }
}
