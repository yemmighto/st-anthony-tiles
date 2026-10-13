import type { MetadataRoute } from "next";

/**
 * Tells search engines NOT to index any part of the app.
 * The ERP should never appear in Google/Bing results.
 */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        disallow: "/",
      },
    ],
  };
}
