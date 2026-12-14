import { Prisma } from "@prisma/client";
import { round2, dec } from "@/lib/money";

export class TripError extends Error {
  status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.status = status;
  }
}

// ─────────────────────────────────────────────────
// Compute derived totals from raw inputs
// ─────────────────────────────────────────────────
export type TripTotalsInput = {
  customerCharge: number;
  paidAmount: number;
  driverSalary: number;
  dispatchFee: number;
  managerFee: number;
  fuelLitres: number;
  dieselPricePerLitre: number;
  otherExpenses: number;
};

export type TripTotalsOutput = {
  fuelCost: number;
  totalTripCost: number;
  grossProfit: number;
  balanceDue: number;
};

export function computeTripTotals(input: TripTotalsInput): TripTotalsOutput {
  const fuelCost = round2(input.fuelLitres * input.dieselPricePerLitre);
  const totalTripCost = round2(
    input.driverSalary +
      input.dispatchFee +
      input.managerFee +
      fuelCost +
      input.otherExpenses
  );
  const grossProfit = round2(input.customerCharge - totalTripCost);
  const balanceDue = round2(input.customerCharge - input.paidAmount);
  return { fuelCost, totalTripCost, grossProfit, balanceDue };
}

// ─────────────────────────────────────────────────
// Resolve trip status: fully paid → "paid" (regardless of what user picked)
// If they pass "paid" but balance remains, fall back to "completed"
// ─────────────────────────────────────────────────
type TripStatus = "planned" | "in_progress" | "completed" | "paid";

function resolveTripStatus(
  passed: TripStatus | undefined,
  balanceDue: number
): TripStatus {
  if (balanceDue <= 0.01) return "paid";
  if (passed === "paid") return "completed";
  return passed ?? "completed";
}

// ─────────────────────────────────────────────────
// Generate TRP-000001 atomically
// ─────────────────────────────────────────────────
async function nextTripNumber(
  tx: Prisma.TransactionClient,
  businessId: string
): Promise<string> {
  const rows = await tx.$queryRaw<Array<{ tripSeq: number }>>`
    UPDATE "businesses"
    SET "tripSeq" = "tripSeq" + 1
    WHERE id = ${businessId}
    RETURNING "tripSeq"
  `;
  if (!rows.length) throw new TripError("Business not found", 500);
  return `TRP-${String(rows[0].tripSeq).padStart(6, "0")}`;
}

// ─────────────────────────────────────────────────
// CREATE
// ─────────────────────────────────────────────────
export type CreateTripParams = {
  businessId: string;
  userId: string;
  tripDate: Date;
  status?: "planned" | "in_progress" | "completed" | "paid";
  truckId: string;
  driverId: string;
  customerId?: string | null;
  customerName?: string | null;
  customerPhone?: string | null;
  origin: string;
  destination: string;
  distanceKm?: number | null;
  loadDescription?: string | null;
  loadWeightTons?: number | null;
  relatedOrderIds?: string[];
  customerCharge: number;
  paidAmount: number;
  driverSalary: number;
  dispatchFee: number;
  managerFee: number;
  fuelLitres: number;
  dieselPricePerLitre: number;
  otherExpenses: number;
  notes?: string | null;
};

