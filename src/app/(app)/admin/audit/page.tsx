import { requirePagePermission } from "@/lib/rbac-server";
import AuditClient from "./audit-client";

export default async function AuditLogPage() {
  await requirePagePermission("audit.view");
  return <AuditClient />;
}
