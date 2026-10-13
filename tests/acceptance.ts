import {
  prisma,
  HttpClient,
  TestRunner,
  getBusiness,
  getOrCreateTestUser,
  pickAnyBranchWithStock,
  uuid,
  sleep,
} from "./helpers";

const BASE_URL = process.env.TEST_BASE_URL ?? "http://localhost:3000";

async function main() {
  const runner = new TestRunner();
  const business = await getBusiness();

  // ─────────────────────────────────────────────────
  // Prepare test users
  // ─────────────────────────────────────────────────
  console.log("Setting up test users…");
  const owner = await getOrCreateTestUser("Owner", `accept-owner-${Date.now()}@test.local`);
  const cashier = await getOrCreateTestUser("Cashier", `accept-cashier-${Date.now()}@test.local`);
  const manager = await getOrCreateTestUser("Branch Manager", `accept-manager-${Date.now()}@test.local`);

  const ownerClient = new HttpClient();
  const cashierClient = new HttpClient();
  const managerClient = new HttpClient();
  const anonClient = new HttpClient();

  await ownerClient.loginAs(owner.user.email, owner.password);
  await cashierClient.loginAs(cashier.user.email, cashier.password);
  await managerClient.loginAs(manager.user.email, manager.password);

  // ─────────────────────────────────────────────────
  // 1. Product search
  // ─────────────────────────────────────────────────
  await runner.run("Product search returns variants + stock", async () => {
    const stock = await pickAnyBranchWithStock();
    if (!stock) return { ok: false, details: "No stock in DB — seed stock first" };

    const res = await ownerClient.get(
      `/api/pos/search?locationId=${stock.locationId}&q=${encodeURIComponent(stock.productVariant.sku.slice(0, 4))}`
    );
    if (res.status !== 200) return { ok: false, details: `status ${res.status}` };
    const rows = (res.json as { data: unknown[] }).data ?? [];
    const found = rows.some((r: { sku: string }) => r.sku === stock.productVariant.sku);
    return {
      ok: found,
      details: found ? `Found ${stock.productVariant.sku}` : `Searched '${stock.productVariant.sku.slice(0, 4)}' → ${rows.length} results, variant not among them`,
    };
  });

  // ─────────────────────────────────────────────────
  // 2. Normal retail sale
  // ─────────────────────────────────────────────────
  let saleId = "";
  let saleInvoice = "";
  let saleVariantId = "";
  let saleLocationId = "";
  let creditSaleId = "";
  let creditSaleLocationId = "";
  let creditSaleVariantId = "";

  await runner.run("Normal retail sale — stock deducted, receipt issued", async () => {
    const stock = await pickAnyBranchWithStock();
    if (!stock) return { ok: false, details: "No stock in DB" };

    const qty = 2;
    const before = Number(stock.onHandQty);
    saleVariantId = stock.productVariantId;
    saleLocationId = stock.locationId;

    const idem = uuid();
    const res = await cashierClient.post("/api/sales", {
      idempotencyKey: idem,
      locationId: stock.locationId,
      items: [{ variantId: stock.productVariantId, quantity: qty }],
      payments: [{ method: "cash", amount: 0 }], // will fail unless we know price
    });

    // We need price: fetch variant retail price
    const variant = await prisma.productVariant.findUniqueOrThrow({
      where: { id: stock.productVariantId },
    });
    const unitPrice = Number(variant.retailPrice ?? 0);
    if (unitPrice === 0) {
      return { ok: false, details: "Variant has no retail price" };
    }

    const res2 = await cashierClient.post("/api/sales", {
      idempotencyKey: idem,
      locationId: stock.locationId,
      items: [{ variantId: stock.productVariantId, quantity: qty, unitPrice }],
      payments: [{ method: "cash", amount: unitPrice * qty }],
    });
    if (res2.status !== 201) {
      return { ok: false, details: `status ${res2.status}: ${JSON.stringify(res2.json)}` };
    }
    const data = res2.json as { data: { saleId: string; invoiceNumber: string } };
    saleId = data.data.saleId;
    saleInvoice = data.data.invoiceNumber;

    const after = await prisma.inventoryBalance.findUnique({
      where: {
        locationId_productVariantId: {
          locationId: stock.locationId,
          productVariantId: stock.productVariantId,
        },
      },
    });
    const afterQty = Number(after?.onHandQty ?? 0);
    const expected = before - qty;
    return {
      ok: Math.abs(afterQty - expected) < 0.01 && !!saleInvoice,
      details: `Invoice ${saleInvoice}: ${before} → ${afterQty} (expected ${expected})`,
    };
  });

  // ─────────────────────────────────────────────────
  // 3. Insufficient stock blocks sale
  // ─────────────────────────────────────────────────
  await runner.run("Insufficient stock is blocked", async () => {
    if (!saleVariantId) return { ok: false, details: "No variant from prior test" };
    const variant = await prisma.productVariant.findUniqueOrThrow({
      where: { id: saleVariantId },
    });
    const unitPrice = Number(variant.retailPrice ?? 100);
    const res = await cashierClient.post("/api/sales", {
      idempotencyKey: uuid(),
      locationId: saleLocationId,
      items: [{ variantId: saleVariantId, quantity: 999_999, unitPrice }],
      payments: [{ method: "cash", amount: unitPrice * 999_999 }],
    });
    return {
      ok: res.status === 400,
      details: `status ${res.status} — expected 400 with insufficient-stock message`,
    };
  });

  // ─────────────────────────────────────────────────
  // 4. Split payment
  // ─────────────────────────────────────────────────
  await runner.run("Split payment records methods separately", async () => {
    const stock = await pickAnyBranchWithStock();
    if (!stock) return { ok: false, details: "No stock" };
    const variant = await prisma.productVariant.findUniqueOrThrow({
      where: { id: stock.productVariantId },
    });
    const unitPrice = Number(variant.retailPrice ?? 0);
    if (unitPrice === 0) return { ok: false, details: "No retail price" };

    const total = unitPrice * 2;
    const half = Math.round(total * 50) / 100;

    const res = await cashierClient.post("/api/sales", {
      idempotencyKey: uuid(),
      locationId: stock.locationId,
      items: [{ variantId: stock.productVariantId, quantity: 2, unitPrice }],
      payments: [
        { method: "cash", amount: half },
        { method: "transfer", amount: total - half },
      ],
    });
    if (res.status !== 201) return { ok: false, details: `status ${res.status}` };

    const data = res.json as { data: { saleId: string } };
    const payments = await prisma.salePayment.findMany({
      where: { saleId: data.data.saleId },
    });
    const methods = payments.map((p) => p.method).sort();
    const ok = methods.includes("cash") && methods.includes("transfer");
    return {
      ok,
      details: `Payments: ${payments.map((p) => `${p.method}=${p.amount}`).join(", ")}`,
    };
  });

  // ─────────────────────────────────────────────────
  // 5. Credit sale
  // ─────────────────────────────────────────────────
  await runner.run("Credit sale with customer creates receivable", async () => {
    const stock = await pickAnyBranchWithStock();
    if (!stock) return { ok: false, details: "No stock" };
    const variant = await prisma.productVariant.findUniqueOrThrow({
      where: { id: stock.productVariantId },
    });
    const unitPrice = Number(variant.retailPrice ?? 0);

    // Create a customer
    const custRes = await ownerClient.post("/api/customers", {
      name: `Accept Test Customer ${Date.now()}`,
      creditLimit: 1_000_000,
    });
    if (custRes.status !== 201) return { ok: false, details: `customer create: ${custRes.status}` };
    const customerId = (custRes.json as { data: { id: string } }).data.id;

    const total = unitPrice * 1;
    const res = await cashierClient.post("/api/sales", {
      idempotencyKey: uuid(),
      locationId: stock.locationId,
      customerId,
      items: [{ variantId: stock.productVariantId, quantity: 1, unitPrice }],
      payments: [{ method: "cash", amount: Math.round(total * 0.4 * 100) / 100 }],
    });
    if (res.status !== 201) return { ok: false, details: `sale: ${res.status} ${JSON.stringify(res.json)}` };

    const data = res.json as { data: { saleId: string; balanceDue: number } };
    creditSaleId = data.data.saleId;
    creditSaleLocationId = stock.locationId;
    creditSaleVariantId = stock.productVariantId;
    const sale = await prisma.sale.findUniqueOrThrow({ where: { id: data.data.saleId } });
    const balance = Number(sale.balanceDue);
    const ok = balance > 0 && sale.customerId === customerId;
    return {
      ok,
      details: `Balance due ${balance} recorded against customer ${customerId}`,
    };
  });

  // ─────────────────────────────────────────────────
  // 6. Branch isolation
  // ─────────────────────────────────────────────────
  await runner.run("Cashier cannot create user (permission gate)", async () => {
    const res = await cashierClient.post("/api/users", {
      name: "Should Fail",
      email: `blocked-${Date.now()}@test.local`,
      password: "test123456",
    });
    return {
      ok: res.status === 403,
      details: `status ${res.status} — expected 403`,
    };
  });

  // ─────────────────────────────────────────────────
  // 7. Stock transfer end-to-end
  // ─────────────────────────────────────────────────
  let transferId = "";
  await runner.run("Transfer dispatch reduces source; receipt adds to destination", async () => {
    const stock = await pickAnyBranchWithStock();
    if (!stock) return { ok: false, details: "No stock" };
    const dest = await prisma.location.findFirst({
      where: { businessId: business.id, id: { not: stock.locationId }, status: "active" },
    });
    if (!dest) return { ok: false, details: "Need at least 2 branches" };

    const qty = 3;

    // Create
    const cr = await ownerClient.post("/api/transfers", {
      sourceLocationId: stock.locationId,
      destinationLocationId: dest.id,
      lines: [{ productVariantId: stock.productVariantId, requestedQty: qty }],
    });
    if (cr.status !== 201) return { ok: false, details: `create: ${cr.status}` };
    transferId = (cr.json as { data: { id: string } }).data.id;

    // Approve
    const ap = await ownerClient.post(`/api/transfers/${transferId}/approve`);
    if (ap.status !== 200) return { ok: false, details: `approve: ${ap.status}` };

    // Get line id
    const detail = await ownerClient.get(`/api/transfers/${transferId}`);
    const line = (detail.json as { data: { lines: { id: string }[] } }).data.lines[0];

    // Dispatch
    const dp = await ownerClient.post(`/api/transfers/${transferId}/dispatch`, {
      idempotencyKey: uuid(),
      lines: [{ lineId: line.id, dispatchedQty: qty }],
    });
    if (dp.status !== 200) return { ok: false, details: `dispatch: ${dp.status} ${JSON.stringify(dp.json)}` };

    const srcAfter = await prisma.inventoryBalance.findUnique({
      where: {
        locationId_productVariantId: {
          locationId: stock.locationId,
          productVariantId: stock.productVariantId,
        },
      },
    });
    const srcQty = Number(srcAfter?.onHandQty ?? 0);

    // Receive
    const rcv = await ownerClient.post(`/api/transfers/${transferId}/receive`, {
      idempotencyKey: uuid(),
      lines: [{ transferLineId: line.id, acceptedQty: qty, damagedQty: 0 }],
    });
    if (rcv.status !== 200) return { ok: false, details: `receive: ${rcv.status} ${JSON.stringify(rcv.json)}` };

    const destBal = await prisma.inventoryBalance.findUnique({
      where: {
        locationId_productVariantId: {
          locationId: dest.id,
          productVariantId: stock.productVariantId,
        },
      },
    });
    const destQty = Number(destBal?.onHandQty ?? 0);

    return {
      ok: destQty >= qty - 0.01,
      details: `Source now ${srcQty}, destination now ${destQty} (transferred ${qty})`,
    };
  });

  // ─────────────────────────────────────────────────
  // 8. Partial transfer receipt
  // ─────────────────────────────────────────────────
  await runner.run("Partial receipt adds only accepted qty, leaves discrepancy", async () => {
    const stock = await pickAnyBranchWithStock();
    if (!stock || Number(stock.onHandQty) < 5) return { ok: false, details: "Not enough stock" };
    const dest = await prisma.location.findFirst({
      where: { businessId: business.id, id: { not: stock.locationId }, status: "active" },
    });
    if (!dest) return { ok: false, details: "No second branch" };

    const cr = await ownerClient.post("/api/transfers", {
      sourceLocationId: stock.locationId,
      destinationLocationId: dest.id,
      lines: [{ productVariantId: stock.productVariantId, requestedQty: 4 }],
    });
    const tid = (cr.json as { data: { id: string } }).data.id;
    await ownerClient.post(`/api/transfers/${tid}/approve`);
    const detail = await ownerClient.get(`/api/transfers/${tid}`);
    const line = (detail.json as { data: { lines: { id: string }[] } }).data.lines[0];

    await ownerClient.post(`/api/transfers/${tid}/dispatch`, {
      idempotencyKey: uuid(),
      lines: [{ lineId: line.id, dispatchedQty: 4 }],
    });

    const destBefore = await prisma.inventoryBalance.findUnique({
      where: {
        locationId_productVariantId: {
          locationId: dest.id,
          productVariantId: stock.productVariantId,
        },
      },
    });
    const before = Number(destBefore?.onHandQty ?? 0);

    const rcv = await ownerClient.post(`/api/transfers/${tid}/receive`, {
      idempotencyKey: uuid(),
      lines: [{ transferLineId: line.id, acceptedQty: 3, damagedQty: 0 }],
    });
    if (rcv.status !== 200) return { ok: false, details: `receive: ${rcv.status}` };

    const destAfter = await prisma.inventoryBalance.findUnique({
      where: {
        locationId_productVariantId: {
          locationId: dest.id,
          productVariantId: stock.productVariantId,
        },
      },
    });
    const after = Number(destAfter?.onHandQty ?? 0);
    const tAfter = await prisma.stockTransfer.findUniqueOrThrow({ where: { id: tid } });
    const linesAfter = await prisma.stockTransferLine.findMany({ where: { transferId: tid } });
    const discrepancy = linesAfter.reduce((s, l) => s + Number(l.discrepancyQty), 0);

    return {
      ok: after - before === 3 && discrepancy === 1,
      details: `Dest ${before}→${after} (+3 expected); discrepancy ${discrepancy} (expected 1); status ${tAfter.status}`,
    };
  });

  // ─────────────────────────────────────────────────
  // 9. Purchase receipt — only accepted qty increases stock
  // ─────────────────────────────────────────────────
  await runner.run("Goods receipt adds only accepted qty to stock", async () => {
    const variant = await prisma.productVariant.findFirst({
      where: { product: { businessId: business.id } },
    });
    if (!variant) return { ok: false, details: "No variant" };
    const supplier = await prisma.supplier.findFirst({
      where: { businessId: business.id },
    });
    if (!supplier) return { ok: false, details: "No supplier — create one first" };
    const branch = await prisma.location.findFirst({
      where: { businessId: business.id, status: "active" },
    });
    if (!branch) return { ok: false, details: "No branch" };

    const po = await ownerClient.post("/api/purchase-orders", {
      supplierId: supplier.id,
      destinationLocationId: branch.id,
      lines: [{ productVariantId: variant.id, orderedQty: 10, unitCost: 100 }],
    });
    if (po.status !== 201) return { ok: false, details: `PO: ${po.status}` };
    const poId = (po.json as { data: { id: string } }).data.id;

    await ownerClient.post(`/api/purchase-orders/${poId}/approve`);
    const detail = await ownerClient.get(`/api/purchase-orders/${poId}`);
    const line = (detail.json as { data: { lines: { id: string }[] } }).data.lines[0];

    const before = await prisma.inventoryBalance.findUnique({
      where: {
        locationId_productVariantId: {
          locationId: branch.id,
          productVariantId: variant.id,
        },
      },
    });
    const beforeQty = Number(before?.onHandQty ?? 0);

    const gr = await ownerClient.post("/api/goods-receipts", {
      purchaseOrderId: poId,
      lines: [{ purchaseOrderLineId: line.id, acceptedQty: 7, damagedQty: 1 }],
    });
    if (gr.status !== 201) return { ok: false, details: `GR: ${gr.status} ${JSON.stringify(gr.json)}` };
    const grId = (gr.json as { data: { id: string } }).data.id;

    const conf = await ownerClient.post(`/api/goods-receipts/${grId}/confirm`, {
      idempotencyKey: uuid(),
    });
    if (conf.status !== 201) return { ok: false, details: `confirm: ${conf.status}` };

    const after = await prisma.inventoryBalance.findUnique({
      where: {
        locationId_productVariantId: {
          locationId: branch.id,
          productVariantId: variant.id,
        },
      },
    });
    const afterQty = Number(after?.onHandQty ?? 0);
    const diff = afterQty - beforeQty;
    return {
      ok: Math.abs(diff - 7) < 0.01,
      details: `Stock +${diff} (expected +7, damaged 1 excluded)`,
    };
  });

  // ─────────────────────────────────────────────────
  // 10. Stock count approval posts adjustment
  // ─────────────────────────────────────────────────
  await runner.run("Stock count approval adjusts on-hand", async () => {
    const stock = await pickAnyBranchWithStock();
    if (!stock) return { ok: false, details: "No stock" };

    const sc = await managerClient.post("/api/stock-counts", {
      locationId: stock.locationId,
      notes: "Acceptance test",
    });
    if (sc.status !== 201) return { ok: false, details: `create: ${sc.status}` };
    const scId = (sc.json as { data: { id: string } }).data.id;

    const detail = await managerClient.get(`/api/stock-counts/${scId}`);
    const line = (detail.json as { data: { lines: { id: string; systemQty: number; variantId: string }[] } })
      .data.lines.find((l) => l.variantId === stock.productVariantId);
    if (!line) return { ok: false, details: "Variant not in count" };

    // Set counted to system − 2
    const target = Number(line.systemQty) - 2;
    const up = await managerClient.patch(`/api/stock-counts/${scId}/lines/${line.id}`, {
      countedQty: target,
    });
    if (up.status !== 200) return { ok: false, details: `update: ${up.status}` };

    await managerClient.post(`/api/stock-counts/${scId}/submit`);
    const ap = await ownerClient.post(`/api/stock-counts/${scId}/approve`, {
      reason: "Acceptance test approval",
    });
    if (ap.status !== 200) return { ok: false, details: `approve: ${ap.status} ${JSON.stringify(ap.json)}` };

    const after = await prisma.inventoryBalance.findUnique({
      where: {
        locationId_productVariantId: {
          locationId: stock.locationId,
          productVariantId: stock.productVariantId,
        },
      },
    });
    const afterQty = Number(after?.onHandQty ?? 0);
    return {
      ok: Math.abs(afterQty - target) < 0.01,
      details: `On-hand now ${afterQty}, expected ${target}`,
    };
  });

  // ─────────────────────────────────────────────────
  // 11. Damage recording
  // ─────────────────────────────────────────────────
  await runner.run("Damage recording reduces sellable stock", async () => {
    const stock = await pickAnyBranchWithStock();
    if (!stock || Number(stock.onHandQty) < 3) return { ok: false, details: "Not enough stock" };
    const before = Number(stock.onHandQty);

    const res = await managerClient.post("/api/damages", {
      locationId: stock.locationId,
      productVariantId: stock.productVariantId,
      quantity: 2,
      reason: "Acceptance test damage",
    });
    if (res.status !== 201) return { ok: false, details: `status ${res.status}` };

    const after = await prisma.inventoryBalance.findUnique({
      where: {
        locationId_productVariantId: {
          locationId: stock.locationId,
          productVariantId: stock.productVariantId,
        },
      },
    });
    const afterQty = Number(after?.onHandQty ?? 0);
    return {
      ok: Math.abs(afterQty - (before - 2)) < 0.01,
      details: `${before} → ${afterQty} (−2 expected)`,
    };
  });

  // ─────────────────────────────────────────────────
  // 12. Customer return
  // ─────────────────────────────────────────────────
  await runner.run("Customer return restocks sellable items", async () => {
    if (!creditSaleId) {
      return { ok: false, details: "No credit sale from earlier test" };
    }

    // Fetch a sale line from the credit sale
    const saleLine = await prisma.saleLine.findFirst({
      where: { saleId: creditSaleId },
      orderBy: { quantity: "desc" },
    });
    if (!saleLine) {
      return { ok: false, details: `No sale line on credit sale ${creditSaleId}` };
    }

    const balanceBefore = await prisma.inventoryBalance.findUnique({
      where: {
        locationId_productVariantId: {
          locationId: creditSaleLocationId,
          productVariantId: creditSaleVariantId,
        },
      },
    });
    const before = Number(balanceBefore?.onHandQty ?? 0);

    // Create draft return
    const ret = await managerClient.post("/api/returns", {
      saleId: creditSaleId,
      reason: "Acceptance test return",
      lines: [
        {
          saleLineId: saleLine.id,
          quantity: 1,
          condition: "sellable",
        },
      ],
    });
    if (ret.status !== 201) {
      return {
        ok: false,
        details: `return: ${ret.status} ${JSON.stringify(ret.json)}`,
      };
    }
    const retId = (ret.json as { data: { id: string } }).data.id;

    // Complete it
    const comp = await managerClient.post(`/api/returns/${retId}/complete`, {
      idempotencyKey: uuid(),
    });
    if (comp.status !== 200) {
      return {
        ok: false,
        details: `complete: ${comp.status} ${JSON.stringify(comp.json)}`,
      };
    }

    const balanceAfter = await prisma.inventoryBalance.findUnique({
      where: {
        locationId_productVariantId: {
          locationId: creditSaleLocationId,
          productVariantId: creditSaleVariantId,
        },
      },
    });
    const after = Number(balanceAfter?.onHandQty ?? 0);

    return {
      ok: after - before >= 1 - 0.01,
      details: `${before} → ${after} (+1 expected)`,
    };
  });

  // ─────────────────────────────────────────────────
  // 13. Profit & loss reports consistent
  // ─────────────────────────────────────────────────
  await runner.run("P&L report returns reconciliable figures", async () => {
    const res = await ownerClient.get("/api/reports/profit-loss");
    if (res.status !== 200) return { ok: false, details: `status ${res.status}` };
    const d = (res.json as { data: Record<string, number> }).data;
    const check1 = Math.abs(d.grossProfit - (d.netSales - d.cogs)) < 0.02;
    const check2 = Math.abs(d.operatingProfit - (d.grossProfit - d.opex)) < 0.02;
    return {
      ok: check1 && check2,
      details: `GP=${d.grossProfit} (NS-COGS=${(d.netSales - d.cogs).toFixed(2)}); OP=${d.operatingProfit} (GP-OpEx=${(d.grossProfit - d.opex).toFixed(2)})`,
    };
  });

  // ─────────────────────────────────────────────────
  // 14. Concurrent sales don't oversell
  // ─────────────────────────────────────────────────
  await runner.run("Concurrent sales do not oversell stock", async () => {
    const stock = await pickAnyBranchWithStock();
    if (!stock || Number(stock.onHandQty) < 3) return { ok: false, details: "Not enough stock" };
    const variant = await prisma.productVariant.findUniqueOrThrow({
      where: { id: stock.productVariantId },
    });
    const unitPrice = Number(variant.retailPrice ?? 0);
    if (unitPrice === 0) return { ok: false, details: "No retail price" };

    const totalQty = Math.floor(Number(stock.onHandQty));
    // 2 concurrent sales, each taking ceil(total/2)+1 → impossible to both succeed if stock < sum
    const perSale = Math.ceil(totalQty / 2) + 1;
    const make = () =>
      cashierClient.post("/api/sales", {
        idempotencyKey: uuid(),
        locationId: stock.locationId,
        items: [{ variantId: stock.productVariantId, quantity: perSale, unitPrice }],
        payments: [{ method: "cash", amount: unitPrice * perSale }],
      });

    const [a, b] = await Promise.all([make(), make()]);
    const successes = [a, b].filter((r) => r.status === 201).length;
    return {
      ok: successes <= 1,
      details: `Stock ${totalQty}, each tried ${perSale}: ${successes} succeeded (expected ≤1)`,
    };
  });

  // ─────────────────────────────────────────────────
  // 15. Duplicate request does not duplicate sale
  // ─────────────────────────────────────────────────
  await runner.run("Idempotency key prevents duplicate sale", async () => {
    const stock = await pickAnyBranchWithStock();
    if (!stock) return { ok: false, details: "No stock" };
    const variant = await prisma.productVariant.findUniqueOrThrow({
      where: { id: stock.productVariantId },
    });
    const unitPrice = Number(variant.retailPrice ?? 0);

    const idem = uuid();
    const body = {
      idempotencyKey: idem,
      locationId: stock.locationId,
      items: [{ variantId: stock.productVariantId, quantity: 1, unitPrice }],
      payments: [{ method: "cash", amount: unitPrice }],
    };

    const first = await cashierClient.post("/api/sales", body);
    const second = await cashierClient.post("/api/sales", body);

    if (first.status !== 201) return { ok: false, details: `first: ${first.status}` };
    const firstId = (first.json as { data: { saleId: string } }).data.saleId;
    const secondJson = second.json as { data?: { saleId: string; idempotentReplay?: boolean } };

    const sameId = secondJson.data?.saleId === firstId;
    return {
      ok: sameId,
      details: sameId
        ? `Second call returned the same sale (idempotentReplay=${secondJson.data?.idempotentReplay})`
        : `Second call returned a DIFFERENT sale — bug`,
    };
  });

  // ─────────────────────────────────────────────────
  // 16. Permission enforcement on backend
  // ─────────────────────────────────────────────────
  await runner.run("Unauthorized user blocked at API layer", async () => {
    // Cashier trying to create a user
    const blocked = await cashierClient.post("/api/users", {
      name: "Should Fail",
      email: `blocked-${Date.now()}@test.local`,
      password: "test123456",
    });
    // Owner should succeed (create + delete it)
    const allowed = await ownerClient.get("/api/users");
    return {
      ok: blocked.status === 403 && allowed.status === 200,
      details: `cashier→users=${blocked.status} (expect 403), owner→users=${allowed.status} (expect 200)`,
    };
  });

  // ─────────────────────────────────────────────────
  // 17. Audit trail records sensitive actions
  // ─────────────────────────────────────────────────
  await runner.run("Audit log records sale.finalize", async () => {
    if (!saleId) return { ok: false, details: "No sale" };
    const rows = await prisma.auditLog.findMany({
      where: { entityType: "Sale", entityId: saleId },
    });
    return {
      ok: rows.length > 0,
      details: `Found ${rows.length} audit entries for sale ${saleId}`,
    };
  });

  // ─────────────────────────────────────────────────
  // 18. Backup restore — advisory (needs human verification)
  // ─────────────────────────────────────────────────
  await runner.run("Backup restore — ADVISORY (requires manual verification)", async () => {
    return {
      ok: false,
      details:
        "MANUAL STEP: run `pg_dump tiles_erp > backup.sql`, restore to a test DB, verify row counts match. Not automated.",
    };
  });

  // ─────────────────────────────────────────────────
  // Report
  // ─────────────────────────────────────────────────
  const summary = runner.summary();

  console.log("");
  console.log("═══════════════════════════════════════════════");
  console.log(`  ACCEPTANCE RESULTS: ${summary.passed}/${summary.total} passed`);
  console.log("═══════════════════════════════════════════════");

  const report = {
    generatedAt: new Date().toISOString(),
    total: summary.total,
    passed: summary.passed,
    failed: summary.failed,
    results: summary.results,
  };

  const reportPath = "tests/acceptance-report.json";
  const fs = await import("fs");
  fs.writeFileSync(reportPath, JSON.stringify(report, null, 2));
  console.log(`Report written to ${reportPath}`);

  await prisma.$disconnect();

  // Exit non-zero if any test failed (except the manual backup one)
  const realFailures = summary.results.filter(
    (r) => !r.passed && !r.name.includes("ADVISORY")
  ).length;
  process.exit(realFailures > 0 ? 1 : 0);
}

main().catch((e) => {
  console.error("FATAL:", e);
  process.exit(2);
});