export async function createTrip(
  tx: Prisma.TransactionClient,
  params: CreateTripParams
) {
  // Validate truck, driver, customer, order — all must belong to this business
  const [truck, driver] = await Promise.all([
    tx.truck.findFirst({
      where: { id: params.truckId, businessId: params.businessId },
      select: { id: true, status: true },
    }),
    tx.driver.findFirst({
      where: { id: params.driverId, businessId: params.businessId },
      select: { id: true, status: true },
    }),
  ]);
  if (!truck) throw new TripError("Truck not found", 404);
  if (truck.status === "inactive") throw new TripError("Truck is inactive");
  if (!driver) throw new TripError("Driver not found", 404);
  if (driver.status === "inactive") throw new TripError("Driver is inactive");

  // Customer is optional — but if provided, must belong to business
  let resolvedCustomerName: string | null = params.customerName ?? null;
  let resolvedCustomerPhone = params.customerPhone ?? null;
  if (params.customerId) {
    const customer = await tx.customer.findFirst({
      where: { id: params.customerId, businessId: params.businessId },
      select: { name: true, phone: true },
    });
    if (!customer) throw new TripError("Customer not found", 404);
    resolvedCustomerName = customer.name;
    resolvedCustomerPhone = customer.phone;
  }

  // Related orders are optional — all must belong to this business
  const relatedOrderIds = Array.from(new Set(params.relatedOrderIds ?? []));
  if (relatedOrderIds.length > 0) {
    const orders = await tx.order.findMany({
      where: { id: { in: relatedOrderIds }, businessId: params.businessId },
      select: { id: true },
    });
    if (orders.length !== relatedOrderIds.length) {
      throw new TripError("One or more related orders not found", 404);
    }
  }

  const totals = computeTripTotals({
    customerCharge: params.customerCharge,
    paidAmount: params.paidAmount,
    driverSalary: params.driverSalary,
    dispatchFee: params.dispatchFee,
    managerFee: params.managerFee,
    fuelLitres: params.fuelLitres,
    dieselPricePerLitre: params.dieselPricePerLitre,
    otherExpenses: params.otherExpenses,
  });

  const tripNumber = await nextTripNumber(tx, params.businessId);

  const trip = await tx.trip.create({
    data: {
      businessId: params.businessId,
      tripNumber,
      tripDate: params.tripDate,
      status: resolveTripStatus(params.status, totals.balanceDue),
      truckId: params.truckId,
      driverId: params.driverId,
      customerId: params.customerId ?? null,
      customerName: resolvedCustomerName,
      customerPhone: resolvedCustomerPhone,
      origin: params.origin,
      destination: params.destination,
      distanceKm: params.distanceKm != null ? dec(params.distanceKm) : null,
      loadDescription: params.loadDescription || null,
      loadWeightTons: params.loadWeightTons != null ? dec(params.loadWeightTons) : null,
      customerCharge: dec(params.customerCharge),
      paidAmount: dec(params.paidAmount),
      balanceDue: dec(totals.balanceDue),
      driverSalary: dec(params.driverSalary),
      dispatchFee: dec(params.dispatchFee),
      managerFee: dec(params.managerFee),
      fuelLitres: dec(params.fuelLitres),
      dieselPricePerLitre: dec(params.dieselPricePerLitre),
      fuelCost: dec(totals.fuelCost),
      otherExpenses: dec(params.otherExpenses),
      totalTripCost: dec(totals.totalTripCost),
      grossProfit: dec(totals.grossProfit),
      notes: params.notes || null,
      createdBy: params.userId,
    },
    select: { id: true, tripNumber: true },
  });

  // Insert junction rows for the related orders (M2M)
  for (const orderId of relatedOrderIds) {
    await tx.$executeRaw`
      INSERT INTO "_TripRelatedOrders" ("A", "B")
      VALUES (${orderId}, ${trip.id})
    `;
  }

  return trip;
}

// ─────────────────────────────────────────────────
// UPDATE
// ─────────────────────────────────────────────────
export type UpdateTripParams = CreateTripParams & { tripId: string };

export async function updateTrip(
  tx: Prisma.TransactionClient,
  params: UpdateTripParams
) {
  const existing = await tx.trip.findFirst({
    where: { id: params.tripId, businessId: params.businessId },
  });
  if (!existing) throw new TripError("Trip not found", 404);
  // Same validations as create
  const [truck, driver] = await Promise.all([
    tx.truck.findFirst({
      where: { id: params.truckId, businessId: params.businessId },
      select: { id: true },
    }),
    tx.driver.findFirst({
      where: { id: params.driverId, businessId: params.businessId },
      select: { id: true },
    }),
  ]);
  if (!truck) throw new TripError("Truck not found", 404);
  if (!driver) throw new TripError("Driver not found", 404);

  // Validate related orders belong to business
  const updateRelatedOrderIds = Array.from(new Set(params.relatedOrderIds ?? []));
  if (updateRelatedOrderIds.length > 0) {
    const orders = await tx.order.findMany({
      where: { id: { in: updateRelatedOrderIds }, businessId: params.businessId },
      select: { id: true },
    });
    if (orders.length !== updateRelatedOrderIds.length) {
      throw new TripError("One or more related orders not found", 404);
    }
  }

  let resolvedCustomerName: string | null = params.customerName ?? null;
  let resolvedCustomerPhone = params.customerPhone ?? null;
  if (params.customerId) {
    const customer = await tx.customer.findFirst({
      where: { id: params.customerId, businessId: params.businessId },
      select: { name: true, phone: true },
    });
    if (!customer) throw new TripError("Customer not found", 404);
    resolvedCustomerName = customer.name;
    resolvedCustomerPhone = customer.phone;
  }

  const totals = computeTripTotals({
    customerCharge: params.customerCharge,
    paidAmount: params.paidAmount,
    driverSalary: params.driverSalary,
    dispatchFee: params.dispatchFee,
    managerFee: params.managerFee,
    fuelLitres: params.fuelLitres,
    dieselPricePerLitre: params.dieselPricePerLitre,
    otherExpenses: params.otherExpenses,
  });

  await tx.trip.update({
    where: { id: params.tripId },
    data: {
      tripDate: params.tripDate,
      status: resolveTripStatus(params.status, totals.balanceDue),
      truckId: params.truckId,
      driverId: params.driverId,
      customerId: params.customerId ?? null,
      customerName: resolvedCustomerName,
      customerPhone: resolvedCustomerPhone,
      origin: params.origin,
      destination: params.destination,
      distanceKm: params.distanceKm != null ? dec(params.distanceKm) : null,
      loadDescription: params.loadDescription || null,
      loadWeightTons: params.loadWeightTons != null ? dec(params.loadWeightTons) : null,
      customerCharge: dec(params.customerCharge),
      paidAmount: dec(params.paidAmount),
      balanceDue: dec(totals.balanceDue),
      driverSalary: dec(params.driverSalary),
      dispatchFee: dec(params.dispatchFee),
      managerFee: dec(params.managerFee),
      fuelLitres: dec(params.fuelLitres),
      dieselPricePerLitre: dec(params.dieselPricePerLitre),
      fuelCost: dec(totals.fuelCost),
      otherExpenses: dec(params.otherExpenses),
      totalTripCost: dec(totals.totalTripCost),
      grossProfit: dec(totals.grossProfit),
      notes: params.notes || null,
    },
  });

  // Replace all related order links: delete existing then insert new
  await tx.$executeRaw`DELETE FROM "_TripRelatedOrders" WHERE "B" = ${params.tripId}`;
  for (const orderId of updateRelatedOrderIds) {
    await tx.$executeRaw`
      INSERT INTO "_TripRelatedOrders" ("A", "B")
      VALUES (${orderId}, ${params.tripId})
    `;
  }
}

