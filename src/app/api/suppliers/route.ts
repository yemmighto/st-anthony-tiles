import { NextRequest } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { getAuthContext, requirePermission } from "@/lib/rbac";
import { writeAudit } from "@/lib/audit";
import { ok, created, fail, handleError } from "@/lib/api";

const createSchema = z.object({
  name: z.string().min(2),
  contactPerson: z.string().optional(),
  phone: z.string().optional(),
  email: z.string().email().optional().or(z.literal("")),
  address: z.string().optional(),
  paymentTerms: z.string().optional(),
  notes: z.string().optional(),
});

export async function GET(req: NextRequest) {
  try {
    const ctx = await getAuthContext();
    if (!ctx) return fail("Unauthorized", 401);
    if (!ctx.permissions.has("purchase.view") && !ctx.permissions.has("purchase.create")) {
      return fail("Forbidden", 403);
    }

    const q = req.nextUrl.searchParams.get("q")?.trim() || "";
    const suppliers = await prisma.supplier.findMany({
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
        goodsReceipts: {
          where: { status: "confirmed", balanceDue: { gt: 0 } },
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
      suppliers.map((s) => ({
        id: s.id,
        name: s.name,
        contactPerson: s.contactPerson,
        phone: s.phone,
        email: s.email,
        address: s.address,
        paymentTerms: s.paymentTerms,
        status: s.status,
        currentBalance: (() => {
          const receipts = s.goodsReceipts.reduce((sum, r) => sum + Number(r.balanceDue), 0);
          const opening = s.openingBalances.reduce((sum, r) => {
            const allocated = r.paymentAllocations.reduce((a, p) => a + Number(p.amountAllocated), 0);
            return sum + Number(r.amount) - allocated;
          }, 0);
          const credits = s.creditNotes.reduce((sum, r) => sum + Number(r.remaining), 0);
          const unallocated = Number(s.unallocatedCredit ?? 0);
          return Math.round((opening + receipts - credits - unallocated) * 100) / 100;
        })(),
      }))
    );
  } catch (e) {
    return handleError(e);
  }
}

export async function POST(req: NextRequest) {
  try {
    const ctx = await getAuthContext();
    requirePermission(ctx, "purchase.create");
    const input = createSchema.parse(await req.json());

    const supplier = await prisma.supplier.create({
      data: {
        businessId: ctx.session.businessId,
        name: input.name,
        contactPerson: input.contactPerson || null,
        phone: input.phone || null,
        email: input.email || null,
        address: input.address || null,
        paymentTerms: input.paymentTerms || null,
        notes: input.notes || null,
      },
    });

    await writeAudit({
      businessId: ctx.session.businessId,
      userId: ctx.session.userId,
      action: "supplier.create",
      entityType: "Supplier",
      entityId: supplier.id,
      afterData: { name: supplier.name },
    });

    return created(supplier);
  } catch (e) {
    return handleError(e);
  }
}
