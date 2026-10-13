import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import AppShellClient from "./AppShellClient";

export async function AppShell({ children }: { children: React.ReactNode }) {
  const session = await getSession();
  if (!session) redirect("/login");

  return (
    <AppShellClient
      user={{ name: session.name, email: session.email }}
    >
      {children}
    </AppShellClient>
  );
}
