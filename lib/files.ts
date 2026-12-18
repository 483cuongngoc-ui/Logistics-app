/** Quy tắc file đính kèm: chỉ nhận vài định dạng chứng từ phổ biến, kiểm tra cả đuôi file lẫn chữ ký nhị phân. */
export const MAX_FILE = 3.5 * 1024 * 1024; // < giới hạn 4 MB của Server Action và ~4,5 MB của Vercel
export const USER_QUOTA = 50 * 1024 * 1024;
export const MAX_FILES_PER_SHIPMENT = 30;

const TYPES: Record<string, { mime: string; magic: (b: Uint8Array) => boolean; inline: boolean }> = {
  pdf: { mime: "application/pdf", magic: (b) => ascii(b, 0, "%PDF"), inline: true },
  png: { mime: "image/png", magic: (b) => b[0] === 0x89 && ascii(b, 1, "PNG"), inline: true },
  jpg: { mime: "image/jpeg", magic: (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff, inline: true },
  jpeg: { mime: "image/jpeg", magic: (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff, inline: true },
  webp: { mime: "image/webp", magic: (b) => ascii(b, 0, "RIFF") && ascii(b, 8, "WEBP"), inline: true },
  xlsx: { mime: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", magic: zip, inline: false },
  docx: { mime: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", magic: zip, inline: false },
};

export const ACCEPT = Object.keys(TYPES).map((e) => "." + e).join(",");

function ascii(b: Uint8Array, at: number, s: string) {
  for (let i = 0; i < s.length; i++) if (b[at + i] !== s.charCodeAt(i)) return false;
  return true;
}
function zip(b: Uint8Array) {
  return b[0] === 0x50 && b[1] === 0x4b && b[2] === 0x03 && b[3] === 0x04;
}

export const extOf = (name: string) => (name.toLowerCase().match(/\.([a-z0-9]+)$/)?.[1] ?? "");

/** Trả về mime nếu file hợp lệ, null nếu sai định dạng hoặc nội dung không khớp đuôi file. */
export function checkFile(name: string, bytes: Uint8Array): string | null {
  const t = TYPES[extOf(name)];
  if (!t || bytes.length < 8 || !t.magic(bytes)) return null;
  return t.mime;
}

export const canInline = (name: string) => TYPES[extOf(name)]?.inline ?? false;

/** Bỏ ký tự đường dẫn, ký tự điều khiển; giới hạn độ dài tên file. */
export function cleanName(name: string) {
  const base = name.split(/[\\/]/).pop() ?? "file";
  const clean = base.replace(/[\u0000-\u001f\u007f"<>|:*?]/g, "_").trim() || "file";
  if (clean.length <= 120) return clean;
  const ext = extOf(clean);
  return clean.slice(0, 115 - ext.length) + "…." + ext;
}

export const fmtSize = (n: number) =>
  n < 1024 ? `${n} B` : n < 1024 * 1024 ? `${(n / 1024).toFixed(0)} KB` : `${(n / 1024 / 1024).toFixed(1).replace(".", ",")} MB`;
