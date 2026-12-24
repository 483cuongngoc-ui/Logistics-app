"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { requireEmail, requireOwner } from "@/lib/session";
import { defaultDocuments, SEA_ONLY } from "@/lib/process";
import { sampleDocExpiry, samplePayments, sampleShipments } from "@/lib/sample";
import { readStepDates, todayISO } from "@/lib/steps";
import { need } from "@/lib/access";
import { audit } from "@/lib/audit";
import { getL } from "@/lib/i18n-server";
import { randomBytes } from "node:crypto";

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

/** Lô hàng mà người dùng có quyền sửa (chủ lô hoặc được chia sẻ quyền sửa). */
async function editable(id: string, email: string) {
  const r = await need(id, email, "EDIT");
  const s = await prisma.shipment.findUniqueOrThrow({ where: { id } });
  return { s, owner: r.owner, role: r.role };
}

const FIELD_NAMES: (keyof ReturnType<typeof parse>)[] = ["code", "direction", "mode", "incoterm", "origin", "destination", "partner", "cargo", "hsCode", "equipment", "carrier", "voyage", "blNo", "bookingNo", "containerNos", "etd", "eta", "actualArrival", "invoiceValue", "freight", "insurance", "otherCosts", "dutyRate", "vatRate", "exchangeRate", "notes"];
const same = (a: unknown, b: unknown) => (a instanceof Date || b instanceof Date ? (a as Date | null)?.getTime() === (b as Date | null)?.getTime() : a === b);

function refresh(id?: string) {
  revalidatePath("/dashboard");
  revalidatePath("/shipments");
  if (id) revalidatePath(`/shipments/${id}`);
}

export interface FormState { error: string; values: Record<string, string>; n: number }

/** Kiểm tra trước khi lưu; trả lại lỗi kèm dữ liệu đã nhập để người dùng không phải gõ lại. */
async function validate(owner: string, data: ReturnType<typeof parse>, f: FormData, prev: FormState | null, id?: string): Promise<FormState | null> {
  const { L } = await getL();
  const errors: string[] = [];
  const dup = await prisma.shipment.findFirst({
    where: { userEmail: owner, code: { equals: data.code, mode: "insensitive" }, ...(id ? { NOT: { id } } : {}) },
    select: { id: true },
  });
  if (dup) errors.push(L(`Mã lô “${data.code}” đã tồn tại. Hãy dùng mã khác.`, `Shipment code “${data.code}” already exists. Please use another code.`));
  if (data.etd && data.eta && data.eta < data.etd) errors.push(L("ETA (dự kiến đến) không được trước ETD (dự kiến đi).", "ETA cannot be earlier than ETD."));
  if (data.etd && data.actualArrival && data.actualArrival < data.etd) errors.push(L("Ngày đến thực tế không được trước ETD.", "Actual arrival cannot be earlier than ETD."));
  if (!errors.length) return null;
  const values: Record<string, string> = {};
  f.forEach((v, k) => { if (typeof v === "string") values[k] = v; });
  return { error: errors.join(" "), values, n: (prev?.n ?? 0) + 1 };
}

export async function createShipment(prev: FormState | null, f: FormData): Promise<FormState | null> {
  const email = await requireOwner();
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
  await audit(s.id, email, "create", data.code);
  refresh();
  redirect(`/shipments/${s.id}`);
}

export async function updateShipment(id: string, prev: FormState | null, f: FormData): Promise<FormState | null> {
  const email = await requireEmail();
  const { s: old, owner } = await editable(id, email);
  const data = parse(f);
  const bad = await validate(owner, data, f, prev, id);
  if (bad) return bad;
  await prisma.shipment.update({ where: { id }, data });
  const changed = FIELD_NAMES.filter((k) => !same(old[k], data[k]));
  if (changed.length) await audit(id, email, "update", changed.join(", "));
  refresh(id);
  redirect(`/shipments/${id}`);
}

