import { NextRequest } from "next/server";
import { Prisma } from "@prisma/client";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { getAuthContext, requirePermission } from "@/lib/rbac";
import { writeAudit } from "@/lib/audit";
import { ok, fail, handleError } from "@/lib/api";

// Shape of the free-form settings JSON we allow
const settingsSchema = z
  .object({
    address: z.string().optional(),
    phone: z.string().optional(),
    email: z.string().email().optional().or(z.literal("")),
    website: z.string().optional(),
    logoUrl: z.string().url().optional().or(z.literal("")),
    abbreviation: z.string().max(20).optional(),
    brandColor: z
      .string()
      .regex(/^#([0-9A-Fa-f]{3}|[0-9A-Fa-f]{6})$/, "Must be a hex colour like #0F3D5C")
      .optional()
      .or(z.literal("")),
    topbarColor: z
      .string()
      .regex(/^#([0-9A-Fa-f]{3}|[0-9A-Fa-f]{6})$/, "Must be a hex colour like #FFFFFF")
      .optional()
      .or(z.literal("")),
    receiptFooter: z.string().max(500).optional(),
    invoicePrefix: z.string().max(10).optional(),
    defaultTaxRate: z.coerce.number().min(0).max(100).optional(),
    lowStockBuffer: z.coerce.number().int().min(0).optional(),
  })
  .strict();

const patchSchema = z.object({
  name: z.string().min(2).optional(),
  currency: z.string().min(3).max(3).optional(),
  timezone: z.string().optional(),
  settings: settingsSchema.optional(),
});

export async function GET() {
  try {
    const ctx = await getAuthContext();
    if (!ctx) return fail("Unauthorized", 401);
    // Any logged-in user can read; only Owner can write
    const business = await prisma.business.findUnique({
      where: { id: ctx.session.businessId },
      select: {
        id: true,
        name: true,
        currency: true,
        timezone: true,
        settings: true,
        createdAt: true,
      },
    });
    if (!business) return fail("Business not found", 404);
    return ok(business);
  } catch (e) {
    return handleError(e);
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const ctx = await getAuthContext();
    requirePermission(ctx, "roles.manage"); // owner-level permission

    const input = patchSchema.parse(await req.json());

    const current = await prisma.business.findUnique({
      where: { id: ctx.session.businessId },
      select: { name: true, currency: true, timezone: true, settings: true },
    });
    if (!current) return fail("Business not found", 404);

    // Merge settings shallowly (only keys supplied are updated)
    const currentSettings =
      current.settings && typeof current.settings === "object"
        ? (current.settings as Record<string, unknown>)
        : {};
    const mergedSettings =
      input.settings !== undefined
        ? { ...currentSettings, ...input.settings }
        : currentSettings;

    const updated = await prisma.business.update({
      where: { id: ctx.session.businessId },
      data: {
        name: input.name ?? undefined,
        currency: input.currency ?? undefined,
        timezone: input.timezone ?? undefined,
        settings: mergedSettings as Prisma.InputJsonValue,
      },
      select: {
        id: true,
        name: true,
        currency: true,
        timezone: true,
        settings: true,
      },
    });

    await writeAudit({
      businessId: ctx.session.businessId,
      userId: ctx.session.userId,
      action: "business.update",
      entityType: "Business",
      entityId: ctx.session.businessId,
      beforeData: {
        name: current.name,
        currency: current.currency,
        timezone: current.timezone,
        settings: currentSettings,
      },
      afterData: {
        name: updated.name,
        currency: updated.currency,
        timezone: updated.timezone,
        settings: updated.settings,
      },
    });

    return ok(updated);
  } catch (e) {
    return handleError(e);
  }
}
