import nodemailer from "nodemailer";
import { prisma } from "./db";
import { fmtDate } from "./format";
import { freeTimeStatus } from "./demdet";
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

/** Dựng thư nhắc cho một người dùng; null nếu không có lô nào sắp hết hoặc đã quá free time. */
export async function buildAlert(email: string, today = new Date()) {
  const opt = await getSettings(email);
  const list = await prisma.shipment.findMany({ where: { userEmail: email } });
  const items = freeTimeStatus(list, opt, today).filter((x) => x.level !== "ok");
  if (items.length === 0) return null;

  const bad = items.filter((x) => x.level === "bad").length;
  const warn = items.length - bad;
  const url = baseUrl();
  const subject =
    `[Logistics Hub] ${bad ? `${bad} lô quá free time` : ""}${bad && warn ? ", " : ""}${warn ? `${warn} lô sắp hết free time` : ""}`;

  const rows = items
    .map((x) => {
      const left = x.left ?? 0;
      const status = statusText(left);
      const color = left < 0 ? "#b42318" : "#b54708";
      return `<tr>
<td style="padding:6px 8px;border-bottom:1px solid #eee"><a href="${url}/shipments/${x.s.id}">${esc(x.s.code)}</a></td>
<td style="padding:6px 8px;border-bottom:1px solid #eee">${esc(x.phase)}</td>
<td style="padding:6px 8px;border-bottom:1px solid #eee">${fmtDate(x.start)}${x.estimated ? " (ETA)" : ""}</td>
<td style="padding:6px 8px;border-bottom:1px solid #eee">${x.free} ngày</td>
<td style="padding:6px 8px;border-bottom:1px solid #eee">${fmtDate(x.deadline)}</td>
<td style="padding:6px 8px;border-bottom:1px solid #eee;color:${color};font-weight:600">${status}</td>
</tr>`;
    })
    .join("");

  const html = `<div style="font-family:Arial,sans-serif;font-size:14px;color:#1f2937">
<p>Chào bạn,</p>
<p>Các lô hàng nhập dưới đây đã quá hoặc sắp hết thời gian miễn phí (free time). Hãy sắp xếp lấy hàng / trả container rỗng sớm để tránh phí DEM/DET hoặc phí lưu kho.</p>
<table style="border-collapse:collapse;font-size:13px">
<thead><tr style="background:#f3f4f6;text-align:left">
<th style="padding:6px 8px">Mã lô</th><th style="padding:6px 8px">Giai đoạn</th><th style="padding:6px 8px">Ngày đến</th>
<th style="padding:6px 8px">Free time</th><th style="padding:6px 8px">Hạn cuối</th><th style="padding:6px 8px">Tình trạng</th>
</tr></thead><tbody>${rows}</tbody></table>
<p><a href="${url}/dashboard#demdet">Mở bảng điều khiển</a></p>
<p style="color:#6b7280;font-size:12px">Số ngày free time lấy theo cài đặt của bạn (biển ${opt.freeSea} ngày, hàng không ${opt.freeAir} ngày) hoặc theo ghi chú "free time N" của từng lô. Hãy đối chiếu với thông báo hàng đến (A/N) và hợp đồng với hãng tàu.<br>
Tắt thư nhắc: bỏ chọn "Email nhắc mỗi sáng" trên bảng điều khiển.</p>
</div>`;

  const text = [
    "Các lô hàng đã quá hoặc sắp hết free time:",
    ...items.map((x) => `- ${x.s.code}: ${x.phase}, hạn cuối ${fmtDate(x.deadline)}, ${statusText(x.left ?? 0).toLowerCase()}`),
    "",
    `Bảng điều khiển: ${url}/dashboard#demdet`,
  ].join("\n");

  return { subject, html, text, count: items.length };
}

export async function sendMail(to: string, msg: { subject: string; html: string; text: string }) {
  const from = process.env.MAIL_FROM || process.env.SMTP_USER || "logistics-hub@localhost";
  return transport().sendMail({ from, to, ...msg });
}
