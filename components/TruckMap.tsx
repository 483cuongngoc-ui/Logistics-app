"use client";
import "leaflet/dist/leaflet.css";
import { useEffect, useRef } from "react";
import type { Map as LMap } from "leaflet";
import { useLang } from "./I18n";

export type TruckPin = { id: string; plate: string; lat: number; lon: number; driver: string; busy: boolean; note: string; at: string };

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

/** Bản đồ vị trí xe (nhập tay). Xanh = đang có chuyến chạy, xám = rảnh. */
export default function TruckMap({ pins, height = 380 }: { pins: TruckPin[]; height?: number }) {
  const { L: T } = useLang();
  const box = useRef<HTMLDivElement>(null);
  const map = useRef<LMap | null>(null);

  useEffect(() => {
    let alive = true;
    (async () => {
      const L = (await import("leaflet")).default;
      if (!alive || !box.current || map.current) return;
      const m = L.map(box.current, { minZoom: 2, scrollWheelZoom: false, zoomAnimation: false, fadeAnimation: false, markerZoomAnimation: false }).setView([14, 108], 5);
      L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", { maxZoom: 14, attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>' }).addTo(m);
      map.current = m;
      const pts: [number, number][] = [];
      for (const p of pins) {
        const ll: [number, number] = [p.lat, p.lon];
        pts.push(ll);
        L.circleMarker(ll, { radius: 9, color: "#123a5e", weight: 2, fillColor: p.busy ? "#1f9d55" : "#94a3b8", fillOpacity: 0.95 })
          .bindTooltip(esc(p.plate))
          .bindPopup(`<b>${esc(p.plate)}</b> · ${p.busy ? T("đang chạy", "en route") : T("rảnh", "idle")}<br>${esc(p.driver) || "—"}<br>${esc(p.note)}${p.at ? `<br><small>${esc(p.at)}</small>` : ""}`)
          .addTo(m);
      }
      if (pts.length === 1) m.setView(pts[0], 9);
      else if (pts.length > 1) m.fitBounds(pts, { padding: [30, 30], maxZoom: 9 });
    })();
    return () => { alive = false; map.current?.stop(); map.current?.off(); map.current?.remove(); map.current = null; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pins]);

  return <div ref={box} style={{ height, borderRadius: 8, border: "1px solid var(--line, #e2e8f0)" }} role="region" aria-label={T("Bản đồ xe", "Truck map")} />;
}
