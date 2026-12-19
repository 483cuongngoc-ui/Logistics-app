"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { requireOwner } from "@/lib/session";
import { defaultDocuments, SEA_ONLY, INCOTERMS } from "@/lib/process";
import { audit } from "@/lib/audit";
import { getL } from "@/lib/i18n-server";
import { CURRENCIES } from "@/lib/payments";

const str = (f: FormData, k: string, max = 200) => String(f.get(k) ?? "").trim().slice(0, max);
const num = (f: FormData, k: string) => { const n = parseFloat(str(f, k).replace(",", ".")); return Number.isFinite(n) && n >= 0 ? n : 0; };
const int = (f: FormData, k: string) => { const n = parseInt(str(f, k), 10); return Number.isFinite(n) && n >= 0 && n < 1000 ? n : null; };
const date = (f: FormData, k: string) => (/^\d{4}-\d{2}-\d{2}$/.test(str(f, k)) ? new Date(str(f, k) + "T00:00:00Z") : null);

export async function addQuote(f: FormData) {
  const email = await requireOwner();
  const rfq = str(f, "rfq", 120);
  const vendor = str(f, "vendor", 160);
  if (!rfq || !vendor) redirect("/quotes?msg=required");
  if ((await prisma.quote.count({ where: { userEmail: email } })) >= 3000) redirect("/quotes?msg=max");
  const mode = str(f, "mode") === "AIR" ? "AIR" : "SEA";
  let incoterm = INCOTERMS.some((i) => i.code === str(f, "incoterm")) ? str(f, "incoterm") : "FOB";
  if (mode === "AIR" && SEA_ONLY.includes(incoterm)) incoterm = ({ FAS: "FCA", FOB: "FCA", CFR: "CPT", CIF: "CIP" } as Record<string, string>)[incoterm];
  await prisma.quote.create({
    data: {
      userEmail: email, rfq, vendor, mode, incoterm,
      direction: str(f, "direction") === "EXPORT" ? "EXPORT" : "IMPORT",
      origin: str(f, "origin", 80), destination: str(f, "destination", 80), equipment: str(f, "equipment", 80),
      currency: CURRENCIES.includes(str(f, "currency")) ? str(f, "currency") : "USD",
      freight: num(f, "freight"), localCharges: num(f, "localCharges"), otherCharges: num(f, "otherCharges"),
      transitDays: int(f, "transitDays"), freeDays: int(f, "freeDays"), validUntil: date(f, "validUntil"), note: str(f, "note", 500),
    },
  });
  revalidatePath("/quotes");
  redirect(`/quotes?msg=saved&rfq=${encodeURIComponent(rfq)}`);
}

export async function setQuoteStatus(id: string, status: "OPEN" | "REJECTED") {
  const email = await requireOwner();
  await prisma.quote.updateMany({ where: { id, userEmail: email, status: { not: "CHOSEN" } }, data: { status } });
  revalidatePath("/quotes");
}

export async function deleteQuote(id: string) {
  const email = await requireOwner();
  await prisma.quote.deleteMany({ where: { id, userEmail: email } });
  revalidatePath("/quotes");
}

/** Chọn báo giá: tạo lô hàng mới từ tuyến và giá đã báo, ghi dự toán chi phí; các báo giá khác cùng yêu cầu chuyển sang "Không chọn". */
export async function chooseQuote(id: string) {
  const email = await requireOwner();
  const { L } = await getL();
  const q = await prisma.quote.findFirst({ where: { id, userEmail: email } });
  if (!q) redirect("/quotes");
  if (q.shipmentId) redirect(`/shipments/${q.shipmentId}`);
  let code = "LH-" + Date.now().toString().slice(-6);
  while (await prisma.shipment.findFirst({ where: { userEmail: email, code }, select: { id: true } })) code = "LH-" + Math.floor(Math.random() * 1e6).toString().padStart(6, "0");
  const usd = q.currency === "USD";
  const budget = [
    q.freight && { type: "COST", label: L("Cước vận tải", "Freight"), amount: q.freight, currency: q.currency },
    q.localCharges && { type: "COST", label: L("Phí local", "Local charges"), amount: q.localCharges, currency: q.currency },
    q.otherCharges && { type: "COST", label: L("Phí khác", "Other charges"), amount: q.otherCharges, currency: q.currency },
  ].filter(Boolean);
  const s = await prisma.shipment.create({
    data: {
      userEmail: email, code, direction: q.direction, mode: q.mode, incoterm: q.incoterm, origin: q.origin, destination: q.destination,
      equipment: q.equipment, carrier: q.vendor,
      freight: usd ? q.freight : 0, otherCosts: usd ? q.localCharges + q.otherCharges : 0,
      notes: [L(`Theo báo giá “${q.rfq}” của ${q.vendor}`, `From quote “${q.rfq}” by ${q.vendor}`), q.freeDays != null ? `free time ${q.freeDays}` : "", q.note].filter(Boolean).join("\n"),
      budget: budget as unknown as Prisma.InputJsonValue,
      documents: { create: defaultDocuments(q.direction, q.mode, q.incoterm).map((name, i) => ({ name, sortOrder: i })) },
    },
  });
  await prisma.$transaction([
    prisma.quote.update({ where: { id }, data: { status: "CHOSEN", shipmentId: s.id } }),
    prisma.quote.updateMany({ where: { userEmail: email, rfq: q.rfq, id: { not: id }, status: "OPEN" }, data: { status: "REJECTED" } }),
  ]);
  await audit(s.id, email, "quote_chosen", `${q.rfq} · ${q.vendor}`);
  revalidatePath("/quotes");
  revalidatePath("/shipments");
  redirect(`/shipments/${s.id}/edit`);
}
