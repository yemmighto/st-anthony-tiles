import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";

export const prisma = new PrismaClient();

export const BASE_URL = process.env.TEST_BASE_URL ?? "http://localhost:3000";

// ─────────────────────────────────────────────────
// HTTP helper with cookie jar
// ─────────────────────────────────────────────────
type CookieJar = { [name: string]: string };

export class HttpClient {
  private jar: CookieJar = {};

  private cookieHeader(): string {
    return Object.entries(this.jar)
      .map(([k, v]) => `${k}=${v}`)
      .join("; ");
  }

  private storeCookies(res: Response) {
    const setCookies = res.headers.getSetCookie?.() ?? [];
    for (const cookie of setCookies) {
      const [pair] = cookie.split(";");
      const [name, value] = pair.split("=");
      if (name && value !== undefined) {
        this.jar[name.trim()] = value.trim();
      }
    }
  }

  async request(
    method: string,
    path: string,
    body?: unknown
  ): Promise<{ status: number; json: unknown; headers: Headers }> {
    const res = await fetch(`${BASE_URL}${path}`, {
      method,
      headers: {
        "Content-Type": "application/json",
        ...(Object.keys(this.jar).length > 0
          ? { Cookie: this.cookieHeader() }
          : {}),
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
      redirect: "manual",
    });
    this.storeCookies(res);
    let json: unknown = null;
    try {
      json = await res.json();
    } catch {
      // ignore — some responses have no body
    }
    return { status: res.status, json, headers: res.headers };
  }

  get(path: string) {
    return this.request("GET", path);
  }
  post(path: string, body?: unknown) {
    return this.request("POST", path, body);
  }
  patch(path: string, body?: unknown) {
    return this.request("PATCH", path, body);
  }
  put(path: string, body?: unknown) {
    return this.request("PUT", path, body);
  }
  delete(path: string) {
    return this.request("DELETE", path);
  }

  async loginAs(email: string, password: string) {
    const res = await this.post("/api/auth/login", { email, password });
    if (res.status !== 200) {
      throw new Error(
        `Login failed for ${email}: ${res.status} ${JSON.stringify(res.json)}`
      );
    }
    return res;
  }
}

// ─────────────────────────────────────────────────
// Test result tracking
// ─────────────────────────────────────────────────
export type TestResult = {
  id: number;
  name: string;
  passed: boolean;
  details: string;
  durationMs: number;
};

export class TestRunner {
  private results: TestResult[] = [];
  private currentId = 0;

  async run(
    name: string,
    fn: () => Promise<{ ok: boolean; details: string }>
  ) {
    this.currentId += 1;
    const id = this.currentId;
    const startedAt = Date.now();
    let passed = false;
    let details = "";
    try {
      const result = await fn();
      passed = result.ok;
      details = result.details;
    } catch (e) {
      passed = false;
      details = `THREW: ${e instanceof Error ? e.message : String(e)}`;
    }
    const durationMs = Date.now() - startedAt;
    this.results.push({ id, name, passed, details, durationMs });
    const mark = passed ? "✅" : "❌";
    console.log(`${mark} [${id}] ${name} (${durationMs}ms)`);
    console.log(`    ${details}`);
  }

  summary() {
    const total = this.results.length;
    const passed = this.results.filter((r) => r.passed).length;
    const failed = total - passed;
    return { total, passed, failed, results: this.results };
  }
}

// ─────────────────────────────────────────────────
// Fixture helpers
// ─────────────────────────────────────────────────
export async function getBusiness() {
  const biz = await prisma.business.findFirstOrThrow();
  return biz;
}

export async function getOrCreateTestUser(
  roleName: string,
  email: string,
  password = "test123456"
) {
  const biz = await getBusiness();
  const role = await prisma.role.findFirst({
    where: { businessId: biz.id, name: roleName },
  });
  if (!role) throw new Error(`Role not found: ${roleName}`);

  const hash = await bcrypt.hash(password, 10);
  const user = await prisma.user.upsert({
    where: { email },
    update: { passwordHash: hash, status: "active", businessId: biz.id },
    create: {
      businessId: biz.id,
      name: `Test ${roleName}`,
      email,
      passwordHash: hash,
      status: "active",
    },
  });

  // Ensure role is assigned
  const existing = await prisma.userRole.findFirst({
    where: { userId: user.id, roleId: role.id },
  });
  if (!existing) {
    await prisma.userRole.create({
      data: { userId: user.id, roleId: role.id, locationId: null },
    });
  }

  // Grant access to all branches
  const locations = await prisma.location.findMany({
    where: { businessId: biz.id },
  });
  for (const loc of locations) {
    await prisma.userLocationAccess.upsert({
      where: { userId_locationId: { userId: user.id, locationId: loc.id } },
      update: {},
      create: { userId: user.id, locationId: loc.id },
    });
  }

  return { user, role, password };
}

export async function pickAnyBranchWithStock() {
  const business = await getBusiness();
  const balance = await prisma.inventoryBalance.findFirst({
    where: {
      onHandQty: { gt: 5 },
      location: { businessId: business.id },
    },
    include: {
      location: true,
      productVariant: {
        include: { product: { select: { name: true } } },
      },
    },
    orderBy: { onHandQty: "desc" },
  });
  return balance;
}

export function uuid() {
  return crypto.randomUUID();
}

/** Sleep for ms. */
export function sleep(ms: number) {
  return new Promise((r) => setTimeout(r, ms));
}
