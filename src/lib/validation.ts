import { z } from "zod";

// ── Auth ─────────────────────────────────────────
export const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(6),
});

// ── Users ────────────────────────────────────────
export const createUserSchema = z.object({
  name: z.string().min(2, "Name must be at least 2 characters"),
  email: z.string().email(),
  password: z.string().min(6, "Password must be at least 6 characters"),
  roleIds: z.array(z.string().uuid()).default([]),
  locationIds: z.array(z.string().uuid()).default([]),
});

export const updateUserSchema = z.object({
  name: z.string().min(2).optional(),
  status: z.enum(["active", "disabled"]).optional(),
  roleIds: z.array(z.string().uuid()).optional(),
  locationIds: z.array(z.string().uuid()).optional(),
});

export const changePasswordSchema = z.object({
  password: z.string().min(6, "Password must be at least 6 characters"),
});

// ── Categories & Brands ──────────────────────────
export const categorySchema = z.object({
  name: z.string().min(1, "Name is required"),
});

export const brandSchema = z.object({
  name: z.string().min(1, "Name is required"),
});

// ── Products ─────────────────────────────────────
export const variantSchema = z.object({
  id: z.string().uuid().optional(), // present when editing existing variant
  sku: z.string().min(1, "SKU is required"),
  colour: z.string().optional().nullable(),
  design: z.string().optional().nullable(),
  size: z.string().optional().nullable(),
  baseUnit: z.string().min(1).default("piece"),
  piecesPerCarton: z.coerce.number().int().positive().optional().nullable(),
  purchaseCost: z.coerce.number().nonnegative().optional().nullable(),
  retailPrice: z.coerce.number().nonnegative().optional().nullable(),
  wholesalePrice: z.coerce.number().nonnegative().optional().nullable(),
  minPrice: z.coerce.number().nonnegative().optional().nullable(),
  reorderLevel: z.coerce.number().int().nonnegative().default(0),
  imageUrl: z.string().url().optional().nullable(),
});

export const productSchema = z.object({
  name: z.string().min(2, "Name must be at least 2 characters"),
  categoryId: z.string().uuid().nullable().optional(),
  brandId: z.string().uuid().nullable().optional(),
  status: z.enum(["active", "discontinued"]).default("active"),
  variants: z.array(variantSchema).min(1, "At least one variant is required"),
});

export const productUpdateSchema = z.object({
  name: z.string().min(2).optional(),
  categoryId: z.string().uuid().nullable().optional(),
  brandId: z.string().uuid().nullable().optional(),
  status: z.enum(["active", "discontinued"]).optional(),
});

// ─────────────────────────────────────────────────
// Distributor / Wholesale Orders
// ─────────────────────────────────────────────────

export const createOrderSchema = z.object({
  customerId: z.string().uuid(),
  expectedDeliveryDate: z.string().optional().nullable(),
  destinationState: z.string().optional().nullable(),
  destinationAddress: z.string().optional().nullable(),
  deliveryBillingMode: z.enum(["separate", "included"]).default("separate"),
  notes: z.string().optional().nullable(),
});

export const updateOrderSchema = z.object({
  expectedDeliveryDate: z.string().optional().nullable(),
  destinationState: z.string().optional().nullable(),
  destinationAddress: z.string().optional().nullable(),
  deliveryBillingMode: z.enum(["separate", "included"]).optional(),
  notes: z.string().optional().nullable(),
});

export const addOrderLineSchema = z.object({
  productVariantId: z.string().uuid(),
  quantity: z.coerce.number().positive("Quantity must be greater than zero"),
  sellingUnitPrice: z.coerce.number().nonnegative("Price must be non-negative"),
  notes: z.string().optional().nullable(),
});

export const updateOrderLineSchema = z.object({
  quantity: z.coerce.number().positive().optional(),
  sellingUnitPrice: z.coerce.number().nonnegative().optional(),
  notes: z.string().optional().nullable(),
});

export const cancelOrderSchema = z.object({
  reason: z.string().min(3, "Reason is required (min 3 characters)"),
});