export async function deleteShipment(id: string) {
  const email = await requireEmail();
  await need(id, email, "OWNER");
  await prisma.shipment.delete({ where: { id } });
  refresh();
  redirect("/shipments");
}

/** Nhân bản lô: giữ thông tin thương mại, tuyến, chi phí và danh mục chứng từ; bỏ ngày, tiến độ và số tham chiếu riêng của chuyến. */
export async function duplicateShipment(id: string) {
  const email = await requireOwner();
  await need(id, email, "VIEW");
  const s = await prisma.shipment.findUniqueOrThrow({ where: { id }, include: { documents: { orderBy: { sortOrder: "asc" } } } });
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
      paymentTerm: s.paymentTerm,
      shipperId: s.userEmail === email ? s.shipperId : null,
      consigneeId: s.userEmail === email ? s.consigneeId : null,
      packages: s.packages ?? [],
      budget: s.budget ?? [],
      // Giữ thông tin cố định (notify, ký mã hiệu, loại tiền); bỏ số/ngày hóa đơn của chuyến cũ
      docInfo: { ...((s.docInfo && typeof s.docInfo === "object" ? s.docInfo : {}) as Record<string, unknown>), invoiceNo: "", invoiceDate: "" },
      documents: { create: s.documents.map((d, i) => ({ name: d.name, sortOrder: i })) },
    },
  });
  await audit(c.id, email, "duplicate", s.code);
  refresh();
  redirect(`/shipments/${c.id}/edit`);
}

export async function toggleStep(id: string, step: number) {
  const email = await requireEmail();
  const { s } = await editable(id, email);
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
  await audit(id, email, set.has(step) ? "step_done" : "step_undo", String(step));
  refresh(id);
}

export async function setStepDate(id: string, step: number, f: FormData) {
  const email = await requireEmail();
  const { s } = await editable(id, email);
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
  await audit(id, email, "step_date", `${step}: ${v || "—"}`);
  refresh(id);
}

export async function toggleDocument(shipmentId: string, docId: string) {
  const email = await requireEmail();
  await editable(shipmentId, email);
  const d = await prisma.document.findFirst({ where: { id: docId, shipmentId } });
  if (!d) return;
  await prisma.document.update({ where: { id: docId }, data: { received: !d.received } });
  await audit(shipmentId, email, d.received ? "doc_missing" : "doc_received", d.name);
  refresh(shipmentId);
}

/** Ngày hết hạn của chứng từ (để trống = bỏ theo dõi hạn). */
export async function setDocExpiry(shipmentId: string, docId: string, f: FormData) {
  const email = await requireEmail();
  await editable(shipmentId, email);
  const d = await prisma.document.findFirst({ where: { id: docId, shipmentId }, select: { name: true } });
  if (!d) return;
  await prisma.document.updateMany({ where: { id: docId, shipmentId }, data: { expiresAt: date(f, "expiresAt") } });
  await audit(shipmentId, email, "doc_expiry", `${d.name}: ${str(f, "expiresAt") || "—"}`);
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
  await editable(shipmentId, email);
  const name = str(f, "name").slice(0, 200);
  if (!name) return;
  const count = await prisma.document.count({ where: { shipmentId } });
  await prisma.document.create({ data: { shipmentId, name, sortOrder: count } });
  await audit(shipmentId, email, "doc_add", name);
  refresh(shipmentId);
}

export async function removeDocument(shipmentId: string, docId: string) {
  const email = await requireEmail();
  await editable(shipmentId, email);
  const d = await prisma.document.findFirst({ where: { id: docId, shipmentId }, select: { name: true } });
  if (!d) return;
  await prisma.document.deleteMany({ where: { id: docId, shipmentId } });
  await audit(shipmentId, email, "doc_remove", d.name);
  refresh(shipmentId);
}

