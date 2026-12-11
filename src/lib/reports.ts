import { Prisma, PrismaClient } from "@prisma/client";
import { round2 } from "@/lib/money";

// ─────────────────────────────────────────────────
// Helpers
// ─────────────────────────────────────────────────
export type DateRange = { from: Date; to: Date };

export function todayRange(): DateRange {
  const to = new Date();
  const from = new Date();
  from.setHours(0, 0, 0, 0);
  return { from, to };
}

export function lastNDaysRange(n: number): DateRange {
  const to = new Date();
  const from = new Date();
  from.setDate(from.getDate() - (n - 1));
  from.setHours(0, 0, 0, 0);
  return { from, to };
}

export function monthRange(): DateRange {
  const now = new Date();
  const from = new Date(now.getFullYear(), now.getMonth(), 1);
  const to = new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59, 999);
  return { from, to };
}

// ─────────────────────────────────────────────────
// Dashboard KPIs
// ─────────────────────────────────────────────────
export type DashboardKPIs = {
  todaySales: number;
  todaySalesCount: number;
  monthSales: number;
  monthSalesCount: number;
  monthDiscounts: number;
  monthCOGS: number;
  monthGrossProfit: number;
  monthOpex: number;
  monthOperatingProfit: number;
  receivables: number;
  receivablesCount: number;
  payables: number;
  payablesCount: number;
  lowStockCount: number;
  outOfStockCount: number;
  transfersPending: number;
  inTransitUnits: number;
  shiftsWithVariance: number;
};

export async function getDashboardKPIs(
  prisma: PrismaClient,
  businessId: string,
  locationIds: string[]
): Promise<DashboardKPIs> {
  const today = todayRange();
  const month = monthRange();

  // Retail KPIs — exclude wholesale-invoiced sales (orderId != null).
  // Wholesale is a separate dashboard section.
  const [todaySalesAgg, monthSalesAgg] = await Promise.all([
    prisma.sale.aggregate({
      where: {
        businessId,
        locationId: { in: locationIds },
        status: "finalized",
        orderId: null,
        createdAt: { gte: today.from, lte: today.to },
      },
      _sum: { total: true },
      _count: { _all: true },
    }),
    prisma.sale.aggregate({
      where: {
        businessId,
        locationId: { in: locationIds },
        status: "finalized",
        orderId: null,
        createdAt: { gte: month.from, lte: month.to },
      },
      _sum: {
        subtotal: true,
        discountTotal: true,
        total: true,
      },
      _count: { _all: true },
    }),
  ]);

  // COGS from sale lines within month
  const monthSaleLines = await prisma.saleLine.findMany({
    where: {
      sale: {
        businessId,
        locationId: { in: locationIds },
        status: "finalized",
        orderId: null,
        createdAt: { gte: month.from, lte: month.to },
      },
    },
    select: { quantity: true, unitCostSnapshot: true },
  });

  const monthCOGS = monthSaleLines.reduce((s, l) => {
    const qty = Number(l.quantity);
    const cost = l.unitCostSnapshot ? Number(l.unitCostSnapshot) : 0;
    return s + qty * cost;
  }, 0);

  // Opex (approved expenses) in month
  const opexAgg = await prisma.expense.aggregate({
    where: {
      businessId,
      status: "approved",
      expenseDate: { gte: month.from, lte: month.to },
      OR: [{ locationId: null }, { locationId: { in: locationIds } }],
    },
    _sum: { amount: true },
  });

  // Receivables (open customer balances)
  const receivablesAgg = await prisma.sale.aggregate({
    where: {
      businessId,
      locationId: { in: locationIds },
      status: "finalized",
      balanceDue: { gt: 0 },
    },
    _sum: { balanceDue: true },
    _count: { _all: true },
  });

  // Payables (goods receipts with outstanding balance)
  const payablesAgg = await prisma.goodsReceipt.aggregate({
    where: {
      businessId,
      status: "confirmed",
      balanceDue: { gt: 0 },
    },
    _sum: { balanceDue: true },
    _count: { _all: true },
  });

  // Stock alerts
  const balances = await prisma.inventoryBalance.findMany({
    where: { locationId: { in: locationIds } },
    select: {
      onHandQty: true,
      productVariant: { select: { reorderLevel: true } },
    },
  });
  let lowStockCount = 0;
  let outOfStockCount = 0;
  for (const b of balances) {
    const onHand = Number(b.onHandQty);
    const reorder = b.productVariant.reorderLevel ?? 0;
    if (onHand <= 0) outOfStockCount++;
    else if (reorder > 0 && onHand <= reorder) lowStockCount++;
  }

  // Transfers pending
  const transfersPending = await prisma.stockTransfer.count({
    where: {
      businessId,
      status: { in: ["approved", "dispatched", "partially_received", "discrepancy"] },
      OR: [
        { sourceLocationId: { in: locationIds } },
        { destinationLocationId: { in: locationIds } },
      ],
    },
  });

  // Shifts with variance (closed, unreviewed)
  const shiftsWithVariance = await prisma.cashierShift.count({
    where: {
      businessId,
      locationId: { in: locationIds },
      status: "closed",
    },
  });

  // In-transit: outstanding units on dispatched-but-not-fully-received transfers
  const inTransitLines = await prisma.stockTransferLine.findMany({
    where: {
      transfer: {
        businessId,
        status: { in: ["dispatched", "partially_received"] },
        OR: [
          { sourceLocationId: { in: locationIds } },
          { destinationLocationId: { in: locationIds } },
        ],
      },
    },
    select: { dispatchedQty: true, receivedQty: true },
  });
  const inTransitUnits = inTransitLines.reduce(
    (s, l) => s + Math.max(0, Number(l.dispatchedQty) - Number(l.receivedQty)),
    0
  );

  const monthSalesTotal = Number(monthSalesAgg._sum.total ?? 0);
  const monthDiscounts = Number(monthSalesAgg._sum.discountTotal ?? 0);
  const monthGrossProfit = monthSalesTotal - monthCOGS;
  const monthOpex = Number(opexAgg._sum.amount ?? 0);
  const monthOperatingProfit = monthGrossProfit - monthOpex;

  return {
    todaySales: Number(todaySalesAgg._sum.total ?? 0),
    todaySalesCount: todaySalesAgg._count._all,
    monthSales: monthSalesTotal,
    monthSalesCount: monthSalesAgg._count._all,
    monthDiscounts,
    monthCOGS,
    monthGrossProfit,
    monthOpex,
    monthOperatingProfit,
    receivables: Number(receivablesAgg._sum.balanceDue ?? 0),
    receivablesCount: receivablesAgg._count._all,
    payables: Number(payablesAgg._sum.balanceDue ?? 0),
    payablesCount: payablesAgg._count._all,
    lowStockCount,
    outOfStockCount,
    transfersPending,
    shiftsWithVariance,
    inTransitUnits,
  };
}

