import { BrandStyleInjector } from "@/components/BrandStyleInjector";

export default function PosLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <BrandStyleInjector />
      {children}
    </>
  );
}
