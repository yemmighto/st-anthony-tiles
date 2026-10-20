import { NextRequest } from "next/server";
import { put } from "@vercel/blob";
import { getAuthContext } from "@/lib/rbac";
import { ok, fail, handleError } from "@/lib/api";

export async function POST(req: NextRequest) {
  try {
    const ctx = await getAuthContext();
    if (!ctx) return fail("Unauthorized", 401);
    if (
      !ctx.permissions.has("products.manage") &&
      !ctx.permissions.has("products.view")
    ) {
      return fail("Forbidden", 403);
    }

    const formData = await req.formData();
    const file = formData.get("file");
    if (!file || !(file instanceof File)) {
      return fail("No file provided", 400);
    }
    if (!file.type.startsWith("image/")) {
      return fail("File must be an image", 400);
    }
    if (file.size > 5 * 1024 * 1024) {
      return fail("File too large (max 5MB)", 400);
    }

    const ext = file.type === "image/png" ? "png" : "jpg";
    const filename = `products/${ctx.session.businessId}/${Date.now()}-${Math.random()
      .toString(36)
      .slice(2, 10)}.${ext}`;

    const blob = await put(filename, file, {
      access: "public",
      addRandomSuffix: false,
      contentType: file.type,
    });

    return ok({ url: blob.url });
  } catch (e) {
    return handleError(e);
  }
}
