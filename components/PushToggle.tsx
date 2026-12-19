"use client";
import { useEffect, useState } from "react";
import { useLang } from "./I18n";

const b64 = (s: string) => { const p = "=".repeat((4 - (s.length % 4)) % 4); const raw = atob((s + p).replace(/-/g, "+").replace(/_/g, "/")); return Uint8Array.from(raw, (c) => c.charCodeAt(0)); };

/** Bật/tắt thông báo đẩy trên thiết bị đang dùng. iPhone: phải mở từ biểu tượng trên màn hình chính. */
export default function PushToggle() {
  const { L, lang } = useLang();
  const [state, setState] = useState<"loading" | "unsupported" | "ios-browser" | "denied" | "off" | "on">("loading");
  const [msg, setMsg] = useState("");
  useEffect(() => {
    (async () => {
      const standalone = window.matchMedia("(display-mode: standalone)").matches || (navigator as unknown as { standalone?: boolean }).standalone;
      const ios = /iPhone|iPad|iPod/.test(navigator.userAgent);
      if (!("serviceWorker" in navigator) || !("PushManager" in window)) return setState(ios && !standalone ? "ios-browser" : "unsupported");
      if (Notification.permission === "denied") return setState("denied");
      const reg = await navigator.serviceWorker.register("/sw.js");
      const sub = await reg.pushManager.getSubscription();
      setState(sub ? "on" : "off");
    })().catch(() => setState("unsupported"));
  }, []);
  async function enable() {
    setMsg("");
    try {
      const { publicKey } = await (await fetch("/api/push")).json();
      if (!publicKey) return setMsg(L("Máy chủ chưa sẵn sàng gửi thông báo.", "The server cannot send notifications yet."));
      const perm = await Notification.requestPermission();
      if (perm !== "granted") return setState(perm === "denied" ? "denied" : "off");
      const reg = await navigator.serviceWorker.register("/sw.js");
      await navigator.serviceWorker.ready;
      const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64(publicKey) });
      const r = await fetch("/api/push", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(sub) });
      if (!r.ok) throw new Error(String(r.status));
      setState("on");
      setMsg(L("Đã bật thông báo trên thiết bị này.", "Notifications enabled on this device."));
    } catch (e) {
      setMsg(L("Không bật được thông báo: ", "Could not enable notifications: ") + (e instanceof Error ? e.message : ""));
    }
  }
  async function disable() {
    const reg = await navigator.serviceWorker.getRegistration("/sw.js");
    const sub = await reg?.pushManager.getSubscription();
    if (sub) { await fetch("/api/push", { method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ endpoint: sub.endpoint }) }); await sub.unsubscribe(); }
    setState("off");
    setMsg(L("Đã tắt thông báo trên thiết bị này.", "Notifications turned off on this device."));
  }
  async function test() {
    const r = await (await fetch(`/api/push?lang=${lang}`, { method: "PUT" })).json();
    setMsg(r.sent ? L("Đã gửi thông báo thử. Nếu không thấy, kiểm tra Cài đặt iPhone → Thông báo → Logistics Hub.", "Test sent. If you don't see it, check iPhone Settings → Notifications → Logistics Hub.") : L("Chưa có thiết bị nào nhận.", "No device received it."));
  }
  return (
    <div>
      {state === "loading" && <p className="small muted">…</p>}
      {state === "ios-browser" && <p className="note small">{L("Trên iPhone, hãy mở web bằng biểu tượng Logistics Hub trên màn hình chính (không mở trong Safari), rồi vào lại trang này để bật thông báo. Cần iOS 16.4 trở lên.", "On iPhone, open the app from the Logistics Hub icon on your home screen (not in Safari), then come back here. Requires iOS 16.4+.")}</p>}
      {state === "unsupported" && <p className="small muted">{L("Trình duyệt này không hỗ trợ thông báo đẩy.", "This browser does not support push notifications.")}</p>}
      {state === "denied" && <p className="small"><span className="badge warn" style={{ whiteSpace: "normal" }}>{L("Thông báo đang bị chặn. Mở Cài đặt của máy → Thông báo → Logistics Hub → cho phép.", "Notifications are blocked. Open device Settings → Notifications → Logistics Hub → allow.")}</span></p>}
      {state === "off" && <button type="button" className="btn" onClick={enable}>{L("Bật thông báo trên thiết bị này", "Enable on this device")}</button>}
      {state === "on" && (
        <div className="inline">
          <span className="badge ok">{L("Đang bật trên thiết bị này", "On for this device")}</span>
          <button type="button" className="btn ghost sm" onClick={test}>{L("Gửi thử", "Send test")}</button>
          <button type="button" className="btn ghost sm" onClick={disable}>{L("Tắt", "Turn off")}</button>
        </div>
      )}
      {msg && <p className="small" role="status">{msg}</p>}
    </div>
  );
}
