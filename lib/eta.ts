// Ước tính thời gian giao hàng có trừ hao (buffer).
// Chặng làm hàng ở đầu đi và thông quan ở đầu đến tính theo NGÀY LÀM VIỆC
// (bỏ Chủ nhật, Thứ 7 nếu chọn, và ngày lễ của nước đó); chặng chạy tàu / bay tính theo ngày lịch.

export type Mode = "SEA" | "AIR";
export type Region = "VN" | "CN" | "WEST" | "OTHER";
export type Risk = "low" | "mid" | "high";

export type EtaInput = {
  mode: Mode;
  start: string;          // YYYY-MM-DD: ngày hàng sẵn sàng, hoặc ETD nếu etdKnown
  etdKnown: boolean;      // đã có ETD (đã book chỗ): bỏ chặng đầu đi và thời gian chờ chuyến
  originDays: number;     // ngày làm việc: đóng hàng, kéo cont / ra kho, thông quan xuất
  freqDays: number;       // tần suất chuyến (7 = mỗi tuần một chuyến)
  transitDays: number;    // transit time hãng công bố (ngày lịch)
  transship: number;      // số lần chuyển tải
  destDays: number;       // ngày làm việc: thông quan nhập, lấy hàng, giao về kho
  congestionPct: number;  // % cộng thêm vào thời gian chạy khi kẹt cảng / thời tiết
  risk: Risk;             // rủi ro kiểm hóa, kiểm dịch, luồng đỏ
  rollover: boolean;      // mùa cao điểm, dễ rớt chuyến (roll-over)
  extraDays: number;      // trừ hao thêm (ngày), ví dụ lấy từ lịch sử trễ của tuyến
  workSat: boolean;       // cảng / hải quan làm việc Thứ 7
  originRegion: Region;
  destRegion: Region;
  customHolidays: string; // các ngày nghỉ thêm, cách nhau dấu phẩy / xuống dòng (YYYY-MM-DD hoặc DD/MM/YYYY)
};

export type Scenario = { key: "fast" | "likely" | "safe"; depart: Date; arrive: Date; deliver: Date; days: number };
export type EtaResult = {
  ok: boolean;
  scenarios: Scenario[];
  bufferDays: number;      // an toàn − khả năng cao
  bufferPct: number;
  holidaysHit: { date: string; name: string; side: "origin" | "dest" }[];
  preHolidayRush: string | null; // tên kỳ nghỉ dài sắp tới trong 21 ngày sau ngày khởi hành
};

const DAY = 86_400_000;
export const toDate = (s: string): Date | null => {
  const t = s.trim();
  let m = t.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (m) return utc(+m[1], +m[2], +m[3]);
  m = t.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/);
  if (m) return utc(+m[3], +m[2], +m[1]);
  return null;
};
const utc = (y: number, mo: number, d: number) => {
  const x = new Date(Date.UTC(y, mo - 1, d));
  return x.getUTCFullYear() === y && x.getUTCMonth() === mo - 1 && x.getUTCDate() === d ? x : null;
};
export const iso = (d: Date) => d.toISOString().slice(0, 10);
const add = (d: Date, n: number) => new Date(d.getTime() + n * DAY);
export const daysBetween = (a: Date, b: Date) => Math.round((b.getTime() - a.getTime()) / DAY);

// Tết Nguyên đán (mùng 1) theo năm dương lịch.
const LUNAR_NEW_YEAR: Record<number, string> = { 2025: "2025-01-29", 2026: "2026-02-17", 2027: "2027-02-06", 2028: "2028-01-26", 2029: "2029-02-13", 2030: "2030-02-03" };

type Hol = { from: string; to: string; vi: string; en: string };
function range(y: number, from: string, to: string, vi: string, en: string): Hol { return { from: `${y}-${from}`, to: `${y}-${to}`, vi, en }; }

