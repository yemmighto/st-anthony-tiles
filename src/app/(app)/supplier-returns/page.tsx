import { requirePagePermission } from "@/lib/rbac-server";
import SupplierReturnsClient from "./supplier-returns-client";

export default async function SupplierReturnsPage() {
  const ctx = await requirePagePermission("purchase.view");
  return (
    <SupplierReturnsClient
      canCreate={ctx.permissions.has("returns.process")}
    />
  );
}
