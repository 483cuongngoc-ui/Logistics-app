"use server";

import { revalidatePath } from "next/cache";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { requireEmail } from "@/lib/session";
import { need } from "@/lib/access";
import { audit } from "@/lib/audit";
import { readPackages, readContainers } from "@/lib/cargo";
import { readBudget } from "@/lib/pnl";
import { readLc, requiredDocs, PAY_TERMS } from "@/lib/paycheck";
import { getL } from "@/lib/i18n-server";

const str = (f: FormData, k: string, max = 300) => String(f.get(k) ?? "").trim().slice(0, max);
const dateStr = (f: FormData, k: string) => (/^\d{4}-\d{2}-\d{2}$/.test(str(f, k)) ? str(f, k) : "");
const json = (f: FormData, k: string): unknown => {
  try { return JSON.parse(String(f.get(k) ?? "null")); } catch { return null; }
};

async function editable(id: string) {
  const email = await requireEmail();
  const r = await need(id, email, "EDIT");
  return { email, owner: r.owner };
}
const done = (id: string) => { revalidatePath(`/shipments/${id}`); revalidatePath("/calendar"); };

export interface DocInfo { invoiceNo: string; invoiceDate: string; contractNo: string; currency: string; notify: string; marks: string; remarks: string; vesselNote: string }

/** Bên liên quan, phương thức thanh toán, số hóa đơn/hợp đồng dùng để in chứng từ. */
export async function saveParties(id: string, f: FormData) {
  const { email, owner } = await editable(id);
  const pick = async (k: string) => {
    const v = str(f, k, 40);
    if (!v) return null;
    const c = await prisma.contact.findFirst({ where: { id: v, userEmail: owner }, select: { id: true } });
    return c?.id ?? null;
  };
  const term = str(f, "paymentTerm", 10);
  const docInfo: DocInfo = {
    invoiceNo: str(f, "invoiceNo", 40), invoiceDate: dateStr(f, "invoiceDate"), contractNo: str(f, "contractNo", 60),
    currency: (str(f, "currency", 3).toUpperCase() || "USD"), notify: str(f, "notify", 400), marks: str(f, "marks", 400),
    remarks: str(f, "remarks", 600), vesselNote: "",
  };
  const cutoff = dateStr(f, "cutoff");
  await prisma.shipment.update({
    where: { id },
    data: {
      shipperId: await pick("shipperId"), consigneeId: await pick("consigneeId"),
      paymentTerm: PAY_TERMS.includes(term) ? term : "",
      cutoff: cutoff ? new Date(cutoff + "T00:00:00Z") : null,
      docInfo: docInfo as unknown as Prisma.InputJsonValue,
    },
  });
  await audit(id, email, "parties");
  done(id);
}

export async function savePackages(id: string, f: FormData) {
  const { email } = await editable(id);
  const list = readPackages(json(f, "packages"));
  await prisma.shipment.update({ where: { id }, data: { packages: list as unknown as Prisma.InputJsonValue } });
  await audit(id, email, "packages", String(list.length));
  done(id);
}

/** Lưu danh sách container; đồng thời cập nhật ô "Số container" để tra cứu và xuất Excel như trước. */
export async function saveContainers(id: string, f: FormData) {
  const { email } = await editable(id);
  const list = readContainers(json(f, "containers"));
  const data: Prisma.ShipmentUpdateInput = { containers: list as unknown as Prisma.InputJsonValue };
  const nos = list.map((c) => c.no).filter(Boolean);
  if (nos.length) data.containerNos = nos.join(", ");
  await prisma.shipment.update({ where: { id }, data });
  await audit(id, email, "containers", nos.join(", "));
  done(id);
}

export async function saveBudget(id: string, f: FormData) {
  const { email } = await editable(id);
  const list = readBudget(json(f, "budget")).filter((b) => b.amount > 0 || b.label);
  await prisma.shipment.update({ where: { id }, data: { budget: list as unknown as Prisma.InputJsonValue } });
  await audit(id, email, "budget", String(list.length));
  done(id);
}

export async function saveLc(id: string, f: FormData) {
  const { email } = await editable(id);
  const raw: Record<string, string> = {};
  for (const k of ["no", "bank", "issueDate", "expiry", "expiryPlace", "latestShipment", "presentationDays", "amount", "currency", "tolerance", "partial", "transhipment", "portLoading", "portDischarge", "goodsDesc", "originals"]) raw[k] = str(f, k, 1000);
  const lc = readLc(raw);
  await prisma.shipment.update({ where: { id }, data: { lc: lc as unknown as Prisma.InputJsonValue } });
  await audit(id, email, "lc", lc.no);
  done(id);
}

/** Thêm vào checklist các chứng từ bắt buộc theo phương thức thanh toán mà lô chưa có. */
export async function addRequiredDocs(id: string) {
  const { email } = await editable(id);
  const { lang } = await getL();
  const s = await prisma.shipment.findUniqueOrThrow({ where: { id }, include: { documents: { select: { name: true, sortOrder: true } } } });
  const have = new Set(s.documents.map((d) => d.name.toLowerCase()));
  const has = (n: string) => have.has(n.toLowerCase()) || [...have].some((h) => h.includes(n.toLowerCase().split(" (")[0]));
  const add = requiredDocs(s.paymentTerm || "T/T", s.incoterm, s.mode, s.direction, lang).map((d) => d.name).filter((n) => !has(n));
  let order = Math.max(0, ...s.documents.map((d) => d.sortOrder)) + 1;
  if (add.length) await prisma.document.createMany({ data: add.map((name) => ({ shipmentId: id, name, sortOrder: order++ })) });
  if (add.length) await audit(id, email, "doc_add", add.join(", "));
  done(id);
}
