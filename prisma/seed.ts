import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();

// ─── Permission catalogue ─────────────────────────────────
const PERMISSIONS: { key: string; description: string; category: string }[] = [
  { key: "users.view", description: "View users", category: "Administration" },
  { key: "users.manage", description: "Create / edit / disable users", category: "Administration" },
  { key: "roles.view", description: "View roles and permissions", category: "Administration" },
  { key: "roles.manage", description: "Manage roles and permissions", category: "Administration" },
  { key: "branches.view", description: "View branches", category: "Administration" },
  { key: "branches.manage", description: "Manage branches", category: "Administration" },
  { key: "products.view", description: "View products", category: "Catalogue" },
  { key: "products.manage", description: "Manage products and variants", category: "Catalogue" },
  { key: "price.view", description: "View cost prices", category: "Pricing" },
  { key: "price.edit", description: "Edit selling prices", category: "Pricing" },
  { key: "discount.give", description: "Give discounts on sales", category: "Pricing" },
  { key: "sell.below_min", description: "Sell below minimum price", category: "Pricing" },
  { key: "sales.create", description: "Create sales", category: "Sales" },
  { key: "sales.view", description: "View sales", category: "Sales" },
  { key: "sales.void", description: "Void draft sales", category: "Sales" },
  { key: "sales.reverse", description: "Reverse finalized sales", category: "Sales" },
  { key: "credit.sale", description: "Approve credit sales", category: "Sales" },
  { key: "payment.receive", description: "Receive payments against debts", category: "Sales" },
  { key: "inventory.view", description: "View inventory", category: "Inventory" },
  { key: "inventory.adjust", description: "Adjust inventory", category: "Inventory" },
  { key: "stock.count", description: "Perform stock counts", category: "Inventory" },
  { key: "transfer.create", description: "Create stock transfers", category: "Inventory" },
  { key: "transfer.dispatch", description: "Dispatch stock transfers", category: "Inventory" },
  { key: "transfer.receive", description: "Receive stock transfers", category: "Inventory" },
  { key: "purchase.view", description: "View purchases", category: "Purchasing" },
  { key: "purchase.create", description: "Create purchase orders / receipts", category: "Purchasing" },
  { key: "purchase.approve", description: "Approve purchases", category: "Purchasing" },
  { key: "returns.process", description: "Process returns", category: "Returns" },
  { key: "refunds.process", description: "Process refunds", category: "Returns" },
  { key: "shift.open", description: "Open a cashier shift", category: "Shifts" },
  { key: "shift.close", description: "Close own cashier shift", category: "Shifts" },
  { key: "shift.view", description: "View cashier shifts", category: "Shifts" },
  { key: "shift.review", description: "Review and approve shift closures", category: "Shifts" },
  { key: "expenses.view", description: "View expenses", category: "Expenses" },
  { key: "expenses.create", description: "Record expenses", category: "Expenses" },
  { key: "expenses.approve", description: "Approve expenses", category: "Expenses" },
  { key: "reports.view", description: "View reports", category: "Reports" },
  { key: "reports.profit.view", description: "View profit and cost reports", category: "Reports" },
  { key: "reports.export", description: "Export reports", category: "Reports" },
  { key: "audit.view", description: "View audit log", category: "Audit" },
];

const ALL_PERMISSION_KEYS = PERMISSIONS.map((p) => p.key);

// ─── Default roles → permissions ──────────────────────────
const DEFAULT_ROLES: { name: string; description: string; permissions: string[] }[] = [
  {
    name: "Owner",
    description: "Full access to everything",
    permissions: ALL_PERMISSION_KEYS,
  },
  {
    name: "Operations Manager",
    description: "Manage stock, transfers, sales and operations",
    permissions: [
      "branches.view", "products.view", "products.manage", "price.view", "price.edit",
      "sales.view", "sales.create", "sales.reverse", "credit.sale", "payment.receive",
      "inventory.view", "inventory.adjust", "stock.count",
      "transfer.dispatch", "transfer.receive", "transfer.create",
      "purchase.view", "purchase.create", "purchase.approve",
      "returns.process",
      "reports.view", "reports.profit.view", "reports.export", "audit.view",
      "expenses.view", "expenses.create", "expenses.approve",
      "shift.open", "shift.close", "shift.view", "shift.review",
    ],
  },
  {
    name: "Branch Manager",
    description: "Manage an assigned branch",
    permissions: [
      "products.view", "price.view", "discount.give",
      "sales.view", "sales.create", "sales.void", "credit.sale", "payment.receive",
      "inventory.view", "inventory.adjust", "stock.count",
      "transfer.dispatch", "transfer.receive", "transfer.create",
      "purchase.view", "purchase.create",
      "returns.process", "refunds.process",
      "reports.view", "reports.export",
      "expenses.view", "expenses.create",
      "shift.open", "shift.close", "shift.view", "shift.review",
    ],
  },
  {
    name: "Cashier",
    description: "Create sales, accept payments",
    permissions: [
      "products.view", "sales.create", "sales.view", "payment.receive", "inventory.view",
    ],
  },
  {
    name: "Storekeeper",
    description: "Receive goods, count stock, prepare transfers",
    permissions: [
      "products.view", "inventory.view", "stock.count",
      "transfer.dispatch", "transfer.receive", "transfer.create",
      "purchase.view", "purchase.create",
    ],
  },
  {
    name: "Distributor Manager",
    description: "Manage wholesale operations",
    permissions: [
      "products.view", "price.view", "price.edit",
      "sales.view", "sales.create", "credit.sale", "payment.receive",
      "inventory.view",
      "reports.view", "reports.profit.view", "reports.export",
    ],
  },
  {
    name: "Accountant",
    description: "View financial reports, expenses and audit history",
    permissions: [
      "reports.view", "reports.profit.view", "reports.export",
      "audit.view", "price.view",
      "expenses.view", "expenses.approve",
      "shift.view", "shift.review",
    ],
  },
  {
    name: "Read-only",
    description: "View-only access",
    permissions: ["products.view", "sales.view", "inventory.view", "reports.view"],
  },
];