// ─────────────────────────────────────────────────
// Sales by day (for chart)
// ─────────────────────────────────────────────────
export type DailySales = { day: string; total: number; count: number };

export async function getSalesByDay(
  prisma: PrismaClient,
  businessId: string,
  locationIds: string[],
  range: DateRange
): Promise<DailySales[]> {
  if (locationIds.length === 0) return [];

  const sales = await prisma.sale.findMany({
    where: {
      businessId,
      locationId: { in: locationIds },
      status: "finalized",
      createdAt: { gte: range.from, lte: range.to },
    },
    select: { createdAt: true, total: true },
  });

  const byDay = new Map<string, { total: number; count: number }>();
  for (const s of sales) {
    const day = s.createdAt.toISOString().slice(0, 10);
    const entry = byDay.get(day) ?? { total: 0, count: 0 };
    entry.total += Number(s.total);
    entry.count += 1;
    byDay.set(day, entry);
  }

  // Fill in missing days with zero so the chart is continuous
  const out: DailySales[] = [];
  const cur = new Date(range.from);
  cur.setHours(0, 0, 0, 0);
  const end = new Date(range.to);
  end.setHours(23, 59, 59, 999);
  while (cur <= end) {
    const day = cur.toISOString().slice(0, 10);
    const entry = byDay.get(day) ?? { total: 0, count: 0 };
    out.push({ day, total: entry.total, count: entry.count });
    cur.setDate(cur.getDate() + 1);
  }

  return out;
}

// ─────────────────────────────────────────────────
// Sales by branch
// ─────────────────────────────────────────────────
export type BranchSales = {
  locationId: string;
  locationName: string;
  total: number;
  count: number;
};

export async function getSalesByBranch(
  prisma: PrismaClient,
  businessId: string,
  locationIds: string[],
  range: DateRange
): Promise<BranchSales[]> {
  const rows = await prisma.sale.groupBy({
    by: ["locationId"],
    where: {
      businessId,
      locationId: { in: locationIds },
      status: "finalized",
      createdAt: { gte: range.from, lte: range.to },
    },
    _sum: { total: true },
    _count: { _all: true },
  });

  const locations = await prisma.location.findMany({
    where: { id: { in: rows.map((r) => r.locationId) } },
    select: { id: true, name: true },
  });
  const nameMap = new Map(locations.map((l) => [l.id, l.name]));

  return rows
    .map((r) => ({
      locationId: r.locationId,
      locationName: nameMap.get(r.locationId) ?? "Unknown",
      total: Number(r._sum.total ?? 0),
      count: r._count._all,
    }))
    .sort((a, b) => b.total - a.total);
}

// ─────────────────────────────────────────────────
// Top products by revenue
// ─────────────────────────────────────────────────
export type TopProduct = {
  variantId: string;
  sku: string;
  productName: string;
  qtySold: number;
  revenue: number;
  cogs: number;
  grossProfit: number;
};

export async function getTopProducts(
  prisma: PrismaClient,
  businessId: string,
  locationIds: string[],
  range: DateRange,
  limit = 10
): Promise<TopProduct[]> {
  const lines = await prisma.saleLine.findMany({
    where: {
      sale: {
        businessId,
        locationId: { in: locationIds },
        status: "finalized",
        createdAt: { gte: range.from, lte: range.to },
      },
    },
    include: {
      productVariant: {
        select: { sku: true, product: { select: { name: true } } },
      },
    },
  });

  const grouped = new Map<string, TopProduct>();
  for (const l of lines) {
    const key = l.productVariantId;
    const qty = Number(l.quantity);
    const revenue = Number(l.lineTotal);
    const cogs = l.unitCostSnapshot ? qty * Number(l.unitCostSnapshot) : 0;
    if (!grouped.has(key)) {
      grouped.set(key, {
        variantId: key,
        sku: l.productVariant.sku,
        productName: l.productVariant.product.name,
        qtySold: 0,
        revenue: 0,
        cogs: 0,
        grossProfit: 0,
      });
    }
    const g = grouped.get(key)!;
    g.qtySold += qty;
    g.revenue += revenue;
    g.cogs += cogs;
    g.grossProfit = g.revenue - g.cogs;
  }

  return Array.from(grouped.values())
    .sort((a, b) => b.revenue - a.revenue)
    .slice(0, limit);
}