// Lịch nghỉ tham khảo (khoảng thời gian cảng / hải quan / nhà máy thường nghỉ). Lịch chính thức có thể lệch 1–2 ngày.
export function holidaysOf(region: Region, year: number): Hol[] {
  const out: Hol[] = [];
  const lny = LUNAR_NEW_YEAR[year] ? toDate(LUNAR_NEW_YEAR[year])! : null;
  if (region === "VN") {
    out.push(range(year, "01-01", "01-01", "Tết Dương lịch", "New Year's Day"));
    out.push(range(year, "04-30", "05-01", "30/4 – 1/5", "Reunification Day & Labour Day"));
    out.push(range(year, "09-01", "09-02", "Quốc khánh 2/9", "National Day"));
    if (lny) out.push({ from: iso(add(lny, -3)), to: iso(add(lny, 5)), vi: "Tết Nguyên đán", en: "Lunar New Year (Tết)" });
  } else if (region === "CN") {
    out.push(range(year, "01-01", "01-01", "Tết Dương lịch (TQ)", "New Year's Day (CN)"));
    out.push(range(year, "05-01", "05-05", "Lễ Lao động (TQ)", "Labour Day holiday (CN)"));
    out.push(range(year, "10-01", "10-07", "Tuần lễ Vàng (TQ)", "Golden Week (CN)"));
    if (lny) out.push({ from: iso(add(lny, -1)), to: iso(add(lny, 7)), vi: "Tết Xuân Tiết (TQ)", en: "Spring Festival (CN)" });
  } else if (region === "WEST") {
    out.push(range(year, "01-01", "01-01", "Năm mới", "New Year's Day"));
    out.push(range(year, "12-24", "12-26", "Giáng sinh", "Christmas"));
    out.push(range(year, "12-31", "12-31", "Giao thừa", "New Year's Eve"));
  }
  return out;
}

function holidaySet(region: Region, years: number[], custom: string[]) {
  const map = new Map<string, Hol>();
  for (const y of years) for (const h of holidaysOf(region, y)) {
    for (let d = toDate(h.from)!; d <= toDate(h.to)!; d = add(d, 1)) map.set(iso(d), h);
  }
  for (const c of custom) map.set(c, { from: c, to: c, vi: "Ngày nghỉ thêm", en: "Extra day off" });
  return map;
}

export function parseCustom(s: string) {
  return s.split(/[\s,;]+/).map((x) => toDate(x)).filter((d): d is Date => !!d).map(iso);
}

// Cộng n ngày làm việc. Ngày bắt đầu không tính; trả về ngày kết thúc và các ngày lễ đã bỏ qua.
function addWork(start: Date, n: number, hol: Map<string, Hol>, workSat: boolean, hits: Set<string>) {
  let d = start;
  let left = Math.max(0, Math.ceil(n));
  let guard = 0;
  while (left > 0 && guard++ < 400) {
    d = add(d, 1);
    const wd = d.getUTCDay();
    const key = iso(d);
    if (wd === 0 || (wd === 6 && !workSat)) continue;
    if (hol.has(key)) { hits.add(key); continue; }
    left--;
  }
  return d;
}

export function estimate(i: EtaInput): EtaResult {
  const start = toDate(i.start);
  const empty: EtaResult = { ok: false, scenarios: [], bufferDays: 0, bufferPct: 0, holidaysHit: [], preHolidayRush: null };
  if (!start) return empty;
  const nn = (x: number, max: number) => (Number.isFinite(x) ? Math.min(Math.max(x, 0), max) : 0);
  const v = {
    originDays: nn(i.originDays, 60), freq: nn(i.freqDays, 60), transit: nn(i.transitDays, 120), ts: Math.round(nn(i.transship, 5)),
    destDays: nn(i.destDays, 60), cong: nn(i.congestionPct, 200), extra: nn(i.extraDays, 90),
  };
  const sea = i.mode === "SEA";
  const y = start.getUTCFullYear();
  const years = [y - 1, y, y + 1];
  const custom = parseCustom(i.customHolidays);
  const holO = holidaySet(i.originRegion, years, custom);
  const holD = holidaySet(i.destRegion, years, custom);
  const hitsO = new Set<string>(), hitsD = new Set<string>();

  // Số ngày cho từng kịch bản.
  const perTs = { fast: sea ? 2 : 0.5, likely: sea ? 3 : 1, safe: sea ? 6 : 2 };
  const insp = { low: [0, 0, 1], mid: [0, 1, 2], high: [0, 2, 4] }[i.risk] ?? [0, 1, 2];
  const plan = [
    { key: "fast" as const, wait: 0, run: v.transit + v.ts * perTs.fast, insp: insp[0], extra: 0 },
    { key: "likely" as const, wait: Math.ceil(v.freq / 2), run: v.transit + v.ts * perTs.likely + (v.transit * v.cong) / 200, insp: insp[1], extra: 0 },
    { key: "safe" as const, wait: v.freq + (i.rollover ? v.freq : 0), run: v.transit * (1 + v.cong / 100) + v.ts * perTs.safe, insp: insp[2], extra: v.extra },
  ];

  const scenarios: Scenario[] = plan.map((p) => {
    let depart: Date;
    if (i.etdKnown) {
      // Đã có ETD: kịch bản xấu nhất vẫn tính khả năng rớt chuyến.
      depart = p.key === "safe" && i.rollover ? add(start, v.freq) : start;
    } else {
      const ready = addWork(start, v.originDays, holO, i.workSat, hitsO);
      depart = add(ready, p.wait);
    }
    const arrive = add(depart, Math.ceil(p.run));
    const deliver = add(addWork(arrive, v.destDays + p.insp, holD, i.workSat, hitsD), Math.ceil(p.extra));
    return { key: p.key, depart, arrive, deliver, days: daysBetween(start, deliver) };
  });

  const likely = scenarios[1], safe = scenarios[2];
  const bufferDays = Math.max(0, safe.days - likely.days);
  const nameOf = (m: Map<string, Hol>, k: string) => m.get(k)!;
  const holidaysHit = [
    ...[...hitsO].sort().map((d) => ({ date: d, name: nameOf(holO, d).vi + "|" + nameOf(holO, d).en, side: "origin" as const })),
    ...[...hitsD].sort().map((d) => ({ date: d, name: nameOf(holD, d).vi + "|" + nameOf(holD, d).en, side: "dest" as const })),
  ];

  // Trước kỳ nghỉ dài (Tết, Tuần lễ Vàng, Giáng sinh) thường thiếu chỗ, dễ rớt chuyến.
  let preHolidayRush: string | null = null;
  const dep = likely.depart;
  for (const region of [i.originRegion, i.destRegion]) {
    for (const h of [...holidaysOf(region, dep.getUTCFullYear()), ...holidaysOf(region, dep.getUTCFullYear() + 1)]) {
      const from = toDate(h.from)!, len = daysBetween(from, toDate(h.to)!) + 1;
      const gap = daysBetween(dep, from);
      if (len >= 3 && gap >= 0 && gap <= 21) { preHolidayRush = h.vi + "|" + h.en; break; }
    }
    if (preHolidayRush) break;
  }

  return { ok: true, scenarios, bufferDays, bufferPct: likely.days > 0 ? Math.round((bufferDays / likely.days) * 100) : 0, holidaysHit, preHolidayRush };
}

