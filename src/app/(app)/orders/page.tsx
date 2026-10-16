import { requirePagePermission } from "@/lib/rbac-server";
import OrdersClient from "./orders-client";

export default async function OrdersPage() {
  const ctx = await requirePagePermission("orders.view");
  const canCreate = ctx.permissions.has("orders.create");
  return <OrdersClient canCreate={canCreate} />;
}
