import { requirePagePermission } from "@/lib/rbac-server";
import TransfersClient from "./transfers-client";

export default async function TransfersPage() {
  const ctx = await requirePagePermission("inventory.view");
  return (
    <TransfersClient
      canCreate={ctx.permissions.has("transfer.create")}
    />
  );
}