// Ngày muộn nhất hàng phải sẵn sàng (hoặc ETD) để kịch bản an toàn vẫn kịp ngày khách cần.
export function latestStart(i: EtaInput, required: Date): Date | null {
  for (let back = 0; back <= 365; back++) {
    const s = add(required, -back);
    const r = estimate({ ...i, start: iso(s) });
    if (r.ok && r.scenarios[2].deliver <= required) return s;
  }
  return null;
}

export const DEFAULTS: Record<Mode, Pick<EtaInput, "originDays" | "freqDays" | "transitDays" | "destDays" | "congestionPct">> = {
  SEA: { originDays: 3, freqDays: 7, transitDays: 14, destDays: 3, congestionPct: 20 },
  AIR: { originDays: 2, freqDays: 1, transitDays: 2, destDays: 2, congestionPct: 10 },
};

// ---- Lịch sử thực tế của người dùng ----
export type HistRow = { origin: string; destination: string; mode: string; etd: Date; eta: Date | null; actual: Date };
export type RouteStat = { key: string; origin: string; destination: string; mode: string; n: number; transitMedian: number; delayAvg: number; delayP80: number; onTimePct: number };

const quant = (xs: number[], q: number) => {
  if (!xs.length) return 0;
  const s = [...xs].sort((a, b) => a - b);
  const pos = (s.length - 1) * q, lo = Math.floor(pos), hi = Math.ceil(pos);
  return s[lo] + (s[hi] - s[lo]) * (pos - lo);
};
export const routeKey = (o: string, d: string, m: string) => `${o.trim().toLowerCase()}|${d.trim().toLowerCase()}|${m}`;

export function routeStats(rows: HistRow[]): RouteStat[] {
  const groups = new Map<string, HistRow[]>();
  for (const r of rows) {
    if (!r.origin.trim() || !r.destination.trim()) continue;
    const k = routeKey(r.origin, r.destination, r.mode);
    groups.set(k, [...(groups.get(k) ?? []), r]);
  }
  return [...groups.entries()].map(([key, g]) => {
    const transit = g.map((r) => daysBetween(r.etd, r.actual)).filter((x) => x >= 0 && x < 200);
    const delays = g.filter((r) => r.eta).map((r) => daysBetween(r.eta!, r.actual));
    return {
      key, origin: g[0].origin, destination: g[0].destination, mode: g[0].mode, n: g.length,
      transitMedian: Math.round(quant(transit, 0.5)),
      delayAvg: delays.length ? Math.round((delays.reduce((a, b) => a + b, 0) / delays.length) * 10) / 10 : 0,
      delayP80: Math.max(0, Math.ceil(quant(delays, 0.8))),
      onTimePct: delays.length ? Math.round((delays.filter((x) => x <= 0).length / delays.length) * 100) : 100,
    };
  }).sort((a, b) => b.n - a.n);
}
