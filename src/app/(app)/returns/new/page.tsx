import { requirePagePermission } from "@/lib/rbac-server";
import NewReturnClient from "./new-client";

export default async function NewReturnPage({
  searchParams,
}: {
  searchParams: Promise<{ saleId?: string; fromOrder?: string }>;
}) {
  await requirePagePermission("returns.process");
  const sp = await searchParams;
  return (
    <NewReturnClient
      initialSaleId={sp.saleId ?? null}
      fromOrderId={sp.fromOrder ?? null}
    />
  );
}