// ─────────────────────────────────────────────────
// Profit & Loss (simple, month or range)
// ─────────────────────────────────────────────────
export type ProfitAndLoss = {
  grossSales: number;
  discounts: number;
  netSales: number;
  cogs: number;
  grossProfit: number;
  opex: number;
  operatingProfit: number;
  opexByCategory: { categoryName: string; amount: number }[];
  salesCount: number;
  hasCostData: boolean;
};

export async function getProfitAndLoss(
  prisma: PrismaClient,
  businessId: string,
  locationIds: string[],
  range: DateRange
): Promise<ProfitAndLoss> {
  const salesAgg = await prisma.sale.aggregate({
    where: {
      businessId,
      locationId: { in: locationIds },
      status: "finalized",
      createdAt: { gte: range.from, lte: range.to },
    },
    _sum: { subtotal: true, discountTotal: true, total: true },
    _count: { _all: true },
  });

  const lines = await prisma.saleLine.findMany({
    where: {
      sale: {
        businessId,
        locationId: { in: locationIds },
        status: "finalized",
        createdAt: { gte: range.from, lte: range.to },
      },
    },
    select: { quantity: true, unitCostSnapshot: true },
  });

  let cogs = 0;
  let missingCost = false;
  for (const l of lines) {
    if (!l.unitCostSnapshot) {
      missingCost = true;
      continue;
    }
    cogs += Number(l.quantity) * Number(l.unitCostSnapshot);
  }

  const expenses = await prisma.expense.findMany({
    where: {
      businessId,
      status: "approved",
      expenseDate: { gte: range.from, lte: range.to },
      OR: [{ locationId: null }, { locationId: { in: locationIds } }],
    },
    include: { category: { select: { name: true } } },
  });

  const opexByCategoryMap = new Map<string, number>();
  let opex = 0;
  for (const e of expenses) {
    const amt = Number(e.amount);
    opex += amt;
    const cat = e.category.name;
    opexByCategoryMap.set(cat, (opexByCategoryMap.get(cat) ?? 0) + amt);
  }

  const grossSales = Number(salesAgg._sum.subtotal ?? 0);
  const discounts = Number(salesAgg._sum.discountTotal ?? 0);
  const netSales = Number(salesAgg._sum.total ?? 0);
  const grossProfit = netSales - cogs;
  const operatingProfit = grossProfit - opex;

  return {
    grossSales,
    discounts,
    netSales,
    cogs,
    grossProfit,
    opex,
    operatingProfit,
    opexByCategory: Array.from(opexByCategoryMap.entries()).map(
      ([categoryName, amount]) => ({ categoryName, amount })
    ).sort((a, b) => b.amount - a.amount),
    salesCount: salesAgg._count._all,
    hasCostData: !missingCost,
  };
}

// ─────────────────────────────────────────────────
// Debtors (customer receivables)
// ─────────────────────────────────────────────────
export type DebtorRow = {
  customerId: string;
  customerName: string;
  phone: string | null;
  creditLimit: number | null;
  debt: number;
  invoiceCount: number;
  oldestDueDays: number | null;
};

export async function getDebtors(
  prisma: PrismaClient,
  businessId: string,
  locationIds: string[]
): Promise<DebtorRow[]> {
  // Load everything we need in parallel
  const [sales, openingBalances, creditNotes] = await Promise.all([
    prisma.sale.findMany({
      where: {
        businessId,
        locationId: { in: locationIds },
        status: "finalized",
        balanceDue: { gt: 0 },
        customerId: { not: null },
      },
      select: {
        customerId: true,
        balanceDue: true,
        createdAt: true,
        customer: {
          select: { name: true, phone: true, creditLimit: true },
        },
      },
    }),
    prisma.customerOpeningBalance.findMany({
      where: {
        businessId,
        customer: { businessId },
      },
      select: {
        customerId: true,
        amount: true,
        createdAt: true,
        paymentAllocations: { select: { amountAllocated: true } },
        customer: {
          select: { name: true, phone: true, creditLimit: true, unallocatedCredit: true },
        },
      },
    }),
    prisma.customerCreditNote.findMany({
      where: { businessId, status: "open" },
      select: { customerId: true, remaining: true },
    }),
  ]);

  // Pre-aggregate credit notes per customer
  const creditsByCustomer = new Map<string, number>();
  for (const cn of creditNotes) {
    creditsByCustomer.set(
      cn.customerId,
      (creditsByCustomer.get(cn.customerId) ?? 0) + Number(cn.remaining)
    );
  }

  const grouped = new Map<string, DebtorRow & { unallocated?: number }>();
  const now = Date.now();

  const ensureRow = (
    customerId: string,
    name: string,
    phone: string | null,
    creditLimit: number | null
  ) => {
    if (!grouped.has(customerId)) {
      grouped.set(customerId, {
        customerId,
        customerName: name,
        phone,
        creditLimit,
        debt: 0,
        invoiceCount: 0,
        oldestDueDays: null,
      });
    }
    return grouped.get(customerId)!;
  };

  // 1) Sales
  for (const s of sales) {
    if (!s.customerId || !s.customer) continue;
    const ageDays = Math.floor((now - s.createdAt.getTime()) / (1000 * 60 * 60 * 24));
    const g = ensureRow(
      s.customerId,
      s.customer.name,
      s.customer.phone,
      s.customer.creditLimit ? Number(s.customer.creditLimit) : null
    );
    g.debt += Number(s.balanceDue);
    g.invoiceCount += 1;
    if (g.oldestDueDays === null || ageDays > g.oldestDueDays) {
      g.oldestDueDays = ageDays;
    }
  }

  // 2) Opening balances (positive only — negative = credit balance)
  for (const ob of openingBalances) {
    const allocated = ob.paymentAllocations.reduce(
      (a, p) => a + Number(p.amountAllocated),
      0
    );
    const amount = Number(ob.amount) - allocated;
    if (amount <= 0) continue;
    const ageDays = Math.floor((now - ob.createdAt.getTime()) / (1000 * 60 * 60 * 24));
    const g = ensureRow(
      ob.customerId,
      ob.customer.name,
      ob.customer.phone,
      ob.customer.creditLimit ? Number(ob.customer.creditLimit) : null
    );
    g.debt += amount;
    g.invoiceCount += 1;
    if (g.oldestDueDays === null || ageDays > g.oldestDueDays) {
      g.oldestDueDays = ageDays;
    }
    // Track unallocated credit to subtract later
    const unalloc = Number(ob.customer.unallocatedCredit ?? 0);
    if (unalloc > 0) g.unallocated = (g.unallocated ?? 0) + unalloc;
  }

  // 3) Subtract credits (open credit notes + unallocated cash)
  for (const [customerId, g] of grouped.entries()) {
    const credits = creditsByCustomer.get(customerId) ?? 0;
    g.debt = Math.round((g.debt - credits - (g.unallocated ?? 0)) * 100) / 100;
    if (g.debt < 0) g.debt = 0;
  }

  // Drop rows that net to zero
  const result = Array.from(grouped.values())
    .map(({ unallocated, ...row }) => row)
    .filter((r) => r.debt > 0.001)
    .sort((a, b) => b.debt - a.debt);

  return result;
}

