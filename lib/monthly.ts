import { prisma } from "./db";
import { calcImport, logisticsCost } from "./calc";
import { daysBetween } from "./format";
import { getSteps, progress, DIRECTION_LABEL, MODE_LABEL } from "./process";
import { groupCost, routeOf, type GroupRow } from "./reports";
import { freeTimeOf } from "./demdet";
import { getSettings } from "./settings";
import { paymentStatus } from "./payments";

const vi = (n: number, d: number) => n.toLocaleString("vi-VN", { minimumFractionDigits: d, maximumFractionDigits: d });

/** "2026-12" → khoảng [đầu tháng, đầu tháng sau) theo UTC; null nếu sai định dạng. */
export function monthRange(m: string | undefined) {
  const t = new Date();
  const ok = m && /^\d{4}-(0[1-9]|1[0-2])$/.test(m);
  const y = ok ? +m!.slice(0, 4) : t.getUTCFullYear();
  const mo = ok ? +m!.slice(5, 7) - 1 : t.getUTCMonth();
  const from = new Date(Date.UTC(y, mo, 1));
  const to = new Date(Date.UTC(y, mo + 1, 1));
  const prevFrom = new Date(Date.UTC(y, mo - 1, 1));
  const key = `${y}-${String(mo + 1).padStart(2, "0")}`;
  return { key, from, to, prevFrom, label: `Tháng ${mo + 1}/${y}` };
}

const pct = (a: number, b: number) => (b ? ((a - b) / b) * 100 : null);

export interface MonthlyRow {
  id: string; code: string; direction: string; mode: string; incoterm: string; route: string; partner: string; cargo: string;
  etd: Date | null; eta: Date | null; actualArrival: Date | null; lateDays: number | null;
  invoiceValue: number; logCost: number; ratio: number; duty: number; vat: number;
  progress: number; status: string; docs: string; overFree: number | null;
}

