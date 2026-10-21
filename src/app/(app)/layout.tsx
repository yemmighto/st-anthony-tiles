import { AppShell } from "@/components/AppShell";
import { BrandStyleInjector } from "@/components/BrandStyleInjector";

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <BrandStyleInjector />
      <AppShell>{children}</AppShell>
    </>
  );
}