// ─────────────────────────────────────────────────
// Payables (supplier balances)
// ─────────────────────────────────────────────────
export type PayableRow = {
  supplierId: string;
  supplierName: string;
  phone: string | null;
  owed: number;
  receiptCount: number;
};

export async function getPayables(
  prisma: PrismaClient,
  businessId: string
): Promise<PayableRow[]> {
  const [receipts, openingBalances, creditNotes] = await Promise.all([
    prisma.goodsReceipt.findMany({
      where: {
        businessId,
        status: "confirmed",
        balanceDue: { gt: 0 },
      },
      select: {
        supplierId: true,
        balanceDue: true,
        supplier: { select: { name: true, phone: true } },
      },
    }),
    prisma.supplierOpeningBalance.findMany({
      where: { businessId, supplier: { businessId } },
      select: {
        supplierId: true,
        amount: true,
        paymentAllocations: { select: { amountAllocated: true } },
        supplier: {
          select: { name: true, phone: true, unallocatedCredit: true },
        },
      },
    }),
    prisma.supplierCreditNote.findMany({
      where: { businessId, status: "open" },
      select: { supplierId: true, remaining: true },
    }),
  ]);

  const creditsBySupplier = new Map<string, number>();
  for (const cn of creditNotes) {
    creditsBySupplier.set(
      cn.supplierId,
      (creditsBySupplier.get(cn.supplierId) ?? 0) + Number(cn.remaining)
    );
  }

  const grouped = new Map<string, PayableRow & { unallocated?: number }>();

  const ensureRow = (supplierId: string, name: string, phone: string | null) => {
    if (!grouped.has(supplierId)) {
      grouped.set(supplierId, {
        supplierId,
        supplierName: name,
        phone,
        owed: 0,
        receiptCount: 0,
      });
    }
    return grouped.get(supplierId)!;
  };

  // 1) Unpaid goods receipts
  for (const r of receipts) {
    const g = ensureRow(r.supplierId, r.supplier.name, r.supplier.phone);
    g.owed += Number(r.balanceDue);
    g.receiptCount += 1;
  }

  // 2) Opening balances (positive only — negative = we owe them nothing)
  for (const ob of openingBalances) {
    const allocated = ob.paymentAllocations.reduce(
      (a, p) => a + Number(p.amountAllocated),
      0
    );
    const amount = Number(ob.amount) - allocated;
    if (amount <= 0) continue;
    const g = ensureRow(ob.supplierId, ob.supplier.name, ob.supplier.phone);
    g.owed += amount;
    g.receiptCount += 1;
    const unalloc = Number(ob.supplier.unallocatedCredit ?? 0);
    if (unalloc > 0) g.unallocated = (g.unallocated ?? 0) + unalloc;
  }

  // 3) Subtract credits
  for (const [supplierId, g] of grouped.entries()) {
    const credits = creditsBySupplier.get(supplierId) ?? 0;
    g.owed = Math.round((g.owed - credits - (g.unallocated ?? 0)) * 100) / 100;
    if (g.owed < 0) g.owed = 0;
  }

  const result = Array.from(grouped.values())
    .map(({ unallocated, ...row }) => row)
    .filter((r) => r.owed > 0.001)
    .sort((a, b) => b.owed - a.owed);

  return result;
}

