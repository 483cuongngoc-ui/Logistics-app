import { cookies, headers } from "next/headers";
import { isLang, mkL, type Lang } from "./i18n";

export const LANG_COOKIE = "lang";

/**
 * Ngôn ngữ của người xem: theo cookie đã chọn; nếu chưa chọn thì tiếng Việt.
 * detect = true (trang công khai cho khách nước ngoài): chưa chọn thì đoán theo trình duyệt.
 */
export async function getLang(detect = false): Promise<Lang> {
  const c = (await cookies()).get(LANG_COOKIE)?.value;
  if (isLang(c)) return c;
  if (detect) {
    const al = (await headers()).get("accept-language") ?? "";
    const first = al.split(",")[0]?.trim().toLowerCase() ?? "";
    if (first && !first.startsWith("vi")) return "en";
  }
  return "vi";
}

export async function getL(detect = false) {
  const lang = await getLang(detect);
  return { lang, L: mkL(lang) };
}
