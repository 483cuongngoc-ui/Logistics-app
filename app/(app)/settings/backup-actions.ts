"use server";
import JSZip from "jszip";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import { requireEmail, requireOwner } from "@/lib/session";
import { BACKUP_FORMAT } from "@/lib/backup";
import { audit } from "@/lib/audit";
import { cleanHs } from "@/lib/hs";
import { isKind } from "@/lib/contacts";
import { readPackages, readContainers } from "@/lib/cargo";
import { readBudget } from "@/lib/pnl";

const MAX_UPLOAD = 4 * 1024 * 1024;
const S = (v: unknown, max = 500) => (typeof v === "string" ? v.slice(0, max) : "");
const N = (v: unknown, def = 0) => (typeof v === "number" && Number.isFinite(v) ? v : def);
const D = (v: unknown) => {
  if (typeof v !== "string") return null;
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? null : d;
};
const arr = (v: unknown): Record<string, unknown>[] => (Array.isArray(v) ? v.filter((x) => x && typeof x === "object") : []);

/**
 * Khôi phục từ bản sao lưu (file data .zip hoặc backup.json).
 * Chỉ THÊM lô chưa có (theo mã lô); lô trùng mã được bỏ qua, không ghi đè. File đính kèm không khôi phục từ đây.
 */