// ─────────────────────────────────────────────────
// Inventory valuation
// ─────────────────────────────────────────────────
export type InventoryValuationRow = {
  locationId: string;
  locationName: string;
  variantId: string;
  sku: string;
  productName: string;
  baseUnit: string;
  piecesPerCarton: number | null;
  onHand: number;
  averageCost: number;
  value: number;
};

export async function getInventoryValuation(
  prisma: PrismaClient,
  businessId: string,
  locationIds: string[]
): Promise<{
  rows: InventoryValuationRow[];
  totalValue: number;
  pieceTrackedByVariant: Array<{
    sku: string;
    productName: string;
    piecesPerCarton: number;
    totalPieces: number;
  }>;
  legacyUnits: number;
}> {
  const balances = await prisma.inventoryBalance.findMany({
    where: { locationId: { in: locationIds } },
    include: {
      location: { select: { name: true } },
      productVariant: {
        select: {
          sku: true,
          baseUnit: true,
          piecesPerCarton: true,
          product: { select: { name: true } },
        },
      },
    },
  });

  const rows: InventoryValuationRow[] = balances.map((b) => {
    const onHand = Number(b.onHandQty);
    const avgCost = Number(b.averageCost);
    return {
      locationId: b.locationId,
      locationName: b.location.name,
      variantId: b.productVariantId,
      sku: b.productVariant.sku,
      productName: b.productVariant.product.name,
      baseUnit: b.productVariant.baseUnit,
      piecesPerCarton: b.productVariant.piecesPerCarton,
      onHand,
      averageCost: avgCost,
      value: onHand * avgCost,
    };
  });

  const totalValue = rows.reduce((s, r) => s + r.value, 0);

  // Piece-tracked onHand is in PIECES, legacy is in base units (cartons etc).
  // Never sum pieces from different variants — ppc values differ, so the
  // total would be meaningless. Group per variant instead.
  const variantMap = new Map<
    string,
    { sku: string; productName: string; piecesPerCarton: number; totalPieces: number }
  >();
  for (const r of rows) {
    if (r.piecesPerCarton == null) continue;
    const existing = variantMap.get(r.variantId);
    if (existing) {
      existing.totalPieces += r.onHand;
    } else {
      variantMap.set(r.variantId, {
        sku: r.sku,
        productName: r.productName,
        piecesPerCarton: r.piecesPerCarton,
        totalPieces: r.onHand,
      });
    }
  }
  const pieceTrackedByVariant = Array.from(variantMap.values()).sort((a, b) =>
    a.sku.localeCompare(b.sku)
  );

  const legacyUnits = rows
    .filter((r) => r.piecesPerCarton == null)
    .reduce((s, r) => s + r.onHand, 0);

  return {
    rows: rows.sort((a, b) => b.value - a.value),
    totalValue,
    pieceTrackedByVariant,
    legacyUnits,
  };
}

// ─────────────────────────────────────────────────
// Expense report
// ─────────────────────────────────────────────────
export type ExpenseByCategory = { categoryName: string; amount: number; count: number };

export async function getExpensesSummary(
  prisma: PrismaClient,
  businessId: string,
  locationIds: string[],
  range: DateRange
): Promise<{ byCategory: ExpenseByCategory[]; total: number; count: number }> {
  const expenses = await prisma.expense.findMany({
    where: {
      businessId,
      status: "approved",
      expenseDate: { gte: range.from, lte: range.to },
      OR: [{ locationId: null }, { locationId: { in: locationIds } }],
    },
    include: { category: { select: { name: true } } },
  });

  const map = new Map<string, ExpenseByCategory>();
  let total = 0;
  for (const e of expenses) {
    const cat = e.category.name;
    if (!map.has(cat)) map.set(cat, { categoryName: cat, amount: 0, count: 0 });
    const g = map.get(cat)!;
    g.amount += Number(e.amount);
    g.count += 1;
    total += Number(e.amount);
  }

  return {
    byCategory: Array.from(map.values()).sort((a, b) => b.amount - a.amount),
    total,
    count: expenses.length,
  };
}

// ─────────────────────────────────────────────────
// Order Profit Report (wholesale orders)
// ─────────────────────────────────────────────────
export type OrderProfitRow = {
  orderId: string;
  orderNumber: string;
  orderDate: Date;
  customerName: string;
  destinationState: string | null;
  status: string;
  invoiceTotal: number;
  supplierCostTotal: number;
  deliveryCostPaidByUs: number;
  otherExpensesTotal: number;
  grossProfit: number;
  grossMarginPct: number | null;   // null when invoiceTotal is 0
  cashIn: number;
  cashOut: number;
  netCash: number;
};

export type OrderProfitFilters = {
  from?: Date;
  to?: Date;
  customerId?: string;
  state?: string;
  status?: string;
  onlyUnprofitable?: boolean;
};

