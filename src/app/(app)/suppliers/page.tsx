import { requirePagePermission } from "@/lib/rbac-server";
import SuppliersClient from "./suppliers-client";

export default async function SuppliersPage() {
  const ctx = await requirePagePermission("purchase.view");
  return <SuppliersClient canCreate={ctx.permissions.has("purchase.create")} />;
}