export async function createSampleData() {
  const email = await requireOwner();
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
        payments: { create: samplePayments(s.data.code).map((p) => ({ ...p, userEmail: email })) },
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
      else await sendMail(email, { ...alert, subject: (alert.lang === "en" ? "[Test] " : "[Thử] ") + alert.subject });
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

/* ---------- File đính kèm ---------- */

export async function uploadAttachments(shipmentId: string, f: FormData) {
  const email = await requireEmail();
  const { owner } = await editable(shipmentId, email);
  const { checkFile, cleanName, MAX_FILE, USER_QUOTA, MAX_FILES_PER_SHIPMENT } = await import("@/lib/files");
  const files = f.getAll("files").filter((x): x is File => typeof x === "object" && x !== null && "arrayBuffer" in x && x.size > 0);
  let msg = "";
  if (!files.length) msg = "chon-file";
  else {
    const used = (await prisma.attachment.aggregate({ where: { userEmail: owner }, _sum: { size: true } }))._sum.size ?? 0;
    const count = await prisma.attachment.count({ where: { shipmentId } });
    const total = files.reduce((a, x) => a + x.size, 0);
    if (files.some((x) => x.size > MAX_FILE)) msg = "qua-lon";
    else if (used + total > USER_QUOTA) msg = "het-dung-luong";
    else if (count + files.length > MAX_FILES_PER_SHIPMENT) msg = "qua-nhieu";
    else {
      const rows: { name: string; mime: string; size: number; data: Uint8Array<ArrayBuffer> }[] = [];
      for (const x of files) {
        const buf = new Uint8Array(await x.arrayBuffer());
        const name = cleanName(x.name);
        const mime = checkFile(name, buf);
        if (!mime) { msg = "sai-dinh-dang"; break; }
        rows.push({ name, mime, size: buf.length, data: buf });
      }
      if (!msg) {
        await prisma.attachment.createMany({ data: rows.map((r) => ({ ...r, shipmentId, userEmail: owner })) });
        await audit(shipmentId, email, "file_upload", rows.map((r) => r.name).join(", "));
        msg = "ok-" + rows.length;
      }
    }
  }
  revalidatePath(`/shipments/${shipmentId}`);
  redirect(`/shipments/${shipmentId}?file=${msg}#tep`);
}

export async function deleteAttachment(shipmentId: string, attId: string) {
  const email = await requireEmail();
  await editable(shipmentId, email);
  const a = await prisma.attachment.findFirst({ where: { id: attId, shipmentId }, select: { name: true } });
  if (!a) return;
  await prisma.attachment.deleteMany({ where: { id: attId, shipmentId } });
  await audit(shipmentId, email, "file_delete", a.name);
  revalidatePath(`/shipments/${shipmentId}`);
}

/* ---------- Công nợ / thanh toán ---------- */

export async function addPayment(shipmentId: string, f: FormData) {
  const email = await requireEmail();
  const { owner } = await editable(shipmentId, email);
  const { METHODS, CURRENCIES } = await import("@/lib/payments");
  const amount = num(f, "amount");
  if (!(amount > 0)) return;
  const currency = CURRENCIES.includes(str(f, "currency")) ? str(f, "currency") : "USD";
  const method = METHODS.includes(str(f, "method")) ? str(f, "method") : "";
  await prisma.payment.create({
    data: {
      shipmentId,
      userEmail: owner,
      kind: str(f, "kind") === "RECEIVABLE" ? "RECEIVABLE" : "PAYABLE",
      party: str(f, "party").slice(0, 120),
      description: str(f, "description").slice(0, 200),
      amount,
      currency,
      method,
      dueDate: date(f, "dueDate"),
    },
  });
  await audit(shipmentId, email, "pay_add", `${str(f, "party")} ${amount} ${currency}`.trim());
  refresh(shipmentId);
}

/** Tỷ giá tự động (VND / 1 đơn vị) từ bảng tỷ giá tham khảo; null nếu không lấy được. */
async function autoRate(currency: string) {
  if (currency === "VND") return null;
  const { usdTable } = await import("@/lib/fx");
  const { vndPerUnit } = await import("@/lib/payments");
  const t = await usdTable().catch(() => null);
  const r = vndPerUnit(currency, t);
  return r ? { rate: r, at: t?.rateTime ? new Date(t.rateTime) : new Date() } : null;
}

/** Ghi nhận đã thanh toán: ngày thanh toán + tỷ giá chốt (nhập tay, hoặc tự lấy tỷ giá tham khảo hiện tại). */
export async function markPaid(shipmentId: string, paymentId: string, f: FormData) {
  const email = await requireEmail();
  await editable(shipmentId, email);
  const p = await prisma.payment.findFirst({ where: { id: paymentId, shipmentId } });
  if (!p) return;
  const { parseRate } = await import("@/lib/payments");
  const paidAt = date(f, "paidAt") ?? new Date(todayISO() + "T00:00:00Z");
  const manual = p.currency === "VND" ? null : parseRate(str(f, "rate"));
  const auto = manual || p.currency === "VND" ? null : await autoRate(p.currency);
  await prisma.payment.update({
    where: { id: p.id },
    data: {
      paidAt,
      vndRate: manual ?? auto?.rate ?? null,
      rateSource: manual ? "MANUAL" : auto ? "AUTO" : "",
      rateAt: manual ? null : auto?.at ?? null,
    },
  });
  await audit(shipmentId, email, "pay_paid", `${p.party} ${p.amount} ${p.currency}${manual ?? auto ? ` @${Math.round((manual ?? auto!.rate) * 100) / 100}` : ""}`.trim());
  refresh(shipmentId);
}

/** Sửa tỷ giá đã chốt của khoản đã thanh toán (VD theo tỷ giá thực tế trên giấy báo của ngân hàng). Bỏ trống = lấy lại tỷ giá tự động. */
export async function setPaymentRate(shipmentId: string, paymentId: string, f: FormData) {
  const email = await requireEmail();
  await editable(shipmentId, email);
  const p = await prisma.payment.findFirst({ where: { id: paymentId, shipmentId } });
  if (!p || !p.paidAt || p.currency === "VND") return;
  const { parseRate } = await import("@/lib/payments");
  const manual = parseRate(str(f, "rate"));
  const auto = manual ? null : await autoRate(p.currency);
  await prisma.payment.update({
    where: { id: p.id },
    data: { vndRate: manual ?? auto?.rate ?? null, rateSource: manual ? "MANUAL" : auto ? "AUTO" : "", rateAt: manual ? null : auto?.at ?? null },
  });
  await audit(shipmentId, email, "pay_rate", `${p.party} ${p.amount} ${p.currency} @${Math.round((manual ?? auto?.rate ?? 0) * 100) / 100}`.trim());
  refresh(shipmentId);
}

/** Bỏ đánh dấu đã thanh toán (xóa luôn tỷ giá đã chốt). */
export async function togglePaid(shipmentId: string, paymentId: string) {
  const email = await requireEmail();
  await editable(shipmentId, email);
  const p = await prisma.payment.findFirst({ where: { id: paymentId, shipmentId } });
  if (!p) return;
  if (!p.paidAt) {
    const auto = await autoRate(p.currency);
    await prisma.payment.update({ where: { id: p.id }, data: { paidAt: new Date(todayISO() + "T00:00:00Z"), vndRate: auto?.rate ?? null, rateSource: auto ? "AUTO" : "", rateAt: auto?.at ?? null } });
  } else {
    await prisma.payment.update({ where: { id: p.id }, data: { paidAt: null, vndRate: null, rateSource: "", rateAt: null } });
  }
  await audit(shipmentId, email, p.paidAt ? "pay_unpaid" : "pay_paid", `${p.party} ${p.amount} ${p.currency}`.trim());
  refresh(shipmentId);
}

export async function deletePayment(shipmentId: string, paymentId: string) {
  const email = await requireEmail();
  await editable(shipmentId, email);
  const p = await prisma.payment.findFirst({ where: { id: paymentId, shipmentId } });
  if (!p) return;
  await prisma.payment.deleteMany({ where: { id: paymentId, shipmentId } });
  await audit(shipmentId, email, "pay_delete", `${p.party} ${p.amount} ${p.currency}`.trim());
  refresh(shipmentId);
}

/* ---------- Nhật ký hành trình ---------- */

export async function addEvent(shipmentId: string, f: FormData) {
  const email = await requireEmail();
  await editable(shipmentId, email);
  const at = date(f, "at");
  const description = str(f, "description").slice(0, 300);
  if (!at || !description) return;
  await prisma.shipmentEvent.create({ data: { shipmentId, at, location: str(f, "location").slice(0, 120), description, createdBy: email } });
  await audit(shipmentId, email, "event_add", `${str(f, "at")} ${description}`);
  refresh(shipmentId);
}

export async function deleteEvent(shipmentId: string, eventId: string) {
  const email = await requireEmail();
  await editable(shipmentId, email);
  const e = await prisma.shipmentEvent.findFirst({ where: { id: eventId, shipmentId } });
  if (!e) return;
  await prisma.shipmentEvent.delete({ where: { id: e.id } });
  await audit(shipmentId, email, "event_delete", e.description);
  refresh(shipmentId);
}

/* ---------- Link theo dõi cho khách ---------- */

export async function enableTracking(shipmentId: string) {
  const email = await requireEmail();
  await need(shipmentId, email, "OWNER");
  // 24 byte ngẫu nhiên (192 bit): không đoán được; tạo lại là link cũ hết hiệu lực
  await prisma.shipment.update({ where: { id: shipmentId }, data: { shareToken: randomBytes(24).toString("base64url") } });
  await audit(shipmentId, email, "link_on");
  revalidatePath(`/shipments/${shipmentId}`);
}

export async function disableTracking(shipmentId: string) {
  const email = await requireEmail();
  await need(shipmentId, email, "OWNER");
  await prisma.shipment.update({ where: { id: shipmentId }, data: { shareToken: null } });
  await audit(shipmentId, email, "link_off");
  revalidatePath(`/shipments/${shipmentId}`);
}

/* ---------- Chia sẻ cho đồng nghiệp ---------- */

export async function addShare(shipmentId: string, f: FormData) {
  const email = await requireEmail();
  await need(shipmentId, email, "OWNER");
  const who = str(f, "email").toLowerCase();
  const role = str(f, "role") === "EDIT" ? "EDIT" : "VIEW";
  let msg = "ok";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(who) || who.length > 200) msg = "email";
  else if (who === email) msg = "self";
  else if ((await prisma.shipmentShare.count({ where: { shipmentId } })) >= 20) msg = "max";
  else {
    await prisma.shipmentShare.upsert({ where: { shipmentId_email: { shipmentId, email: who } }, create: { shipmentId, email: who, role }, update: { role } });
    await audit(shipmentId, email, "share_add", `${who} (${role})`);
  }
  revalidatePath(`/shipments/${shipmentId}`);
  redirect(`/shipments/${shipmentId}?share=${msg}#chiase`);
}

export async function removeShare(shipmentId: string, shareId: string) {
  const email = await requireEmail();
  const sh = await prisma.shipmentShare.findFirst({ where: { id: shareId, shipmentId } });
  if (!sh) return;
  // Chủ lô gỡ bất kỳ ai; người được chia sẻ tự rời khỏi lô.
  if (sh.email !== email) await need(shipmentId, email, "OWNER");
  await prisma.shipmentShare.delete({ where: { id: sh.id } });
  await audit(shipmentId, email, "share_remove", sh.email);
  refresh(shipmentId);
  if (sh.email === email) redirect("/shipments");
}
