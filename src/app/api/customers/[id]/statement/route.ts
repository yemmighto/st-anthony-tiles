import { NextRequest } from "next/server";
import { prisma } from "@/lib/db";
import { getAuthContext } from "@/lib/rbac";
import { ok, fail, handleError } from "@/lib/api";

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const ctx = await getAuthContext();
    if (!ctx) return fail("Unauthorized", 401);
    const { id } = await params;

    const customer = await prisma.customer.findFirst({
      where: { id, businessId: ctx.session.businessId },
    });
    if (!customer) return fail("Customer not found", 404);

    const [sales, payments] = await Promise.all([
      prisma.sale.findMany({
        where: { customerId: id, status: "finalized" },
        select: {
          id: true,
          invoiceNumber: true,
          createdAt: true,
          total: true,
          paidTotal: true,
          balanceDue: true,
          location: { select: { name: true } },
        },
        orderBy: { createdAt: "asc" },
      }),
      prisma.customerPayment.findMany({
        where: { customerId: id, businessId: ctx.session.businessId },
        select: {
          id: true,
          createdAt: true,
          amount: true,
          method: true,
          reference: true,
          notes: true,
          receivedByUser: { select: { name: true } },
          allocations: {
            include: {
              sale: { select: { invoiceNumber: true } },
              openingBalance: { select: { id: true, notes: true } },
            },
          },
        },
        orderBy: { createdAt: "asc" },
      }),
    ]);

    return ok({
      customer: {
        id: customer.id,
        name: customer.name,
        phone: customer.phone,
        email: customer.email,
        address: customer.address,
        creditLimit: customer.creditLimit ? Number(customer.creditLimit) : null,
      },
      sales: sales.map((s) => ({
        id: s.id,
        invoiceNumber: s.invoiceNumber,
        date: s.createdAt,
        location: s.location.name,
        total: Number(s.total),
        paidTotal: Number(s.paidTotal),
        balanceDue: Number(s.balanceDue),
      })),
      payments: payments.map((p) => ({
        id: p.id,
        date: p.createdAt,
        amount: Number(p.amount),
        method: p.method,
        reference: p.reference,
        notes: p.notes,
        receivedBy: p.receivedByUser.name,
        allocations: p.allocations.map((a) => ({
          kind: a.saleId ? "sale" : "opening_balance",
          id: a.saleId ?? a.openingBalanceId!,
          invoiceNumber: a.sale?.invoiceNumber ?? null,
          label: a.sale
            ? a.sale.invoiceNumber
            : `Opening balance${a.openingBalance?.notes ? ` — ${a.openingBalance.notes}` : ""}`,
          amount: Number(a.amountAllocated),
        })),
      })),
    });
  } catch (e) {
    return handleError(e);
  }
}
