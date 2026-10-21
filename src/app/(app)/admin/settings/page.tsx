import { prisma } from "@/lib/db";
import { requirePagePermission } from "@/lib/rbac-server";
import SettingsClient from "./settings-client";

export default async function SettingsPage() {
  const ctx = await requirePagePermission("roles.manage");

  const business = await prisma.business.findUnique({
    where: { id: ctx.session.businessId },
    select: {
      id: true,
      name: true,
      currency: true,
      timezone: true,
      settings: true,
      createdAt: true,
    },
  });

  if (!business) {
    return <div>Business not found.</div>;
  }

  const settings =
    business.settings && typeof business.settings === "object"
      ? (business.settings as Record<string, unknown>)
      : {};

  return (
    <SettingsClient
      initial={{
        name: business.name,
        currency: business.currency,
        timezone: business.timezone,
        address: typeof settings.address === "string" ? settings.address : "",
        phone: typeof settings.phone === "string" ? settings.phone : "",
        email: typeof settings.email === "string" ? settings.email : "",
        website: typeof settings.website === "string" ? settings.website : "",
        logoUrl: typeof settings.logoUrl === "string" ? settings.logoUrl : "",
        abbreviation:
          typeof settings.abbreviation === "string" ? settings.abbreviation : "",
        brandColor:
          typeof settings.brandColor === "string" ? settings.brandColor : "",
        topbarColor:
          typeof settings.topbarColor === "string" ? settings.topbarColor : "",
        receiptFooter:
          typeof settings.receiptFooter === "string" ? settings.receiptFooter : "",
        invoicePrefix:
          typeof settings.invoicePrefix === "string" ? settings.invoicePrefix : "",
        defaultTaxRate:
          typeof settings.defaultTaxRate === "number" ? settings.defaultTaxRate : 0,
        lowStockBuffer:
          typeof settings.lowStockBuffer === "number" ? settings.lowStockBuffer : 0,
      }}
    />
  );
}
