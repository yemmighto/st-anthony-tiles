import { prisma } from "@/lib/db";
import { requirePagePermission } from "@/lib/rbac-server";
import TripForm from "../trip-form";

export default async function NewTripPage({
  searchParams,
}: {
  searchParams: Promise<{ orderId?: string }>;
}) {
  const ctx = await requirePagePermission("services.trip.record");
  const { orderId } = await searchParams;

  const [trucks, drivers, orders] = await Promise.all([
    prisma.truck.findMany({
      where: { businessId: ctx.session.businessId, status: "active" },
      select: { id: true, serialCode: true, plateNumber: true },
      orderBy: { serialCode: "asc" },
    }),
    prisma.driver.findMany({
      where: { businessId: ctx.session.businessId, status: "active" },
      select: { id: true, name: true, phone: true },
      orderBy: { name: "asc" },
    }),
    prisma.order.findMany({
      where: {
        businessId: ctx.session.businessId,
        status: { notIn: ["cancelled"] },
      },
      select: {
        id: true,
        orderNumber: true,
        status: true,
        invoiceTotal: true,
        customer: { select: { name: true } },
      },
      orderBy: { createdAt: "desc" },
      take: 500,
    }),
  ]);

  return (
    <TripForm
      mode="create"
      trucks={trucks}
      drivers={drivers}
      orders={orders.map((o) => ({
        id: o.id,
        orderNumber: o.orderNumber,
        status: o.status,
        invoiceTotal: Number(o.invoiceTotal),
        customerName: o.customer.name,
      }))}
      defaultOrderId={orderId ?? null}
    />
  );
}