export async function restoreBackup(f: FormData) {
  const email = await requireOwner();
  const file = f.get("file");
  if (!file || typeof file !== "object" || !("arrayBuffer" in file) || file.size === 0) redirect("/settings?restore=nofile#saoluu");
  if (file.size > MAX_UPLOAD) redirect("/settings?restore=big#saoluu");
  let data: Record<string, unknown>;
  try {
    const buf = new Uint8Array(await file.arrayBuffer());
    let text: string;
    if (buf[0] === 0x50 && buf[1] === 0x4b) {
      const zip = await JSZip.loadAsync(buf);
      const j = zip.file("backup.json");
      if (!j) throw new Error("no backup.json");
      text = await j.async("string");
    } else text = new TextDecoder().decode(buf);
    if (text.length > 20_000_000) throw new Error("too big");
    data = JSON.parse(text);
    if (data.format !== BACKUP_FORMAT) throw new Error("format");
  } catch {
    redirect("/settings?restore=bad#saoluu");
  }

  // Đối tác: dùng lại đối tác trùng tên + vai trò, còn lại tạo mới; ghi nhớ mã cũ → mã mới để nối với lô.
  const refMap = new Map<string, string>();
  const have = await prisma.contact.findMany({ where: { userEmail: email }, select: { id: true, name: true, kind: true } });
  const haveKey = new Map(have.map((c) => [`${c.kind}|${c.name.toLowerCase()}`, c.id]));
  for (const c of arr(data.contacts).slice(0, 2000)) {
    const name = S(c.name, 160).trim();
    if (!name) continue;
    const kind = isKind(S(c.kind, 20)) ? S(c.kind, 20) : "OTHER";
    let id = haveKey.get(`${kind}|${name.toLowerCase()}`);
    if (!id) {
      id = (await prisma.contact.create({ data: { userEmail: email, kind, name, address: S(c.address, 400), country: S(c.country, 60), taxId: S(c.taxId, 40), contactName: S(c.contactName, 100), phone: S(c.phone, 40), email: S(c.email, 120), note: S(c.note, 500) } })).id;
      haveKey.set(`${kind}|${name.toLowerCase()}`, id);
    }
    if (typeof c.ref === "string") refMap.set(c.ref, id);
  }
  const J = (v: unknown, fallback: object) => (v && typeof v === "object" ? (v as object) : fallback);
  const PT = ["T/T", "L/C", "D/P", "D/A", "CAD"];

  const existing = new Set((await prisma.shipment.findMany({ where: { userEmail: email }, select: { code: true } })).map((x) => x.code.toLowerCase()));
  let added = 0, skipped = 0;
  for (const s of arr(data.shipments).slice(0, 5000)) {
    const code = S(s.code, 60).trim();
    if (!code || existing.has(code.toLowerCase())) { skipped++; continue; }
    existing.add(code.toLowerCase());
    const created = await prisma.shipment.create({
      data: {
        userEmail: email,
        code,
        direction: s.direction === "EXPORT" ? "EXPORT" : "IMPORT",
        mode: s.mode === "AIR" ? "AIR" : "SEA",
        incoterm: S(s.incoterm, 3) || "FOB",
        origin: S(s.origin, 200), destination: S(s.destination, 200), partner: S(s.partner, 200), cargo: S(s.cargo, 300),
        hsCode: S(s.hsCode, 20), equipment: S(s.equipment, 100), carrier: S(s.carrier, 100), voyage: S(s.voyage, 100),
        blNo: S(s.blNo, 60), bookingNo: S(s.bookingNo, 60), containerNos: S(s.containerNos, 500),
        etd: D(s.etd), eta: D(s.eta), actualArrival: D(s.actualArrival),
        invoiceValue: N(s.invoiceValue), freight: N(s.freight), insurance: N(s.insurance), otherCosts: N(s.otherCosts),
        dutyRate: N(s.dutyRate), vatRate: N(s.vatRate, 10), exchangeRate: N(s.exchangeRate), notes: S(s.notes, 2000),
        completedSteps: Array.isArray(s.completedSteps) ? s.completedSteps.filter((x): x is number => Number.isInteger(x) && x > 0 && x < 50) : [],
        stepDates: s.stepDates && typeof s.stepDates === "object" && !Array.isArray(s.stepDates) ? (s.stepDates as object) : {},
        isSample: s.isSample === true,
        cutoff: D(s.cutoff), paymentTerm: PT.includes(S(s.paymentTerm, 5)) ? S(s.paymentTerm, 5) : "",
        shipperId: refMap.get(S(s.shipperId, 40)) ?? null, consigneeId: refMap.get(S(s.consigneeId, 40)) ?? null,
        docInfo: J(s.docInfo, {}), lc: J(s.lc, {}),
        packages: readPackages(s.packages) as unknown as object, containers: readContainers(s.containers) as unknown as object, budget: readBudget(s.budget) as unknown as object,
        documents: { create: arr(s.documents).slice(0, 100).map((d, i) => ({ name: S(d.name, 200) || "?", received: d.received === true, expiresAt: D(d.expiresAt), sortOrder: i })) },
        payments: {
          create: arr(s.payments).slice(0, 500).map((p) => ({
            userEmail: email, kind: p.kind === "RECEIVABLE" ? "RECEIVABLE" : "PAYABLE", party: S(p.party, 120), description: S(p.description, 200),
            amount: N(p.amount), currency: S(p.currency, 3) || "USD", method: S(p.method, 20), dueDate: D(p.dueDate), paidAt: D(p.paidAt),
            vndRate: D(p.paidAt) && N(p.vndRate) > 0 ? N(p.vndRate) : null, rateSource: ["AUTO", "MANUAL"].includes(S(p.rateSource, 6)) ? S(p.rateSource, 6) : "", rateAt: D(p.rateAt),
          })),
        },
        events: { create: arr(s.events).slice(0, 500).flatMap((e) => { const at = D(e.at); return at ? [{ at, location: S(e.location, 120), description: S(e.description, 300) || "—", createdBy: S(e.createdBy, 200) || email }] : []; }) },
      },
    });
    await audit(created.id, email, "restore", S(data.exportedAt, 40));
    added++;
  }
  const codeToId = new Map((await prisma.shipment.findMany({ where: { userEmail: email }, select: { id: true, code: true } })).map((x) => [x.code.toLowerCase(), x.id]));
  const haveQuotes = new Set((await prisma.quote.findMany({ where: { userEmail: email }, select: { rfq: true, vendor: true, createdAt: true } })).map((q) => `${q.rfq}|${q.vendor}|${q.createdAt.toISOString()}`));
  for (const q of arr(data.quotes).slice(0, 3000)) {
    const rfq = S(q.rfq, 120).trim(), vendor = S(q.vendor, 160).trim();
    const createdAt = D(q.createdAt) ?? new Date();
    if (!rfq || !vendor || haveQuotes.has(`${rfq}|${vendor}|${createdAt.toISOString()}`)) continue;
    const st = ["OPEN", "CHOSEN", "REJECTED"].includes(S(q.status, 10)) ? S(q.status, 10) : "OPEN";
    const int = (v: unknown) => (typeof v === "number" && Number.isInteger(v) && v >= 0 ? v : null);
    await prisma.quote.create({
      data: {
        userEmail: email, rfq, vendor, createdAt, status: st,
        direction: q.direction === "EXPORT" ? "EXPORT" : "IMPORT", mode: q.mode === "AIR" ? "AIR" : "SEA", incoterm: S(q.incoterm, 3) || "FOB",
        origin: S(q.origin, 80), destination: S(q.destination, 80), equipment: S(q.equipment, 80), currency: S(q.currency, 3) || "USD",
        freight: N(q.freight), localCharges: N(q.localCharges), otherCharges: N(q.otherCharges), transitDays: int(q.transitDays), freeDays: int(q.freeDays),
        validUntil: D(q.validUntil), note: S(q.note, 500), shipmentId: typeof q.shipmentCode === "string" ? codeToId.get(q.shipmentCode.toLowerCase()) ?? null : null,
      },
    });
  }
  for (const h of arr(data.hsCodes).slice(0, 2000)) {
    const code = cleanHs(S(h.code, 20));
    if (code.replace(/\./g, "").length < 4) continue;
    await prisma.hsCode.upsert({
      where: { userEmail_code: { userEmail: email, code } },
      create: { userEmail: email, code, description: S(h.description, 300), dutyRate: typeof h.dutyRate === "number" ? h.dutyRate : null, vatRate: typeof h.vatRate === "number" ? h.vatRate : null, note: S(h.note, 300) },
      update: {},
    });
  }
  for (const c of arr(data.placeCoords).slice(0, 1000)) {
    const code = S(c.code, 5).toUpperCase(); const lat = N(c.lat, 999); const lon = N(c.lon, 999);
    if (!/^([A-Z]{2}[A-Z0-9]{3}|[A-Z]{3})$/.test(code) || Math.abs(lat) > 90 || Math.abs(lon) > 180) continue;
    await prisma.placeCoord.upsert({ where: { userEmail_code: { userEmail: email, code } }, create: { userEmail: email, code, lat, lon }, update: {} });
  }
  revalidatePath("/dashboard");
  revalidatePath("/shipments");
  redirect(`/settings?restore=ok-${added}-${skipped}#saoluu`);
}
