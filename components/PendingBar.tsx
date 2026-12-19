"use client";
import { useEffect, useRef, useState } from "react";
import { usePathname, useSearchParams } from "next/navigation";

// Thanh tiến trình mỏng ở đầu trang: hiện ngay khi bấm link hoặc gửi form,
// tắt khi trang mới đã hiển thị hoặc nội dung đã cập nhật.
export default function PendingBar() {
  const [on, setOn] = useState(false);
  const pathname = usePathname();
  const search = useSearchParams();
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const obs = useRef<MutationObserver | null>(null);

  const stop = () => {
    setOn(false);
    if (timer.current) clearTimeout(timer.current);
    obs.current?.disconnect();
    document.querySelectorAll("form[data-busy]").forEach((f) => f.removeAttribute("data-busy"));
  };

  const start = (watchDom: boolean) => {
    setOn(true);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(stop, 15000);
    if (watchDom) {
      obs.current?.disconnect();
      const main = document.querySelector("main");
      if (main) {
        obs.current = new MutationObserver(() => setTimeout(stop, 50));
        obs.current.observe(main, { childList: true, subtree: true, characterData: true });
      }
    }
  };

  useEffect(() => { stop(); }, [pathname, search]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = (e.target as Element | null)?.closest?.("a");
      if (!a || a.target === "_blank" || a.hasAttribute("download")) return;
      const href = a.getAttribute("href");
      if (!href || href.startsWith("#") || href.startsWith("mailto:") || href.startsWith("tel:")) return;
      const url = new URL(a.href, location.href);
      if (url.origin !== location.origin || url.pathname.startsWith("/api/")) return;
      if (url.pathname === location.pathname && url.search === location.search) return;
      start(false);
    };
    const onSubmit = (e: SubmitEvent) => {
      const f = e.target as HTMLFormElement;
      if (e.defaultPrevented || f.target === "_blank") return;
      const act = f.getAttribute("action") ?? "";
      if (act.startsWith("/api/")) return; // tải file
      f.setAttribute("data-busy", "1");
      start(true);
    };
    document.addEventListener("click", onClick, true);
    document.addEventListener("submit", onSubmit);
    return () => {
      document.removeEventListener("click", onClick, true);
      document.removeEventListener("submit", onSubmit);
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  return <div className={"pending-bar" + (on ? " on" : "")} aria-hidden="true" />;
}