export async function monthlyReport(email: string, m?: string) {
  const r = monthRange(m);
  const opt = await getSettings(email);
  const [list, prev, payments] = await Promise.all([
    prisma.shipment.findMany({
      where: { userEmail: email, etd: { gte: r.from, lt: r.to } },
      include: { documents: { select: { received: true } } },
      orderBy: { etd: "asc" },
    }),
    prisma.shipment.findMany({ where: { userEmail: email, etd: { gte: r.prevFrom, lt: r.from } }, select: { freight: true, insurance: true, otherCosts: true, invoiceValue: true } }),
    prisma.payment.findMany({
      where: { userEmail: email, OR: [{ dueDate: { gte: r.from, lt: r.to } }, { paidAt: { gte: r.from, lt: r.to } }] },
      include: { shipment: { select: { code: true } } },
      orderBy: { dueDate: "asc" },
    }),
  ]);

  const rows: MonthlyRow[] = list.map((s) => {
    const pr = progress(s.completedSteps, getSteps(s.direction, s.mode).length);
    const tax = s.direction === "IMPORT" ? calcImport(s) : null;
    const cost = logisticsCost(s);
    const ft = freeTimeOf(s, opt, r.to < new Date() ? new Date(r.to.getTime() - 86400000) : new Date());
    return {
      id: s.id, code: s.code, direction: DIRECTION_LABEL[s.direction], mode: MODE_LABEL[s.mode], incoterm: s.incoterm,
      route: routeOf(s), partner: s.partner, cargo: s.cargo, etd: s.etd, eta: s.eta, actualArrival: s.actualArrival,
      lateDays: s.eta && s.actualArrival ? daysBetween(s.eta, s.actualArrival) : null,
      invoiceValue: s.invoiceValue, logCost: cost, ratio: s.invoiceValue ? (cost / s.invoiceValue) * 100 : 0,
      duty: tax?.duty ?? 0, vat: tax?.vat ?? 0, progress: pr.pct, status: pr.label,
      docs: `${s.documents.filter((d) => d.received).length}/${s.documents.length}`,
      overFree: ft && ft.left != null && ft.left < 0 ? -ft.left : null,
    };
  });

  const sum = (f: (x: MonthlyRow) => number) => rows.reduce((a, x) => a + f(x), 0);
  const value = sum((x) => x.invoiceValue);
  const cost = sum((x) => x.logCost);
  const prevCost = prev.reduce((a, s) => a + logisticsCost(s), 0);
  const arrived = rows.filter((x) => x.lateDays != null);
  const onTime = arrived.filter((x) => x.lateDays! <= 0).length;
  const docsAll = list.reduce((a, s) => a + s.documents.length, 0);
  const docsGot = list.reduce((a, s) => a + s.documents.filter((d) => d.received).length, 0);

  const kpi = {
    count: rows.length,
    prevCount: prev.length,
    countChange: pct(rows.length, prev.length),
    imports: list.filter((s) => s.direction === "IMPORT").length,
    exports: list.filter((s) => s.direction === "EXPORT").length,
    sea: list.filter((s) => s.mode === "SEA").length,
    air: list.filter((s) => s.mode === "AIR").length,
    value,
    cost,
    prevCost,
    costChange: pct(cost, prevCost),
    ratio: value ? (cost / value) * 100 : 0,
    avgCost: rows.length ? cost / rows.length : 0,
    onTimeRate: arrived.length ? (onTime / arrived.length) * 100 : null,
    arrived: arrived.length,
    avgLate: arrived.length ? arrived.reduce((a, x) => a + Math.max(0, x.lateDays!), 0) / arrived.length : null,
    duty: sum((x) => x.duty),
    vat: sum((x) => x.vat),
    overFree: rows.filter((x) => x.overFree != null).length,
    docsRate: docsAll ? (docsGot / docsAll) * 100 : null,
    done: rows.filter((x) => x.progress >= 100).length,
  };

  const pays = payments.map((p) => ({
    code: p.shipment.code, kind: p.kind, party: p.party, description: p.description, method: p.method,
    amount: p.amount, currency: p.currency, dueDate: p.dueDate, paidAt: p.paidAt,
    status: paymentStatus(p, opt.docWarnDays, r.to < new Date() ? new Date(r.to.getTime() - 86400000) : new Date()),
  }));

  const groups: { title: string; rows: GroupRow[] }[] = [
    { title: "Theo tuyến", rows: groupCost(list, routeOf) },
    { title: "Theo đối tác", rows: groupCost(list, (s) => s.partner) },
    { title: "Theo Incoterm", rows: groupCost(list, (s) => s.incoterm) },
  ];

  const notes: string[] = [];
  if (kpi.costChange != null) notes.push(`Chi phí logistics ${kpi.costChange >= 0 ? "tăng" : "giảm"} ${vi(Math.abs(kpi.costChange), 1)}% so với tháng trước.`);
  if (groups[0].rows[0]) notes.push(`Tuyến tốn chi phí nhất: ${groups[0].rows[0].label} (${groups[0].rows[0].cost.toLocaleString("vi-VN")} USD, ${vi(groups[0].rows[0].ratio, 1)}% giá trị hàng).`);
  if (kpi.onTimeRate != null && kpi.onTimeRate < 100) notes.push(`Tỷ lệ đến đúng hạn ${vi(kpi.onTimeRate, 0)}%; trễ bình quân ${vi(kpi.avgLate!, 1)} ngày/lô đã đến.`);
  if (kpi.overFree) notes.push(`${kpi.overFree} lô vượt free time: kiểm tra chi phí DEM/DET phát sinh.`);
  const overdue = pays.filter((p) => p.status.level === "bad");
  if (overdue.length) notes.push(`${overdue.length} khoản thanh toán quá hạn cần xử lý.`);

  return { range: r, kpi, rows, groups, pays, notes };
}

export type MonthlyReport = Awaited<ReturnType<typeof monthlyReport>>;
