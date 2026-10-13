import { requirePagePermission } from "@/lib/rbac-server";
import ReturnsClient from "./returns-client";

export default async function ReturnsPage() {
  const ctx = await requirePagePermission("sales.view");
  return (
    <ReturnsClient
      canCreate={ctx.permissions.has("returns.process")}
    />
  );
}
