import { PrismaClient } from "@prisma/client";
import { PrismaNeon } from "@prisma/adapter-neon";
import { neonConfig } from "@neondatabase/serverless";
import ws from "ws";

// Với Neon, kết nối qua WebSocket trên cổng 443 (driver chính thức của Neon,
// khuyên dùng cho Vercel) thay vì cổng Postgres 5432. Máy cá nhân dùng
// Postgres thường thì giữ cách kết nối mặc định của Prisma.
function createClient(): PrismaClient {
  const raw = process.env.DATABASE_URL?.trim();
  let isNeon = false;
  let url = raw;
  if (raw) {
    try {
      const u = new URL(raw);
      isNeon = u.hostname.endsWith(".neon.tech");
      if (isNeon) {
        u.searchParams.delete("channel_binding");
        if (!u.searchParams.has("sslmode")) u.searchParams.set("sslmode", "require");
        url = u.toString();
      }
    } catch {
      // chuỗi không đọc được: để Prisma tự báo lỗi
    }
  }
  if (isNeon && url) {
    neonConfig.webSocketConstructor = ws;
    return new PrismaClient({ adapter: new PrismaNeon({ connectionString: url }) });
  }
  return new PrismaClient();
}

const g = globalThis as unknown as { prisma?: PrismaClient };
export const prisma = g.prisma ?? createClient();
if (process.env.NODE_ENV !== "production") g.prisma = prisma;
