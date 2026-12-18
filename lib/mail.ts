import nodemailer from "nodemailer";
import { prisma } from "./db";
import { fmtDate } from "./format";
import { freeTimeStatus } from "./demdet";
import { docExpiryStatus, docExpiryText } from "./docexpiry";
import { duePayments, money, kindLabel, methodLabel } from "./payments";
import { docName } from "./process";
import { mkL } from "./i18n";
import { getSettings, mailConfigured } from "./settings";

/**
 * Gửi email qua SMTP (ví dụ Gmail: smtp.gmail.com, cổng 465, mật khẩu ứng dụng).
 * Biến môi trường: SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, MAIL_FROM.
 * MAIL_TRANSPORT=json: không gửi thật, chỉ dựng thư (dùng khi thử trên máy).
 */
function transport() {
  if (process.env.MAIL_TRANSPORT === "json") return nodemailer.createTransport({ jsonTransport: true });
  const port = Number(process.env.SMTP_PORT || 465);
  return nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port,
    secure: port === 465,
    auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
  });
}

export const canSend = mailConfigured;

export function baseUrl() {
  const host = process.env.VERCEL_PROJECT_PRODUCTION_URL;
  if (host) return `https://${host}`;
  return (process.env.AUTH_URL || "http://localhost:3000").replace(/\/$/, "");
}

const esc = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);


const TD = "padding:6px 8px;border-bottom:1px solid #eee";
const TH = "padding:6px 8px";
const color = (left: number) => (left < 0 ? "#b42318" : "#b54708");

