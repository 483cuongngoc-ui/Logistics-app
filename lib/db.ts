import { PrismaClient } from "@prisma/client";

// Neon bắt buộc kết nối mã hoá (SSL) và có thể "ngủ" khi không dùng, cần vài giây
// để thức dậy. Tự bổ sung sslmode và thời gian chờ nếu chuỗi kết nối còn thiếu.
function databaseUrl(): string | undefined {
  const raw = process.env.DATABASE_URL?.trim();
  if (!raw) return undefined;
  try {
    const u = new URL(raw);
    if (!u.hostname.endsWith(".neon.tech")) return raw; // máy cá nhân: giữ nguyên
    u.searchParams.delete("channel_binding");
    if (!u.searchParams.has("sslmode")) u.searchParams.set("sslmode", "require");
    if (!u.searchParams.has("connect_timeout")) u.searchParams.set("connect_timeout", "30");
    return u.toString();
  } catch {
    return raw;
  }
}

const g = globalThis as unknown as { prisma?: PrismaClient };
const url = databaseUrl();
export const prisma = g.prisma ?? new PrismaClient(url ? { datasourceUrl: url } : undefined);
if (process.env.NODE_ENV !== "production") g.prisma = prisma;
