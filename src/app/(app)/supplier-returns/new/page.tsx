import { requirePagePermission } from "@/lib/rbac-server";
import NewSupplierReturnClient from "./new-client";

export default async function NewSupplierReturnPage() {
  await requirePagePermission("returns.process");
  return <NewSupplierReturnClient />;
}
