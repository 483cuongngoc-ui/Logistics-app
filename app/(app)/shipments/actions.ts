"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { requireEmail } from "@/lib/session";
import { defaultDocuments, SEA_ONLY } from "@/lib/process";
import { sampleDocExpiry, sampleShipments } from "@/lib/sample";
import { readStepDates, todayISO } from "@/lib/steps";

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
    carrier: str(f, "carrier"),
    voyage: str(f, "voyage"),
    blNo: str(f, "blNo"),
    bookingNo: str(f, "bookingNo"),
    containerNos: str(f, "containerNos").toUpperCase(),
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

/** Nhân bản lô: giữ thông tin thương mại, tuyến, chi phí và danh mục chứng từ; bỏ ngày, tiến độ và số tham chiếu riêng của chuyến. */
export async function duplicateShipment(id: string) {
  const email = await requireEmail();
  const s = await prisma.shipment.findFirst({ where: { id, userEmail: email }, include: { documents: { orderBy: { sortOrder: "asc" } } } });
  if (!s) throw new Error("Không tìm thấy lô hàng");
  const base = `${s.code}-COPY`;
  let code = base;
  for (let i = 2; await prisma.shipment.findFirst({ where: { userEmail: email, code: { equals: code, mode: "insensitive" } }, select: { id: true } }); i++) {
    code = `${base}${i}`;
  }
  const c = await prisma.shipment.create({
    data: {
      userEmail: email,
      code,
      direction: s.direction,
      mode: s.mode,
      incoterm: s.incoterm,
      origin: s.origin,
      destination: s.destination,
      partner: s.partner,
      cargo: s.cargo,
      hsCode: s.hsCode,
      equipment: s.equipment,
      carrier: s.carrier,
      invoiceValue: s.invoiceValue,
      freight: s.freight,
      insurance: s.insurance,
      otherCosts: s.otherCosts,
      dutyRate: s.dutyRate,
      vatRate: s.vatRate,
      exchangeRate: s.exchangeRate,
      notes: s.notes,
      documents: { create: s.documents.map((d, i) => ({ name: d.name, sortOrder: i })) },
    },
  });
  refresh();
  redirect(`/shipments/${c.id}/edit`);
}

export async function toggleStep(id: string, step: number) {
  const email = await requireEmail();
  const s = await owned(id, email);
  const set = new Set(s.completedSteps);
  const dates = readStepDates(s.stepDates);
  if (set.has(step)) {
    set.delete(step);
    delete dates[String(step)];
  } else {
    set.add(step);
    dates[String(step)] = todayISO(); // ghi ngày hoàn thành, sửa lại được trên trang lô hàng
  }
  await prisma.shipment.update({ where: { id }, data: { completedSteps: [...set].sort((a, b) => a - b), stepDates: dates } });
  refresh(id);
}

export async function setStepDate(id: string, step: number, f: FormData) {
  const email = await requireEmail();
  const s = await owned(id, email);
  const v = str(f, "date");
  const dates = readStepDates(s.stepDates);
  const set = new Set(s.completedSteps);
  if (/^\d{4}-\d{2}-\d{2}$/.test(v)) {
    dates[String(step)] = v;
    set.add(step);
  } else {
    delete dates[String(step)];
  }
  await prisma.shipment.update({ where: { id }, data: { completedSteps: [...set].sort((a, b) => a - b), stepDates: dates } });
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

/** Ngày hết hạn của chứng từ (để trống = bỏ theo dõi hạn). */
export async function setDocExpiry(shipmentId: string, docId: string, f: FormData) {
  const email = await requireEmail();
  await owned(shipmentId, email);
  await prisma.document.updateMany({ where: { id: docId, shipmentId }, data: { expiresAt: date(f, "expiresAt") } });
  refresh(shipmentId);
}

/** Số ngày báo trước khi chứng từ hết hạn. */
export async function saveDocWarn(f: FormData) {
  const email = await requireEmail();
  const n = parseInt(str(f, "docWarnDays"), 10);
  const docWarnDays = Number.isFinite(n) && n >= 0 && n <= 180 ? n : 7;
  await prisma.userSetting.upsert({ where: { email }, create: { email, docWarnDays }, update: { docWarnDays } });
  refresh();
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
            expiresAt: sampleDocExpiry("docExpiry" in s ? s.docExpiry : undefined, name),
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

export async function saveSettings(f: FormData) {
  const email = await requireEmail();
  const int = (k: string, def: number, max: number) => {
    const n = parseInt(str(f, k), 10);
    return Number.isFinite(n) && n >= 0 && n <= max ? n : def;
  };
  const data = { freeSea: int("freeSea", 7, 90), freeAir: int("freeAir", 2, 30), warnDays: int("warnDays", 2, 30), emailAlerts: f.get("emailAlerts") === "on" };
  await prisma.userSetting.upsert({ where: { email }, create: { email, ...data }, update: data });
  refresh();
}

/** Gửi ngay thư nhắc free time cho chính người dùng để kiểm tra cấu hình email. */
export async function sendTestAlert() {
  const email = await requireEmail();
  const { buildAlert, canSend, sendMail } = await import("@/lib/mail");
  let result = "sent";
  if (!canSend()) result = "nocfg";
  else {
    try {
      const alert = await buildAlert(email);
      if (!alert) result = "none";
      else await sendMail(email, { ...alert, subject: "[Thử] " + alert.subject });
    } catch (e) {
      console.error("test mail failed", e instanceof Error ? e.message : e);
      result = "error";
    }
  }
  redirect(`/dashboard?mail=${result}#demdet`);
}

/** Lưu tọa độ người dùng tự nhập cho một mã cảng / sân bay (dùng trên bản đồ tuyến). */
export async function savePlaceCoord(f: FormData) {
  const email = await requireEmail();
  const code = str(f, "code").toUpperCase();
  const lat = parseFloat(str(f, "lat").replace(",", "."));
  const lon = parseFloat(str(f, "lon").replace(",", "."));
  if (!/^([A-Z]{2}[A-Z0-9]{3}|[A-Z]{3})$/.test(code)) return;
  if (!Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) return;
  await prisma.placeCoord.upsert({
    where: { userEmail_code: { userEmail: email, code } },
    create: { userEmail: email, code, lat, lon },
    update: { lat, lon },
  });
  refresh();
}

export async function deletePlaceCoord(f: FormData) {
  const email = await requireEmail();
  const code = str(f, "code").toUpperCase();
  await prisma.placeCoord.deleteMany({ where: { userEmail: email, code } });
  refresh();
}