export async function getOrderProfitReport(
  prisma: PrismaClient,
  businessId: string,
  filters: OrderProfitFilters
): Promise<OrderProfitRow[]> {
  const orders = await prisma.order.findMany({
    where: {
      businessId,
      ...(filters.from || filters.to
        ? {
            orderDate: {
              ...(filters.from ? { gte: filters.from } : {}),
              ...(filters.to ? { lte: filters.to } : {}),
            },
          }
        : {}),
      ...(filters.customerId ? { customerId: filters.customerId } : {}),
      ...(filters.state ? { destinationState: filters.state } : {}),
      ...(filters.status ? { status: filters.status } : {}),
    },
    include: {
      customer: { select: { name: true } },
    },
    orderBy: { orderDate: "desc" },
    take: 500,
  });

  const rows: OrderProfitRow[] = orders.map((o) => {
    const invoiceTotal = Number(o.invoiceTotal);
    const grossProfit = Number(o.grossProfit);
    const grossMarginPct =
      invoiceTotal > 0.001 ? round2((grossProfit / invoiceTotal) * 100) : null;
    const cashIn = Number(o.cashIn);
    const cashOut = Number(o.cashOut);
    return {
      orderId: o.id,
      orderNumber: o.orderNumber,
      orderDate: o.orderDate,
      customerName: o.customer.name,
      destinationState: o.destinationState,
      status: o.status,
      invoiceTotal,
      supplierCostTotal: Number(o.supplierCostTotal),
      deliveryCostPaidByUs: Number(o.deliveryCostPaidByUs),
      otherExpensesTotal: Number(o.otherExpensesTotal),
      grossProfit,
      grossMarginPct,
      cashIn,
      cashOut,
      netCash: round2(cashIn - cashOut),
    };
  });

  if (filters.onlyUnprofitable) {
    return rows.filter((r) => r.grossProfit < 0.001);
  }

  return rows;
}

// ─────────────────────────────────────────────────
// Cash Position Report
// ─────────────────────────────────────────────────
export type CashPositionRow = {
  orderId: string;
  orderNumber: string;
  orderDate: Date;
  customerName: string;
  status: string;
  invoiceTotal: number;
  cashIn: number;
  cashOut: number;
  netCash: number;
  daysSinceOrder: number;
};

export async function getCashPositionReport(
  prisma: PrismaClient,
  businessId: string,
  filters: { from?: Date; to?: Date; customerId?: string }
): Promise<{
  tiedUp: CashPositionRow[];      // netCash < 0 (we paid out more than collected)
  inAdvance: CashPositionRow[];    // netCash > 0 (customer paid before we paid)
  totals: {
    totalTiedUp: number;
    totalInAdvance: number;
    netExposure: number;
    orderCountTiedUp: number;
  };
}> {
  const orders = await prisma.order.findMany({
    where: {
      businessId,
      status: { not: "cancelled" },
      ...(filters.from || filters.to
        ? {
            orderDate: {
              ...(filters.from ? { gte: filters.from } : {}),
              ...(filters.to ? { lte: filters.to } : {}),
            },
          }
        : {}),
      ...(filters.customerId ? { customerId: filters.customerId } : {}),
    },
    include: {
      customer: { select: { name: true } },
    },
  });

  const now = Date.now();
  const rows: CashPositionRow[] = orders.map((o) => {
    const cashIn = Number(o.cashIn);
    const cashOut = Number(o.cashOut);
    const netCash = round2(cashIn - cashOut);
    const daysSinceOrder = Math.floor(
      (now - o.orderDate.getTime()) / (1000 * 60 * 60 * 24)
    );
    return {
      orderId: o.id,
      orderNumber: o.orderNumber,
      orderDate: o.orderDate,
      customerName: o.customer.name,
      status: o.status,
      invoiceTotal: Number(o.invoiceTotal),
      cashIn,
      cashOut,
      netCash,
      daysSinceOrder,
    };
  });

  const tiedUp = rows
    .filter((r) => r.netCash < -0.001)
    .sort((a, b) => a.netCash - b.netCash); // worst first

  const inAdvance = rows
    .filter((r) => r.netCash > 0.001)
    .sort((a, b) => b.netCash - a.netCash);

  const totalTiedUp = round2(tiedUp.reduce((s, r) => s - r.netCash, 0));
  const totalInAdvance = round2(inAdvance.reduce((s, r) => s + r.netCash, 0));

  return {
    tiedUp,
    inAdvance,
    totals: {
      totalTiedUp,
      totalInAdvance,
      netExposure: round2(totalTiedUp - totalInAdvance),
      orderCountTiedUp: tiedUp.length,
    },
  };
}

// ─────────────────────────────────────────────────
// Customer Performance Report
// ─────────────────────────────────────────────────
export type CustomerPerformanceRow = {
  customerId: string;
  customerName: string;
  phone: string | null;
  orderCount: number;
  totalRevenue: number;
  totalSupplierCost: number;
  totalDeliveryCost: number;
  totalGrossProfit: number;
  avgMarginPct: number | null;
  outstandingReceivables: number;   // unpaid sale balances
  oldestUnpaidDays: number | null;
};