async function main() {
  console.log("Seeding permissions…");
  for (const p of PERMISSIONS) {
    await prisma.permission.upsert({
      where: { key: p.key },
      update: { description: p.description, category: p.category },
      create: p,
    });
  }

  console.log("Ensuring demo business…");
  let business = await prisma.business.findFirst();
  if (!business) {
    business = await prisma.business.create({
      data: { name: "ST ANTHONY BUILDERS EXIMPS COMPANY", currency: "NGN", timezone: "Africa/Lagos" },
    });
    console.log("  created business:", business.name);
  } else {
    console.log("  existing business:", business.name);
  }
  const businessId = business.id;

  console.log("Ensuring locations…");
  const locations = [
    { name: "Head Office", code: "HQ", type: "branch" },
    { name: "Shop A", code: "SHOP-A", type: "branch" },
    { name: "Shop B", code: "SHOP-B", type: "branch" },
    { name: "Central Warehouse", code: "WH-01", type: "warehouse" },
  ];
  for (const l of locations) {
    await prisma.location.upsert({
      where: { businessId_code: { businessId, code: l.code } },
      update: {},
      create: { ...l, businessId },
    });
  }

  console.log("Ensuring roles + permissions…");
  const allPerms = await prisma.permission.findMany();
  const permByKey = new Map(allPerms.map((p) => [p.key, p.id]));

  for (const r of DEFAULT_ROLES) {
    const role = await prisma.role.upsert({
      where: { businessId_name: { businessId, name: r.name } },
      update: { description: r.description, isSystem: true },
      create: { businessId, name: r.name, description: r.description, isSystem: true },
    });

    await prisma.rolePermission.deleteMany({ where: { roleId: role.id } });
    const links = r.permissions
      .map((key) => permByKey.get(key))
      .filter((id): id is string => Boolean(id))
      .map((permissionId) => ({ roleId: role.id, permissionId }));
    if (links.length) await prisma.rolePermission.createMany({ data: links, skipDuplicates: true });
  }

  console.log("Ensuring categories…");
  for (const name of ["Tiles", "Sanitary Wares", "Adhesives", "Accessories"]) {
    await prisma.productCategory.upsert({
      where: { businessId_name: { businessId, name } },
      update: {},
      create: { businessId, name },
    });
  }

  console.log("Ensuring expense categories…");
  for (const name of [
    "Rent",
    "Electricity",
    "Water",
    "Staff wages",
    "Fuel & transport",
    "Packaging",
    "Repairs & maintenance",
    "Office supplies",
    "Marketing",
    "Professional fees",
    "Bank charges",
    "Other",
  ]) {
    await prisma.expenseCategory.upsert({
      where: { businessId_name: { businessId, name } },
      update: {},
      create: { businessId, name, isSystem: true },
    });
  }

  console.log("Ensuring brands…");
  for (const name of ["Royal", "Euro", "Goodwill", "Suncera"]) {
    await prisma.brand.upsert({
      where: { businessId_name: { businessId, name } },
      update: {},
      create: { businessId, name },
    });
  }

  console.log("Ensuring owner user…");
  const ownerEmail = "owner@example.com";
  const existingOwner = await prisma.user.findUnique({ where: { email: ownerEmail } });
  if (!existingOwner) {
    const hash = await bcrypt.hash("owner123", 12);
    const owner = await prisma.user.create({
      data: { businessId, name: "Business Owner", email: ownerEmail, passwordHash: hash },
    });
    const ownerRole = await prisma.role.findUnique({
      where: { businessId_name: { businessId, name: "Owner" } },
    });
    if (ownerRole) {
      await prisma.userRole.create({
        data: { userId: owner.id, roleId: ownerRole.id, locationId: null },
      });
    }
    const allLocs = await prisma.location.findMany({ where: { businessId } });
    await prisma.userLocationAccess.createMany({
      data: allLocs.map((l) => ({ userId: owner.id, locationId: l.id })),
      skipDuplicates: true,
    });
    console.log("  created owner:", ownerEmail, "/ owner123");
  } else {
    console.log("  owner already exists:", ownerEmail);
  }

  console.log("\nSeed complete.");
  console.log("──────────────────────────────────────────");
  console.log("Login: owner@example.com / owner123");
  console.log("──────────────────────────────────────────");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