// ─────────────────────────────────────────────────
// DELETE
// ─────────────────────────────────────────────────
export async function deleteTrip(
  tx: Prisma.TransactionClient,
  params: { businessId: string; tripId: string }
) {
  const existing = await tx.trip.findFirst({
    where: { id: params.tripId, businessId: params.businessId },
  });
  if (!existing) throw new TripError("Trip not found", 404);
  if (existing.status === "paid") {
    throw new TripError("Cannot delete a paid trip", 409);
  }

  const expenseCount = await tx.tripExpense.count({
    where: { tripId: params.tripId },
  });
  if (expenseCount > 0) {
    throw new TripError(
      `Cannot delete — ${expenseCount} expense${expenseCount === 1 ? "" : "s"} linked to this trip`,
      409
    );
  }

  await tx.trip.delete({ where: { id: params.tripId } });
  return { tripNumber: existing.tripNumber };
}

// ─────────────────────────────────────────────────
// RECORD PAYMENT
// Appends to paidAmount, recomputes balanceDue,
// auto-promotes to "paid" when balance = 0.
// Rejects overpayment.
// ─────────────────────────────────────────────────
export type RecordPaymentParams = {
  businessId: string;
  tripId: string;
  amount: number;
};

export type RecordPaymentResult = {
  newPaidAmount: number;
  balanceDue: number;
  status: string;
};

export async function recordTripPayment(
  tx: Prisma.TransactionClient,
  params: RecordPaymentParams
): Promise<RecordPaymentResult> {
  if (params.amount <= 0) {
    throw new TripError("Payment amount must be greater than zero");
  }

  const trip = await tx.trip.findFirst({
    where: { id: params.tripId, businessId: params.businessId },
  });
  if (!trip) throw new TripError("Trip not found", 404);

  const customerCharge = Number(trip.customerCharge);
  const currentPaid = Number(trip.paidAmount);
  const currentBalance = round2(customerCharge - currentPaid);

  if (currentBalance <= 0.01) {
    throw new TripError("This trip is already fully paid", 409);
  }
  if (params.amount > currentBalance + 0.01) {
    throw new TripError(
      `Payment exceeds outstanding balance. Outstanding: ${currentBalance.toFixed(2)}`
    );
  }

  const newPaidAmount = round2(currentPaid + params.amount);
  const newBalance = round2(customerCharge - newPaidAmount);
  const fullyPaid = newBalance <= 0.01;

  const newStatus = fullyPaid ? "paid" : trip.status;
  const newPaidAt = fullyPaid ? new Date() : trip.paidAt;

  await tx.trip.update({
    where: { id: params.tripId },
    data: {
      paidAmount: dec(newPaidAmount),
      balanceDue: dec(newBalance),
      status: newStatus,
      paidAt: newPaidAt,
    },
  });

  return {
    newPaidAmount,
    balanceDue: newBalance,
    status: newStatus,
  };
}