/** Dựng thư nhắc cho một người dùng; null nếu không có lô nào cần nhắc (free time hoặc chứng từ sắp hết hạn). */
export async function buildAlert(email: string, today = new Date()) {
  const opt = await getSettings(email);
  const lang = opt.lang;
  const L = mkL(lang);
  const statusText = (left: number) => L(left < 0 ? `Quá hạn ${-left} ngày` : left === 0 ? "Hết hạn hôm nay" : `Còn ${left} ngày`, left < 0 ? `${-left} day(s) overdue` : left === 0 ? "Ends today" : `${left} day(s) left`);
  const list = await prisma.shipment.findMany({
    where: { userEmail: email },
    include: { documents: { select: { id: true, name: true, expiresAt: true } } },
  });
  const items = freeTimeStatus(list, opt, today, lang).filter((x) => x.level !== "ok");
  const docs = docExpiryStatus(list, opt.docWarnDays, today);
  const pays = duePayments(
    await prisma.payment.findMany({ where: { userEmail: email }, include: { shipment: { select: { id: true, code: true } } } }),
    opt.docWarnDays,
    today,
    lang,
  );
  if (items.length === 0 && docs.length === 0 && pays.length === 0) return null;

  const bad = items.filter((x) => x.level === "bad").length;
  const warn = items.length - bad;
  const url = baseUrl();
  const parts = [
    bad ? L(`${bad} lô quá free time`, `${bad} shipment(s) past free time`) : "",
    warn ? L(`${warn} lô sắp hết free time`, `${warn} shipment(s) near the end of free time`) : "",
    docs.length ? L(`${docs.length} chứng từ sắp/đã hết hạn`, `${docs.length} document(s) expiring/expired`) : "",
    pays.length ? L(`${pays.length} khoản thanh toán đến hạn`, `${pays.length} payment(s) due`) : "",
  ].filter(Boolean);
  const subject = `[Logistics Hub] ${parts.join(", ")}`;

  const ftRows = items
    .map((x) => {
      const left = x.left ?? 0;
      return `<tr>
<td style="${TD}"><a href="${url}/shipments/${x.s.id}">${esc(x.s.code)}</a></td>
<td style="${TD}">${esc(x.phase)}</td>
<td style="${TD}">${fmtDate(x.start)}${x.estimated ? " (ETA)" : ""}</td>
<td style="${TD}">${x.free} ${L("ngày", "days")}</td>
<td style="${TD}">${fmtDate(x.deadline)}</td>
<td style="${TD};color:${color(left)};font-weight:600">${statusText(left)}</td>
</tr>`;
    })
    .join("");
  const docRows = docs
    .map((x) => `<tr>
<td style="${TD}"><a href="${url}/shipments/${x.s.id}">${esc(x.s.code)}</a></td>
<td style="${TD}">${esc(docName(x.d.name, lang))}</td>
<td style="${TD}">${fmtDate(x.d.expiresAt)}</td>
<td style="${TD};color:${color(x.left)};font-weight:600">${docExpiryText(x.left, lang)}</td>
</tr>`)
    .join("");

  const ftHtml = items.length
    ? `<h3 style="font-size:15px;margin:16px 0 6px">${L("Free time DEM/DET và lưu kho", "DEM/DET free time and storage")}</h3>
<p>${L("Các lô hàng nhập dưới đây đã quá hoặc sắp hết thời gian miễn phí (free time). Hãy sắp xếp lấy hàng / trả container rỗng sớm để tránh phí DEM/DET hoặc phí lưu kho.", "The import shipments below are past or close to the end of their free time. Arrange pick-up / empty return early to avoid DEM/DET or storage charges.")}</p>
<table style="border-collapse:collapse;font-size:13px">
<thead><tr style="background:#f3f4f6;text-align:left">
<th style="${TH}">${L("Mã lô", "Shipment")}</th><th style="${TH}">${L("Giai đoạn", "Stage")}</th><th style="${TH}">${L("Ngày đến", "Arrival")}</th>
<th style="${TH}">Free time</th><th style="${TH}">${L("Hạn cuối", "Last free day")}</th><th style="${TH}">${L("Tình trạng", "Status")}</th>
</tr></thead><tbody>${ftRows}</tbody></table>`
    : "";
  const docHtml = docs.length
    ? `<h3 style="font-size:15px;margin:16px 0 6px">${L("Chứng từ sắp hết hạn", "Documents expiring")}</h3>
<p>${L(`Các chứng từ dưới đây đã hết hạn hoặc còn ≤ ${opt.docWarnDays} ngày. Hãy xin cấp lại / gia hạn (ví dụ tu chỉnh L/C) trước khi dùng.`, `The documents below have expired or expire within ${opt.docWarnDays} day(s). Get them reissued / extended (e.g. an L/C amendment) before use.`)}</p>
<table style="border-collapse:collapse;font-size:13px">
<thead><tr style="background:#f3f4f6;text-align:left">
<th style="${TH}">${L("Mã lô", "Shipment")}</th><th style="${TH}">${L("Chứng từ", "Document")}</th><th style="${TH}">${L("Ngày hết hạn", "Expiry date")}</th><th style="${TH}">${L("Tình trạng", "Status")}</th>
</tr></thead><tbody>${docRows}</tbody></table>`
    : "";

  const payRows = pays
    .map((x) => `<tr>
<td style="${TD}"><a href="${url}/shipments/${x.p.shipment.id}">${esc(x.p.shipment.code)}</a></td>
<td style="${TD}">${kindLabel(x.p.kind, lang)}</td>
<td style="${TD}">${esc([x.p.party, x.p.description, methodLabel(x.p.method, lang)].filter(Boolean).join(" · ") || "—")}</td>
<td style="${TD};text-align:right">${money(x.p.amount, x.p.currency, lang)}</td>
<td style="${TD}">${fmtDate(x.p.dueDate)}</td>
<td style="${TD};color:${color(x.left ?? 0)};font-weight:600">${x.text}</td>
</tr>`)
    .join("");
  const payHtml = pays.length
    ? `<h3 style="font-size:15px;margin:16px 0 6px">${L("Công nợ đến hạn", "Payments due")}</h3>
<p>${L(`Các khoản chưa thanh toán đã quá hạn hoặc còn ≤ ${opt.docWarnDays} ngày.`, `Unpaid items that are overdue or due within ${opt.docWarnDays} day(s).`)}</p>
<table style="border-collapse:collapse;font-size:13px">
<thead><tr style="background:#f3f4f6;text-align:left">
<th style="${TH}">${L("Mã lô", "Shipment")}</th><th style="${TH}">${L("Loại", "Type")}</th><th style="${TH}">${L("Đối tượng / nội dung", "Party / description")}</th><th style="${TH}">${L("Số tiền", "Amount")}</th><th style="${TH}">${L("Hạn", "Due")}</th><th style="${TH}">${L("Tình trạng", "Status")}</th>
</tr></thead><tbody>${payRows}</tbody></table>`
    : "";

  const html = `<div style="font-family:Arial,sans-serif;font-size:14px;color:#1f2937">
<p>${L("Chào bạn,", "Hello,")}</p>
${ftHtml}
${docHtml}
${payHtml}
<p style="margin-top:16px"><a href="${url}/dashboard">${L("Mở bảng điều khiển", "Open the dashboard")}</a></p>
<p style="color:#6b7280;font-size:12px">${L(`Số ngày free time lấy theo cài đặt của bạn (biển ${opt.freeSea} ngày, hàng không ${opt.freeAir} ngày) hoặc theo ghi chú "free time N" của từng lô. Hãy đối chiếu với thông báo hàng đến (A/N) và hợp đồng với hãng tàu.<br>
Tắt thư nhắc: bỏ chọn "Email nhắc mỗi sáng" trên bảng điều khiển.`, `Free time follows your settings (sea ${opt.freeSea} days, air ${opt.freeAir} days) or a "free time N" note on each shipment. Check against the arrival notice and your carrier contract.<br>
To stop these emails, untick "Daily reminder email" on the dashboard.`)}</p>
</div>`;

  const text = [
    ...(items.length ? [L("Các lô hàng đã quá hoặc sắp hết free time:", "Shipments past or near the end of free time:")] : []),
    ...items.map((x) => `- ${x.s.code}: ${x.phase}, ${L("hạn cuối", "last free day")} ${fmtDate(x.deadline)}, ${statusText(x.left ?? 0).toLowerCase()}`),
    ...(docs.length ? ["", L("Chứng từ sắp hết hạn:", "Documents expiring:")] : []),
    ...docs.map((x) => `- ${x.s.code}: ${docName(x.d.name, lang)}, ${L("hết hạn", "expires")} ${fmtDate(x.d.expiresAt)}, ${docExpiryText(x.left, lang).toLowerCase()}`),
    ...(pays.length ? ["", L("Công nợ đến hạn:", "Payments due:")] : []),
    ...pays.map((x) => `- ${x.p.shipment.code}: ${kindLabel(x.p.kind, lang)} ${money(x.p.amount, x.p.currency, lang)}${x.p.party ? " – " + x.p.party : ""}, ${L("hạn", "due")} ${fmtDate(x.p.dueDate)}, ${x.text.toLowerCase()}`),
    "",
    `${L("Bảng điều khiển", "Dashboard")}: ${url}/dashboard`,
  ].join("\n");

  return { subject, html, text, lang, count: items.length + docs.length + pays.length };
}

export async function sendMail(to: string, msg: { subject: string; html: string; text: string }) {
  const from = process.env.MAIL_FROM || process.env.SMTP_USER || "logistics-hub@localhost";
  return transport().sendMail({ from, to, ...msg });
}
