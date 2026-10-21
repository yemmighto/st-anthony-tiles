import { BrandStyleInjector } from "@/components/BrandStyleInjector";

export default function PrintLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <BrandStyleInjector />
      {children}
    </>
  );
}
