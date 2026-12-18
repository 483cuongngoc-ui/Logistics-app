"use server";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { prisma } from "./db";
import { isLang } from "./i18n";
import { LANG_COOKIE } from "./i18n-server";

/** Đổi ngôn ngữ giao diện; lưu vào cookie và (nếu đã đăng nhập) vào cài đặt để email nhắc dùng cùng ngôn ngữ. */
export async function setLang(f: FormData) {
  const lang = String(f.get("lang") ?? "");
  const back = String(f.get("back") ?? "/");
  if (isLang(lang)) {
    (await cookies()).set(LANG_COOKIE, lang, { path: "/", maxAge: 60 * 60 * 24 * 365, sameSite: "lax", httpOnly: false });
    const email = (await auth())?.user?.email?.toLowerCase();
    if (email) await prisma.userSetting.upsert({ where: { email }, create: { email, lang }, update: { lang } }).catch(() => {});
  }
  redirect(back.startsWith("/") && !back.startsWith("//") ? back : "/");
}
