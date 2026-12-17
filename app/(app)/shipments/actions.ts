"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { requireEmail } from "@/lib/session";
import { defaultDocuments, SEA_ONLY } from "@/lib/process";
import { sampleShipments } from "@/lib/sample";

const str = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
const num = (f: FormData, k: string) => {
  const n = parseFloat(str(f, k).replace(",", "."));
  return Number.isFinite(n) ? n : 0;
};
const date = (f: FormData, k: string) => {
  const v = str(f, k);
  return /^\d{4}-\d{2}-\d{2}$/.test(v) ? new Date(v + "T00:00:00Z") : null;
};

function parse(f: FormData) {
  const direction = str(f, "direction") === "EXPORT" ? "EXPORT" : "IMPORT";
  const mode = str(f, "mode") === "AIR" ? "AIR" : "SEA";
  let incoterm = str(f, "incoterm") || "FOB";
  // FAS/FOB/CFR/CIF chỉ dùng cho đường biển: đổi sang điều kiện tương đương cho hàng không
  if (mode === "AIR" && SEA_ONLY.includes(incoterm)) {
    incoterm = ({ FAS: "FCA", FOB: "FCA", CFR: "CPT", CIF: "CIP" } as Record<string, string>)[incoterm];
  }
  return {
    code: str(f, "code") || "LH-" + Date.now().toString().slice(-6),
    direction,
    mode,
    incoterm,
    origin: str(f, "origin"),
    destination: str(f, "destination"),
    partner: str(f, "partner"),
    cargo: str(f, "cargo"),
    hsCode: str(f, "hsCode"),
    equipment: str(f, "equipment"),
    etd: date(f, "etd"),
    eta: date(f, "eta"),
    actualArrival: date(f, "actualArrival"),
    invoiceValue: num(f, "invoiceValue"),
    freight: num(f, "freight"),
    insurance: num(f, "insurance"),
    otherCosts: num(f, "otherCosts"),
    dutyRate: num(f, "dutyRate"),
    vatRate: num(f, "vatRate"),
    exchangeRate: num(f, "exchangeRate"),
    notes: str(f, "notes"),
  };
}

async function owned(id: string, email: string) {
  const s = await prisma.shipment.findFirst({ where: { id, userEmail: email } });
  if (!s) throw new Error("Không tìm thấy lô hàng");
  return s;
}

function refresh(id?: string) {
  revalidatePath("/dashboard");
  revalidatePath("/shipments");
  if (id) revalidatePath(`/shipments/${id}`);
}

export interface FormState { error: string; values: Record<string, string>; n: number }

/** Kiểm tra trước khi lưu; trả lại lỗi kèm dữ liệu đã nhập để người dùng không phải gõ lại. */
async function validate(email: string, data: ReturnType<typeof parse>, f: FormData, prev: FormState | null, id?: string): Promise<FormState | null> {
  const errors: string[] = [];
  const dup = await prisma.shipment.findFirst({
    where: { userEmail: email, code: { equals: data.code, mode: "insensitive" }, ...(id ? { NOT: { id } } : {}) },
    select: { id: true },
  });
  if (dup) errors.push(`Mã lô “${data.code}” đã tồn tại. Hãy dùng mã khác.`);
  if (data.etd && data.eta && data.eta < data.etd) errors.push("ETA (dự kiến đến) không được trước ETD (dự kiến đi).");
  if (data.etd && data.actualArrival && data.actualArrival < data.etd) errors.push("Ngày đến thực tế không được trước ETD.");
  if (!errors.length) return null;
  const values: Record<string, string> = {};
  f.forEach((v, k) => { if (typeof v === "string") values[k] = v; });
  return { error: errors.join(" "), values, n: (prev?.n ?? 0) + 1 };
}

export async function createShipment(prev: FormState | null, f: FormData): Promise<FormState | null> {
  const email = await requireEmail();
  const data = parse(f);
  const bad = await validate(email, data, f, prev);
  if (bad) return bad;
  const s = await prisma.shipment.create({
    data: {
      ...data,
      userEmail: email,
      documents: {
        create: defaultDocuments(data.direction, data.mode, data.incoterm).map((name, i) => ({ name, sortOrder: i })),
      },
    },
  });
  refresh();
  redirect(`/shipments/${s.id}`);
}

export async function updateShipment(id: string, prev: FormState | null, f: FormData): Promise<FormState | null> {
  const email = await requireEmail();
  await owned(id, email);
  const data = parse(f);
  const bad = await validate(email, data, f, prev, id);
  if (bad) return bad;
  await prisma.shipment.update({ where: { id }, data });
  refresh(id);
  redirect(`/shipments/${id}`);
}

export async function deleteShipment(id: string) {
  const email = await requireEmail();
  await owned(id, email);
  await prisma.shipment.delete({ where: { id } });
  refresh();
  redirect("/shipments");
}

export async function toggleStep(id: string, step: number) {
  const email = await requireEmail();
  const s = await owned(id, email);
  const set = new Set(s.completedSteps);
  if (set.has(step)) set.delete(step);
  else set.add(step);
  await prisma.shipment.update({ where: { id }, data: { completedSteps: [...set].sort((a, b) => a - b) } });
  refresh(id);
}

export async function toggleDocument(shipmentId: string, docId: string) {
  const email = await requireEmail();
  await owned(shipmentId, email);
  const d = await prisma.document.findFirst({ where: { id: docId, shipmentId } });
  if (!d) return;
  await prisma.document.update({ where: { id: docId }, data: { received: !d.received } });
  refresh(shipmentId);
}

export async function addDocument(shipmentId: string, f: FormData) {
  const email = await requireEmail();
  await owned(shipmentId, email);
  const name = str(f, "name");
  if (!name) return;
  const count = await prisma.document.count({ where: { shipmentId } });
  await prisma.document.create({ data: { shipmentId, name, sortOrder: count } });
  refresh(shipmentId);
}

export async function removeDocument(shipmentId: string, docId: string) {
  const email = await requireEmail();
  await owned(shipmentId, email);
  await prisma.document.deleteMany({ where: { id: docId, shipmentId } });
  refresh(shipmentId);
}

export async function createSampleData() {
  const email = await requireEmail();
  for (const s of sampleShipments()) {
    await prisma.shipment.create({
      data: {
        ...s.data,
        userEmail: email,
        isSample: true,
        documents: {
          create: defaultDocuments(s.data.direction, s.data.mode, s.data.incoterm).map((name, i) => ({
            name,
            sortOrder: i,
            received: i < s.docsReceived,
          })),
        },
      },
    });
  }
  refresh();
}

export async function deleteSampleData() {
  const email = await requireEmail();
  await prisma.shipment.deleteMany({ where: { userEmail: email, isSample: true } });
  refresh();
}
