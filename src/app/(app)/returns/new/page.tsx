import { requirePagePermission } from "@/lib/rbac-server";
import NewReturnClient from "./new-client";

export default async function NewReturnPage() {
  await requirePagePermission("returns.process");
  return <NewReturnClient />;
}
