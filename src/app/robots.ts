import type { MetadataRoute } from "next";
import { absolute, ORIGIN } from "@/components/sites/cube-objects/metadata";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: "*", allow: "/", disallow: "/api/" },
    sitemap: ORIGIN ? absolute("/sitemap.xml") : undefined,
  };
}
