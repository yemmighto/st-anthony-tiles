import { Prisma } from "@prisma/client";

/** Round to 2dp for money (naira kobo). */
export function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

export function dec(n: number | string): Prisma.Decimal {
  return new Prisma.Decimal(round2(Number(n)));
}

export function num(d: Prisma.Decimal | number | string | null | undefined): number {
  if (d == null) return 0;
  if (typeof d === "number") return d;
  return Number(d);
}
