import { prisma } from "@/lib/db";
import LoginForm from "./login-form";

// Fresh tiles every visit + fresh shuffle client-side. Small query so
// dynamic is cheap.
export const dynamic = "force-dynamic";

type ShowcaseTile = {
  id: string;
  label: string;
  sublabel: string | null;
  imageUrl: string;
};

async function getShowcaseData(): Promise<{
  businessName: string;
  tiles: ShowcaseTile[];
}> {
  const envBizId = process.env.LOGIN_SHOWCASE_BUSINESS_ID;

  let business: { id: string; name: string } | null = null;

  if (envBizId) {
    business = await prisma.business.findUnique({
      where: { id: envBizId },
      select: { id: true, name: true },
    });
  }

  if (!business) {
    business = await prisma.business.findFirst({
      where: { showroomToken: { not: null } },
      select: { id: true, name: true },
    });
  }

  if (!business) {
    business = await prisma.business.findFirst({
      select: { id: true, name: true },
      orderBy: { createdAt: "asc" },
    });
  }

  if (!business) {
    return { businessName: "ST ANTHONY BUILDERS", tiles: [] };
  }

  const variants = await prisma.productVariant.findMany({
    where: {
      status: "active",
      imageUrl: { not: null },
      product: {
        businessId: business.id,
        status: "active",
      },
    },
    select: {
      id: true,
      imageUrl: true,
      colour: true,
      size: true,
      product: { select: { name: true } },
    },
    take: 24,
  });

  const tiles: ShowcaseTile[] = variants
    .filter(
      (v): v is typeof v & { imageUrl: string } =>
        v.imageUrl !== null && v.imageUrl.trim() !== ""
    )
    .map((v) => ({
      id: v.id,
      label: v.product.name,
      sublabel: [v.colour, v.size].filter(Boolean).join(" · ") || null,
      imageUrl: v.imageUrl,
    }));

  return { businessName: business.name, tiles };
}

export default async function LoginPage() {
  const { businessName, tiles } = await getShowcaseData();
  return <LoginForm businessName={businessName} showcaseTiles={tiles} />;
}
