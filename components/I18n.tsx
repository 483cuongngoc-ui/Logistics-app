"use client";
import { createContext, useContext } from "react";
import { mkL, type Lang } from "@/lib/i18n";

const Ctx = createContext<Lang>("vi");

export function LangProvider({ lang, children }: { lang: Lang; children: React.ReactNode }) {
  return <Ctx.Provider value={lang}>{children}</Ctx.Provider>;
}

export function useLang() {
  const lang = useContext(Ctx);
  return { lang, L: mkL(lang) };
}
