import { prisma } from "@/lib/db";
import { requirePagePermission } from "@/lib/rbac-server";
import ShiftsClient from "./shifts-client";

export default async function ShiftsPage() {
  const ctx = await requirePagePermission("shift.view");

  const locations = await prisma.location.findMany({
    where: { businessId: ctx.session.businessId, id: { in: ctx.locationIds } },
    orderBy: { name: "asc" },
    select: { id: true, name: true, code: true },
  });

  return (
    <ShiftsClient
      locations={locations}
      canReview={ctx.permissions.has("shift.review")}
    />
  );
}
