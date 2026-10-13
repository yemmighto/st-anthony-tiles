import { NextRequest } from "next/server";
import { prisma } from "@/lib/db";
import { getAuthContext } from "@/lib/rbac";
import { ok, fail, handleError } from "@/lib/api";

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const ctx = await getAuthContext();
    if (!ctx) return fail("Unauthorized", 401);
    const { id } = await params;

    const supplier = await prisma.supplier.findFirst({
      where: { id, businessId: ctx.session.businessId },
      include: {
        goodsReceipts: {
          where: { status: "confirmed" },
          select: { balanceDue: true },
        },
      },
    });
    if (!supplier) return fail("Supplier not found", 404);

    return ok({
      id: supplier.id,
      name: supplier.name,
      contactPerson: supplier.contactPerson,
      phone: supplier.phone,
      email: supplier.email,
      address: supplier.address,
      paymentTerms: supplier.paymentTerms,
      notes: supplier.notes,
      status: supplier.status,
      currentBalance: supplier.goodsReceipts.reduce((s, r) => s + Number(r.balanceDue), 0),
      createdAt: supplier.createdAt,
    });
  } catch (e) {
    return handleError(e);
  }
}
