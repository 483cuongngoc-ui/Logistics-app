import { cache } from "react";
import { prisma } from "./db";
import { isLang, type Lang } from "./i18n";

export const DEFAULT_SETTINGS = { freeSea: 7, freeAir: 2, warnDays: 2, docWarnDays: 7, emailAlerts: false, lang: "vi" as Lang };
export type Settings = typeof DEFAULT_SETTINGS;

export const getSettings = cache(async (email: string): Promise<Settings> => {
  const s = await prisma.userSetting.findUnique({ where: { email } });
  return s
    ? { freeSea: s.freeSea, freeAir: s.freeAir, warnDays: s.warnDays, docWarnDays: s.docWarnDays, emailAlerts: s.emailAlerts, lang: isLang(s.lang) ? s.lang : "vi" }
    : DEFAULT_SETTINGS;
});

/** Máy chủ đã cấu hình gửi email chưa (biến môi trường SMTP). */
export const mailConfigured = () =>
  process.env.MAIL_TRANSPORT === "json" || Boolean(process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS);
