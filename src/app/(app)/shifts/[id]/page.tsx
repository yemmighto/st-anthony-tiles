import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { requirePagePermission } from "@/lib/rbac-server";
import { computeShiftBreakdown } from "@/lib/shifts";
import ShiftDetailClient from "./shift-detail-client";

export default async function ShiftDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const ctx = await requirePagePermission("shift.view");
  const { id } = await params;

  const shift = await prisma.cashierShift.findFirst({
    where: { id, businessId: ctx.session.businessId },
    include: {
      location: { select: { id: true, name: true, code: true } },
      cashier: { select: { id: true, name: true } },
      reviewedByUser: { select: { name: true } },
    },
  });
  if (!shift) notFound();

  const breakdown = await computeShiftBreakdown(prisma, shift);

  const isOwner = shift.cashierId === ctx.session.userId;
  const canClose =
    isOwner && shift.status === "open" && ctx.permissions.has("shift.close");
  const canReview =
    shift.status === "closed" && ctx.permissions.has("shift.review");

  return (
    <ShiftDetailClient
      shift={{
        id: shift.id,
        shiftNumber: shift.shiftNumber,
        status: shift.status,
        location: shift.location,
        cashier: shift.cashier,
        openingCash: Number(shift.openingCash),
        expectedClosingCash: shift.expectedClosingCash
          ? Number(shift.expectedClosingCash)
          : null,
        actualClosingCash: shift.actualClosingCash
          ? Number(shift.actualClosingCash)
          : null,
        variance: shift.variance ? Number(shift.variance) : null,
        openedAt: shift.openedAt.toISOString(),
        closedAt: shift.closedAt?.toISOString() ?? null,
        openNotes: shift.openNotes,
        closeNotes: shift.closeNotes,
        reviewedAt: shift.reviewedAt?.toISOString() ?? null,
        reviewedBy: shift.reviewedByUser?.name ?? null,
        reviewAction: shift.reviewAction,
        reviewNotes: shift.reviewNotes,
      }}
      breakdown={breakdown}
      isOwnShift={isOwner}
      canClose={canClose}
      canReview={canReview}
    />
  );
}