export async function getCustomerPerformanceReport(
  prisma: PrismaClient,
  businessId: string,
  filters: { from?: Date; to?: Date; sortBy?: "profit" | "revenue" | "outstanding" }
): Promise<CustomerPerformanceRow[]> {
  const orders = await prisma.order.findMany({
    where: {
      businessId,
      status: { not: "cancelled" },
      ...(filters.from || filters.to
        ? {
            orderDate: {
              ...(filters.from ? { gte: filters.from } : {}),
              ...(filters.to ? { lte: filters.to } : {}),
            },
          }
        : {}),
    },
    include: {
      customer: { select: { id: true, name: true, phone: true } },
    },
  });

  // Aggregate orders per customer
  const map = new Map<string, CustomerPerformanceRow>();
  for (const o of orders) {
    const key = o.customerId;
    if (!map.has(key)) {
      map.set(key, {
        customerId: key,
        customerName: o.customer.name,
        phone: o.customer.phone,
        orderCount: 0,
        totalRevenue: 0,
        totalSupplierCost: 0,
        totalDeliveryCost: 0,
        totalGrossProfit: 0,
        avgMarginPct: null,
        outstandingReceivables: 0,
        oldestUnpaidDays: null,
      });
    }
    const g = map.get(key)!;
    g.orderCount += 1;
    g.totalRevenue = round2(g.totalRevenue + Number(o.invoiceTotal));
    g.totalSupplierCost = round2(g.totalSupplierCost + Number(o.supplierCostTotal));
    g.totalDeliveryCost = round2(g.totalDeliveryCost + Number(o.deliveryCostPaidByUs));
    g.totalGrossProfit = round2(g.totalGrossProfit + Number(o.grossProfit));
  }

  // Compute avg margin + fetch outstanding receivables per customer
  const now = Date.now();
  const customerIds = Array.from(map.keys());

  if (customerIds.length > 0) {
    const unpaidSales = await prisma.sale.findMany({
      where: {
        businessId,
        customerId: { in: customerIds },
        status: "finalized",
        balanceDue: { gt: 0 },
      },
      select: {
        customerId: true,
        balanceDue: true,
        createdAt: true,
      },
    });

    for (const s of unpaidSales) {
      if (!s.customerId) continue;
      const g = map.get(s.customerId);
      if (!g) continue;
      g.outstandingReceivables = round2(
        g.outstandingReceivables + Number(s.balanceDue)
      );
      const ageDays = Math.floor(
        (now - s.createdAt.getTime()) / (1000 * 60 * 60 * 24)
      );
      if (g.oldestUnpaidDays === null || ageDays > g.oldestUnpaidDays) {
        g.oldestUnpaidDays = ageDays;
      }
    }
  }

  const rows = Array.from(map.values());
  for (const r of rows) {
    r.avgMarginPct =
      r.totalRevenue > 0.001
        ? round2((r.totalGrossProfit / r.totalRevenue) * 100)
        : null;
  }

  const sortBy = filters.sortBy ?? "profit";
  rows.sort((a, b) => {
    if (sortBy === "revenue") return b.totalRevenue - a.totalRevenue;
    if (sortBy === "outstanding")
      return b.outstandingReceivables - a.outstandingReceivables;
    return b.totalGrossProfit - a.totalGrossProfit;
  });

  return rows;
}

// ─────────────────────────────────────────────────
// Sales by remark — for dashboard card
// ─────────────────────────────────────────────────
export type RemarkSales = {
  remark: string; // "China" | "PNT" | "Unmarked"
  total: number;
  saleCount: number;
  totalPieces: number;
  totalLegacyUnits: number;
  // If every piece-tracked line under this remark came from a variant with
  // the same piecesPerCarton, uniformPpc holds that value so we can display
  // the pieces in cartons+pieces. If mixed ppc across variants, null.
  uniformPpc: number | null;
  pct: number;
};

export type RemarkSalesResult = {
  rows: RemarkSales[];
  uniqueSaleCount: number;
};

export async function getSalesByRemark(
  prisma: PrismaClient,
  businessId: string,
  locationIds: string[],
  range: DateRange
): Promise<RemarkSalesResult> {
  const lines = await prisma.saleLine.findMany({
    where: {
      sale: {
        businessId,
        status: "finalized",
        locationId: { in: locationIds },
        createdAt: { gte: range.from, lte: range.to },
      },
    },
    select: {
      remark: true,
      quantity: true,
      lineTotal: true,
      saleId: true,
      piecesPerCartonSnap: true,
    },
  });

  const agg = new Map<
    string,
    {
      total: number;
      saleIds: Set<string>;
      totalPieces: number;
      totalLegacyUnits: number;
      ppcSet: Set<number>;
    }
  >();
  const allSaleIds = new Set<string>();
  for (const l of lines) {
    allSaleIds.add(l.saleId);
    const key = l.remark ?? "Unmarked";
    const entry = agg.get(key) ?? {
      total: 0,
      saleIds: new Set<string>(),
      totalPieces: 0,
      totalLegacyUnits: 0,
      ppcSet: new Set<number>(),
    };
    entry.total += Number(l.lineTotal);
    entry.saleIds.add(l.saleId);
    if (l.piecesPerCartonSnap != null) {
      entry.totalPieces += Number(l.quantity);
      entry.ppcSet.add(l.piecesPerCartonSnap);
    } else {
      entry.totalLegacyUnits += Number(l.quantity);
    }
    agg.set(key, entry);
  }

  const grandTotal = Array.from(agg.values()).reduce(
    (s, a) => s + a.total,
    0
  );

  const rows = Array.from(agg.entries())
    .map(([remark, a]) => {
      const ppcs = Array.from(a.ppcSet);
      const uniformPpc = ppcs.length === 1 ? ppcs[0] : null;
      return {
        remark,
        total: Math.round(a.total * 100) / 100,
        saleCount: a.saleIds.size,
        totalPieces: Math.round(a.totalPieces * 1000) / 1000,
        totalLegacyUnits: Math.round(a.totalLegacyUnits * 1000) / 1000,
        uniformPpc,
        pct: grandTotal > 0 ? (a.total / grandTotal) * 100 : 0,
      };
    })
    .sort((a, b) => b.total - a.total);

  return {
    rows,
    uniqueSaleCount: allSaleIds.size,
  };
}

// ─────────────────────────────────────────────────
// Wholesale (Distributor) KPIs + customer ranking
// ─────────────────────────────────────────────────

export type WholesaleKPIs = {
  sales: number;
  grossProfit: number;
  marginPct: number; // 0–100
  orderCount: number;
};

