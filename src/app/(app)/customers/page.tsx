import { prisma } from "@/lib/db";
import { requirePagePermission } from "@/lib/rbac-server";
import CustomersClient from "./customers-client";

export default async function CustomersPage() {
  const ctx = await requirePagePermission("sales.view");
  const canCreate = ctx.permissions.has("sales.create");
  return <CustomersClient canCreate={canCreate} />;
}
