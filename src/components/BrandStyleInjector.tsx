import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { buildBrandCss } from "@/lib/brand-colors";

/**
 * Injects per-business CSS variable overrides as a <style> tag.
 * Include this in any layout that renders branded UI (app shell, print pages).
 */
export async function BrandStyleInjector() {
  const session = await getSession();
  if (!session) return null;

  const business = await prisma.business.findUnique({
    where: { id: session.businessId },
    select: { settings: true },
  });

  const settings =
    business?.settings && typeof business.settings === "object"
      ? (business.settings as Record<string, unknown>)
      : {};

  const brandColor =
    typeof settings.brandColor === "string" ? settings.brandColor : null;
  const topbarColor =
    typeof settings.topbarColor === "string" ? settings.topbarColor : null;

  const css = buildBrandCss({ brandColor, topbarColor });
  if (!css) return null;

  return <style dangerouslySetInnerHTML={{ __html: css }} />;
}
