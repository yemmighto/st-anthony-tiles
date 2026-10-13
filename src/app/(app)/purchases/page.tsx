import { requirePagePermission } from "@/lib/rbac-server";
import PurchasesClient from "./purchases-client";

export default async function PurchasesPage() {
  const ctx = await requirePagePermission("purchase.view");
  return <PurchasesClient canCreate={ctx.permissions.has("purchase.create")} />;
}
