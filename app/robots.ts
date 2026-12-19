import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/site";

// Cho phép Google đọc trang chủ, trang tra cứu /track, điều khoản và quyền riêng tư.
// Link theo dõi riêng của từng lô (/track/<mã>) vẫn gắn noindex nên không lên Google.
export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: ["/", "/track", "/privacy", "/terms"],
      disallow: ["/api/", "/dashboard", "/shipments", "/calculator", "/settings", "/reports", "/hs", "/verify-2fa", "/contacts", "/quotes", "/calendar", "/search"],
    },
    sitemap: `${SITE_URL}/sitemap.xml`,
    host: SITE_URL,
  };
}
