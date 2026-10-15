import { NextRequest } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { getAuthContext } from "@/lib/rbac";
import { writeAudit } from "@/lib/audit";
import { ok, fail, handleError } from "@/lib/api";

const patchSchema = z.object({
  name: z.string().min(2).optional(),
  phone: z.string().optional().nullable(),
  email: z.string().email().optional().nullable().or(z.literal("")),
  address: z.string().optional().nullable(),
  creditLimit: z.coerce.number().nonnegative().optional().nullable(),
  status: z.enum(["active", "disabled"]).optional(),
});

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const ctx = await getAuthContext();
    if (!ctx) return fail("Unauthorized", 401);
    const { id } = await params;

    const customer = await prisma.customer.findFirst({
      where: { id, businessId: ctx.session.businessId },
      include: {
        sales: {
          where: { status: "finalized" },
          select: { balanceDue: true },
        },
        openingBalances: {
          select: {
            amount: true,
            paymentAllocations: { select: { amountAllocated: true } },
          },
        },
        creditNotes: {
          where: { status: "open" },
          select: { remaining: true },
        },
      },
    });
    if (!customer) return fail("Customer not found", 404);

    const salesDebt = customer.sales.reduce((s, x) => s + Number(x.balanceDue), 0);
    const openingDebt = customer.openingBalances.reduce((s, x) => {
      const allocated = x.paymentAllocations.reduce((a, p) => a + Number(p.amountAllocated), 0);
      return s + Number(x.amount) - allocated;
    }, 0);
    const credits = customer.creditNotes.reduce((s, x) => s + Number(x.remaining), 0);
    const unallocated = Number(customer.unallocatedCredit ?? 0);
    const debt = Math.round((openingDebt + salesDebt - credits - unallocated) * 100) / 100;

    return ok({
      id: customer.id,
      name: customer.name,
      phone: customer.phone,
      email: customer.email,
      address: customer.address,
      creditLimit: customer.creditLimit ? Number(customer.creditLimit) : null,
      status: customer.status,
      currentDebt: debt,
      createdAt: customer.createdAt,
    });
  } catch (e) {
    return handleError(e);
  }
}

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const ctx = await getAuthContext();
    if (!ctx) return fail("Unauthorized", 401);
    const { id } = await params;

    const existing = await prisma.customer.findFirst({
      where: { id, businessId: ctx.session.businessId },
    });
    if (!existing) return fail("Customer not found", 404);

    const input = patchSchema.parse(await req.json());

    const updated = await prisma.customer.update({
      where: { id },
      data: {
        name: input.name ?? undefined,
        phone: input.phone === undefined ? undefined : input.phone,
        email: input.email === undefined ? undefined : (input.email || null),
        address: input.address === undefined ? undefined : input.address,
        creditLimit: input.creditLimit === undefined ? undefined : input.creditLimit,
        status: input.status ?? undefined,
      },
    });

    await writeAudit({
      businessId: ctx.session.businessId,
      userId: ctx.session.userId,
      action: "customer.update",
      entityType: "Customer",
      entityId: id,
      beforeData: { name: existing.name, creditLimit: existing.creditLimit },
      afterData: { name: updated.name, creditLimit: updated.creditLimit },
    });

    return ok(updated);
  } catch (e) {
    return handleError(e);
  }
}
