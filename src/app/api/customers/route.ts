import { NextRequest } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { getAuthContext, requirePermission } from "@/lib/rbac";
import { writeAudit } from "@/lib/audit";
import { ok, created, fail, handleError } from "@/lib/api";

const createSchema = z.object({
  name: z.string().min(2),
  phone: z.string().optional(),
  email: z.string().email().optional().or(z.literal("")),
  address: z.string().optional(),
  creditLimit: z.coerce.number().nonnegative().optional().nullable(),
});

export async function GET(req: NextRequest) {
  try {
    const ctx = await getAuthContext();
    if (!ctx) return fail("Unauthorized", 401);

    const q = req.nextUrl.searchParams.get("q")?.trim() || "";

    const customers = await prisma.customer.findMany({
      where: {
        businessId: ctx.session.businessId,
        ...(q
          ? {
              OR: [
                { name: { contains: q, mode: "insensitive" } },
                { phone: { contains: q, mode: "insensitive" } },
              ],
            }
          : {}),
      },
      include: {
        sales: {
          where: { status: "finalized", balanceDue: { gt: 0 } },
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
      orderBy: { name: "asc" },
      take: 100,
    });

    return ok(
      customers.map((c) => {
        const salesDebt = c.sales.reduce((s, x) => s + Number(x.balanceDue), 0);
        const openingDebt = c.openingBalances.reduce((s, x) => {
          const allocated = x.paymentAllocations.reduce((a, p) => a + Number(p.amountAllocated), 0);
          return s + Number(x.amount) - allocated;
        }, 0);
        const credits = c.creditNotes.reduce((s, x) => s + Number(x.remaining), 0);
        const unallocated = Number(c.unallocatedCredit ?? 0);
        const debt = Math.round((openingDebt + salesDebt - credits - unallocated) * 100) / 100;
        return {
          id: c.id,
          name: c.name,
          phone: c.phone,
          email: c.email,
          address: c.address,
          creditLimit: c.creditLimit ? Number(c.creditLimit) : null,
          status: c.status,
          currentDebt: debt,
        };
      })
    );
  } catch (e) {
    return handleError(e);
  }
}

export async function POST(req: NextRequest) {
  try {
    const ctx = await getAuthContext();
    requirePermission(ctx, "sales.create");
    const input = createSchema.parse(await req.json());

    const customer = await prisma.customer.create({
      data: {
        businessId: ctx.session.businessId,
        name: input.name,
        phone: input.phone || null,
        email: input.email || null,
        address: input.address || null,
        creditLimit: input.creditLimit != null ? input.creditLimit : null,
      },
    });

    await writeAudit({
      businessId: ctx.session.businessId,
      userId: ctx.session.userId,
      action: "customer.create",
      entityType: "Customer",
      entityId: customer.id,
      afterData: { name: customer.name },
    });

    return created(customer);
  } catch (e) {
    return handleError(e);
  }
}