export type WholesaleCustomerRow = {
  customerId: string;
  customerName: string;
  orderCount: number;
  sales: number;
  grossProfit: number;
  marginPct: number;
};

export async function getWholesaleKPIs(
  prisma: PrismaClient,
  businessId: string,
  range: DateRange
): Promise<WholesaleKPIs> {
  const agg = await prisma.order.aggregate({
    where: {
      businessId,
      status: { notIn: ["draft", "cancelled"] },
      orderDate: { gte: range.from, lte: range.to },
    },
    _sum: { invoiceTotal: true, grossProfit: true },
    _count: { _all: true },
  });

  const sales = Number(agg._sum.invoiceTotal ?? 0);
  const gp = Number(agg._sum.grossProfit ?? 0);
  const marginPct = sales > 0 ? (gp / sales) * 100 : 0;

  return {
    sales,
    grossProfit: gp,
    marginPct,
    orderCount: agg._count._all,
  };
}

export async function getWholesaleCustomers(
  prisma: PrismaClient,
  businessId: string,
  range: DateRange,
  limit = 20
): Promise<WholesaleCustomerRow[]> {
  const grouped = await prisma.order.groupBy({
    by: ["customerId"],
    where: {
      businessId,
      status: { notIn: ["draft", "cancelled"] },
      orderDate: { gte: range.from, lte: range.to },
    },
    _sum: { invoiceTotal: true, grossProfit: true },
    _count: { _all: true },
  });

  if (grouped.length === 0) return [];

  const customerIds = grouped.map((g) => g.customerId);
  const customers = await prisma.customer.findMany({
    where: { id: { in: customerIds } },
    select: { id: true, name: true },
  });
  const nameMap = new Map(customers.map((c) => [c.id, c.name]));

  return grouped
    .map((g) => {
      const sales = Number(g._sum.invoiceTotal ?? 0);
      const gp = Number(g._sum.grossProfit ?? 0);
      return {
        customerId: g.customerId,
        customerName: nameMap.get(g.customerId) ?? "—",
        orderCount: g._count._all,
        sales,
        grossProfit: gp,
        marginPct: sales > 0 ? (gp / sales) * 100 : 0,
      };
    })
    .sort((a, b) => b.sales - a.sales)
    .slice(0, limit);
}

// ─────────────────────────────────────────────────
// Arbitrary-range KPIs (for dashboard date filter)
// ─────────────────────────────────────────────────

export type RangeKPIs = {
  retailSales: number;
  retailCOGS: number;
  retailGrossProfit: number;
  retailCount: number;
  wholesaleSales: number;
  wholesaleGrossProfit: number;
  wholesaleCount: number;
  totalSales: number;
  totalGrossProfit: number;
  opex: number;
  operatingProfit: number;
};

export async function getRangeKPIs(
  prisma: PrismaClient,
  businessId: string,
  locationIds: string[],
  range: DateRange
): Promise<RangeKPIs> {
  const [retailAgg, retailLines, wholesaleAgg, opexAgg] = await Promise.all([
    prisma.sale.aggregate({
      where: {
        businessId,
        locationId: { in: locationIds },
        status: "finalized",
        orderId: null,
        createdAt: { gte: range.from, lte: range.to },
      },
      _sum: { total: true },
      _count: { _all: true },
    }),
    prisma.saleLine.findMany({
      where: {
        sale: {
          businessId,
          locationId: { in: locationIds },
          status: "finalized",
          orderId: null,
          createdAt: { gte: range.from, lte: range.to },
        },
      },
      select: { quantity: true, unitCostSnapshot: true },
    }),
    prisma.order.aggregate({
      where: {
        businessId,
        status: { notIn: ["draft", "cancelled"] },
        orderDate: { gte: range.from, lte: range.to },
      },
      _sum: { invoiceTotal: true, grossProfit: true },
      _count: { _all: true },
    }),
    prisma.expense.aggregate({
      where: {
        businessId,
        status: "approved",
        expenseDate: { gte: range.from, lte: range.to },
        OR: [{ locationId: null }, { locationId: { in: locationIds } }],
      },
      _sum: { amount: true },
    }),
  ]);

  const retailSales = Number(retailAgg._sum.total ?? 0);
  const retailCOGS = retailLines.reduce((s, l) => {
    const qty = Number(l.quantity);
    const cost = l.unitCostSnapshot ? Number(l.unitCostSnapshot) : 0;
    return s + qty * cost;
  }, 0);
  const retailGP = retailSales - retailCOGS;
  const wholesaleSales = Number(wholesaleAgg._sum.invoiceTotal ?? 0);
  const wholesaleGP = Number(wholesaleAgg._sum.grossProfit ?? 0);

  const totalGP = retailGP + wholesaleGP;
  const opex = Number(opexAgg._sum.amount ?? 0);
  const operatingProfit = totalGP - opex;

  return {
    retailSales,
    retailCOGS,
    retailGrossProfit: retailGP,
    retailCount: retailAgg._count._all,
    wholesaleSales,
    wholesaleGrossProfit: wholesaleGP,
    wholesaleCount: wholesaleAgg._count._all,
    totalSales: retailSales + wholesaleSales,
    totalGrossProfit: totalGP,
    opex,
    operatingProfit,
  };
}

export function yearToDateRange(): DateRange {
  const now = new Date();
  const from = new Date(now.getFullYear(), 0, 1);
  return { from, to: now };
}
