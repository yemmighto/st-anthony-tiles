import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/db";
import AppShellClient from "./AppShellClient";

export async function AppShell({ children }: { children: React.ReactNode }) {
  const session = await getSession();
  if (!session) redirect("/login");

  const business = await prisma.business.findUnique({
    where: { id: session.businessId },
    select: { name: true, settings: true },
  });

  const settings =
    business?.settings && typeof business.settings === "object"
      ? (business.settings as Record<string, unknown>)
      : {};

  const logoUrl =
    typeof settings.logoUrl === "string" && settings.logoUrl.length > 0
      ? settings.logoUrl
      : null;

  const abbreviation =
    typeof settings.abbreviation === "string" && settings.abbreviation.length > 0
      ? settings.abbreviation
      : null;

  return (
    <AppShellClient
      user={{ name: session.name, email: session.email }}
      business={{
        name: business?.name ?? "ERP",
        logoUrl,
        abbreviation,
      }}
    >
      {children}
    </AppShellClient>
  );
}
