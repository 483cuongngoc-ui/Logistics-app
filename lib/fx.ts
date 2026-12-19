import { prisma } from "./db";

/**
 * Tỷ giá tham khảo USD/VND lấy tự động, lưu đệm trong cơ sở dữ liệu.
 * Nguồn mặc định: ExchangeRate-API bản miễn phí (open.er-api.com, cập nhật khoảng 1 lần/ngày, không cần khóa API,
 * yêu cầu ghi nguồn). Đây KHÔNG phải tỷ giá tính thuế hải quan; tờ khai dùng tỷ giá theo quy định hiện hành.
 */
const PAIR = "USD-VND";
const FRESH_MS = 6 * 3600_000; // dùng lại tỷ giá đã lấy trong 6 giờ
const RETRY_MS = 10 * 60_000; // nguồn lỗi: chờ 10 phút mới thử lại
export const FX_SOURCE = { name: "ExchangeRate-API", url: "https://www.exchangerate-api.com" };

export interface Fx { rate: number; source: string; rateTime: string | null; fetchedAt: string; stale: boolean }

async function fetchUpstream(): Promise<{ rate: number; rateTime: Date | null }> {
  const url = process.env.FX_URL || "https://open.er-api.com/v6/latest/USD";
  const r = await fetch(url, { signal: AbortSignal.timeout(6000), cache: "no-store" });
  if (!r.ok) throw new Error("HTTP " + r.status);
  const j = (await r.json()) as { result?: string; rates?: Record<string, number>; time_last_update_unix?: number };
  const rate = j.rates?.VND;
  if (j.result && j.result !== "success") throw new Error("result " + j.result);
  if (typeof rate !== "number" || !(rate > 1000 && rate < 1_000_000)) throw new Error("bad rate");
  return { rate, rateTime: j.time_last_update_unix ? new Date(j.time_last_update_unix * 1000) : null };
}

const view = (x: { rate: number; source: string; rateTime: Date | null; fetchedAt: Date }, stale: boolean): Fx => ({
  rate: Math.round(x.rate), source: x.source, rateTime: x.rateTime?.toISOString() ?? null, fetchedAt: x.fetchedAt.toISOString(), stale,
});

/** Tỷ giá USD→VND; null nếu chưa từng lấy được. stale = true khi nguồn đang lỗi và phải dùng số cũ. */
export async function usdVnd(now = new Date()): Promise<Fx | null> {
  const row = await prisma.fxRate.findUnique({ where: { pair: PAIR } });
  if (row && now.getTime() - row.fetchedAt.getTime() < FRESH_MS) return view(row, false);
  if (row && now.getTime() - row.lastTryAt.getTime() < RETRY_MS) return row.rate ? view(row, true) : null;
  try {
    const { rate, rateTime } = await fetchUpstream();
    const data = { rate, rateTime, source: FX_SOURCE.name, fetchedAt: now, lastTryAt: now, lastError: "" };
    const saved = await prisma.fxRate.upsert({ where: { pair: PAIR }, create: { pair: PAIR, ...data }, update: data });
    return view(saved, false);
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    console.error("fx fetch failed", msg);
    if (row) {
      await prisma.fxRate.update({ where: { pair: PAIR }, data: { lastTryAt: now, lastError: msg.slice(0, 200) } });
      return row.rate ? view(row, true) : null;
    }
    // ghi lần thử để không gọi lại nguồn liên tục khi đang lỗi
    await prisma.fxRate.create({ data: { pair: PAIR, rate: 0, source: FX_SOURCE.name, fetchedAt: new Date(0), lastTryAt: now, lastError: msg.slice(0, 200) } }).catch(() => {});
    return null;
  }
}

/** Loại tiền cho công cụ quy đổi (đủ cho các thị trường xuất nhập khẩu chính của Việt Nam). */
export const FX_CURRENCIES = ["VND", "USD", "EUR", "CNY", "JPY", "KRW", "SGD", "THB", "GBP", "AUD", "HKD", "TWD", "MYR", "IDR", "INR", "CAD", "CHF", "PHP"] as const;

export interface FxTable { base: "USD"; rates: Record<string, number>; source: string; rateTime: string | null; fetchedAt: string; stale: boolean }

async function fetchAll(): Promise<{ rates: Record<string, number>; rateTime: Date | null }> {
  const url = process.env.FX_URL || "https://open.er-api.com/v6/latest/USD";
  const r = await fetch(url, { signal: AbortSignal.timeout(6000), cache: "no-store" });
  if (!r.ok) throw new Error("HTTP " + r.status);
  const j = (await r.json()) as { result?: string; rates?: Record<string, number>; time_last_update_unix?: number };
  if (j.result && j.result !== "success") throw new Error("result " + j.result);
  const rates: Record<string, number> = {};
  for (const c of FX_CURRENCIES) { const v = j.rates?.[c]; if (typeof v === "number" && v > 0 && v < 1e7) rates[c] = v; }
  rates.USD = 1;
  if (!(rates.VND > 1000 && rates.VND < 1_000_000)) throw new Error("bad rate");
  return { rates, rateTime: j.time_last_update_unix ? new Date(j.time_last_update_unix * 1000) : null };
}

/** Bảng tỷ giá tham khảo theo USD (1 USD = x đơn vị), lưu đệm mỗi loại tiền một dòng "USD-XXX". */
export async function usdTable(now = new Date()): Promise<FxTable | null> {
  const pairs = FX_CURRENCIES.filter((c) => c !== "USD").map((c) => `USD-${c}`);
  const rows = await prisma.fxRate.findMany({ where: { pair: { in: pairs } } });
  const pack = (list: typeof rows, stale: boolean): FxTable | null => {
    const good = list.filter((x) => x.rate > 0);
    if (!good.some((x) => x.pair === PAIR)) return null;
    const rates: Record<string, number> = { USD: 1 };
    for (const x of good) rates[x.pair.slice(4)] = x.rate;
    const vnd = good.find((x) => x.pair === PAIR)!;
    return { base: "USD", rates, source: vnd.source, rateTime: vnd.rateTime?.toISOString() ?? null, fetchedAt: vnd.fetchedAt.toISOString(), stale };
  };
  const vnd = rows.find((x) => x.pair === PAIR);
  if (vnd && vnd.rate > 0 && now.getTime() - vnd.fetchedAt.getTime() < FRESH_MS) return pack(rows, false);
  if (vnd && now.getTime() - vnd.lastTryAt.getTime() < RETRY_MS && vnd.rate > 0) return pack(rows, true);
  try {
    const { rates, rateTime } = await fetchAll();
    await prisma.$transaction(Object.entries(rates).filter(([c]) => c !== "USD").map(([c, rate]) => {
      const data = { rate, rateTime, source: FX_SOURCE.name, fetchedAt: now, lastTryAt: now, lastError: "" };
      return prisma.fxRate.upsert({ where: { pair: `USD-${c}` }, create: { pair: `USD-${c}`, ...data }, update: data });
    }));
    return pack(await prisma.fxRate.findMany({ where: { pair: { in: pairs } } }), false);
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    console.error("fx table fetch failed", msg);
    if (vnd) await prisma.fxRate.update({ where: { pair: PAIR }, data: { lastTryAt: now, lastError: msg.slice(0, 200) } }).catch(() => {});
    return pack(rows, true);
  }
}
