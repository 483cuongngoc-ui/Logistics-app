import nodemailer from "nodemailer";
import { prisma } from "./db";
import { fmtDate } from "./format";
import { freeTimeStatus } from "./demdet";
import { docExpiryStatus, docExpiryText } from "./docexpiry";
import { duePayments, money, KIND_LABEL } from "./payments";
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

const statusText = (left: number) => (left < 0 ? `Quá hạn ${-left} ngày` : left === 0 ? "Hết hạn hôm nay" : `Còn ${left} ngày`);

const TD = "padding:6px 8px;border-bottom:1px solid #eee";
const TH = "padding:6px 8px";
const color = (left: number) => (left < 0 ? "#b42318" : "#b54708");

/** Dựng thư nhắc cho một người dùng; null nếu không có lô nào cần nhắc (free time hoặc chứng từ sắp hết hạn). */
export async function buildAlert(email: string, today = new Date()) {
  const opt = await getSettings(email);
  const list = await prisma.shipment.findMany({
    where: { userEmail: email },
    include: { documents: { select: { id: true, name: true, expiresAt: true } } },
  });
  const items = freeTimeStatus(list, opt, today).filter((x) => x.level !== "ok");
  const docs = docExpiryStatus(list, opt.docWarnDays, today);
  const pays = duePayments(
    await prisma.payment.findMany({ where: { userEmail: email }, include: { shipment: { select: { id: true, code: true } } } }),
    opt.docWarnDays,
    today,
  );
  if (items.length === 0 && docs.length === 0 && pays.length === 0) return null;

  const bad = items.filter((x) => x.level === "bad").length;
  const warn = items.length - bad;
  const url = baseUrl();
  const parts = [
    bad ? `${bad} lô quá free time` : "",
    warn ? `${warn} lô sắp hết free time` : "",
    docs.length ? `${docs.length} chứng từ sắp/đã hết hạn` : "",
    pays.length ? `${pays.length} khoản thanh toán đến hạn` : "",
  ].filter(Boolean);
  const subject = `[Logistics Hub] ${parts.join(", ")}`;

  const ftRows = items
    .map((x) => {
      const left = x.left ?? 0;
      return `<tr>
<td style="${TD}"><a href="${url}/shipments/${x.s.id}">${esc(x.s.code)}</a></td>
<td style="${TD}">${esc(x.phase)}</td>
<td style="${TD}">${fmtDate(x.start)}${x.estimated ? " (ETA)" : ""}</td>
<td style="${TD}">${x.free} ngày</td>
<td style="${TD}">${fmtDate(x.deadline)}</td>
<td style="${TD};color:${color(left)};font-weight:600">${statusText(left)}</td>
</tr>`;
    })
    .join("");
  const docRows = docs
    .map((x) => `<tr>
<td style="${TD}"><a href="${url}/shipments/${x.s.id}">${esc(x.s.code)}</a></td>
<td style="${TD}">${esc(x.d.name)}</td>
<td style="${TD}">${fmtDate(x.d.expiresAt)}</td>
<td style="${TD};color:${color(x.left)};font-weight:600">${docExpiryText(x.left)}</td>
</tr>`)
    .join("");

  const ftHtml = items.length
    ? `<h3 style="font-size:15px;margin:16px 0 6px">Free time DEM/DET và lưu kho</h3>
<p>Các lô hàng nhập dưới đây đã quá hoặc sắp hết thời gian miễn phí (free time). Hãy sắp xếp lấy hàng / trả container rỗng sớm để tránh phí DEM/DET hoặc phí lưu kho.</p>
<table style="border-collapse:collapse;font-size:13px">
<thead><tr style="background:#f3f4f6;text-align:left">
<th style="${TH}">Mã lô</th><th style="${TH}">Giai đoạn</th><th style="${TH}">Ngày đến</th>
<th style="${TH}">Free time</th><th style="${TH}">Hạn cuối</th><th style="${TH}">Tình trạng</th>
</tr></thead><tbody>${ftRows}</tbody></table>`
    : "";
  const docHtml = docs.length
    ? `<h3 style="font-size:15px;margin:16px 0 6px">Chứng từ sắp hết hạn</h3>
<p>Các chứng từ dưới đây đã hết hạn hoặc còn ≤ ${opt.docWarnDays} ngày. Hãy xin cấp lại / gia hạn (ví dụ tu chỉnh L/C) trước khi dùng.</p>
<table style="border-collapse:collapse;font-size:13px">
<thead><tr style="background:#f3f4f6;text-align:left">
<th style="${TH}">Mã lô</th><th style="${TH}">Chứng từ</th><th style="${TH}">Ngày hết hạn</th><th style="${TH}">Tình trạng</th>
</tr></thead><tbody>${docRows}</tbody></table>`
    : "";

  const payRows = pays
    .map((x) => `<tr>
<td style="${TD}"><a href="${url}/shipments/${x.p.shipment.id}">${esc(x.p.shipment.code)}</a></td>
<td style="${TD}">${KIND_LABEL[x.p.kind]}</td>
<td style="${TD}">${esc([x.p.party, x.p.description, x.p.method].filter(Boolean).join(" · ") || "—")}</td>
<td style="${TD};text-align:right">${money(x.p.amount, x.p.currency)}</td>
<td style="${TD}">${fmtDate(x.p.dueDate)}</td>
<td style="${TD};color:${color(x.left ?? 0)};font-weight:600">${x.text}</td>
</tr>`)
    .join("");
  const payHtml = pays.length
    ? `<h3 style="font-size:15px;margin:16px 0 6px">Công nợ đến hạn</h3>
<p>Các khoản chưa thanh toán đã quá hạn hoặc còn ≤ ${opt.docWarnDays} ngày.</p>
<table style="border-collapse:collapse;font-size:13px">
<thead><tr style="background:#f3f4f6;text-align:left">
<th style="${TH}">Mã lô</th><th style="${TH}">Loại</th><th style="${TH}">Đối tượng / nội dung</th><th style="${TH}">Số tiền</th><th style="${TH}">Hạn</th><th style="${TH}">Tình trạng</th>
</tr></thead><tbody>${payRows}</tbody></table>`
    : "";

  const html = `<div style="font-family:Arial,sans-serif;font-size:14px;color:#1f2937">
<p>Chào bạn,</p>
${ftHtml}
${docHtml}
${payHtml}
<p style="margin-top:16px"><a href="${url}/dashboard">Mở bảng điều khiển</a></p>
<p style="color:#6b7280;font-size:12px">Số ngày free time lấy theo cài đặt của bạn (biển ${opt.freeSea} ngày, hàng không ${opt.freeAir} ngày) hoặc theo ghi chú "free time N" của từng lô. Hãy đối chiếu với thông báo hàng đến (A/N) và hợp đồng với hãng tàu.<br>
Tắt thư nhắc: bỏ chọn "Email nhắc mỗi sáng" trên bảng điều khiển.</p>
</div>`;

  const text = [
    ...(items.length ? ["Các lô hàng đã quá hoặc sắp hết free time:"] : []),
    ...items.map((x) => `- ${x.s.code}: ${x.phase}, hạn cuối ${fmtDate(x.deadline)}, ${statusText(x.left ?? 0).toLowerCase()}`),
    ...(docs.length ? ["", "Chứng từ sắp hết hạn:"] : []),
    ...docs.map((x) => `- ${x.s.code}: ${x.d.name}, hết hạn ${fmtDate(x.d.expiresAt)}, ${docExpiryText(x.left).toLowerCase()}`),
    ...(pays.length ? ["", "Công nợ đến hạn:"] : []),
    ...pays.map((x) => `- ${x.p.shipment.code}: ${KIND_LABEL[x.p.kind]} ${money(x.p.amount, x.p.currency)}${x.p.party ? " – " + x.p.party : ""}, hạn ${fmtDate(x.p.dueDate)}, ${x.text.toLowerCase()}`),
    "",
    `Bảng điều khiển: ${url}/dashboard`,
  ].join("\n");

  return { subject, html, text, count: items.length + docs.length + pays.length };
}

export async function sendMail(to: string, msg: { subject: string; html: string; text: string }) {
  const from = process.env.MAIL_FROM || process.env.SMTP_USER || "logistics-hub@localhost";
  return transport().sendMail({ from, to, ...msg });
}
