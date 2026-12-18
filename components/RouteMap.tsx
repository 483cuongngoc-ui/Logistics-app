"use client";
import "leaflet/dist/leaflet.css";
import { useEffect, useMemo, useRef, useState } from "react";
import type { Map as LMap, LayerGroup } from "leaflet";
import { useLang } from "./I18n";

export type MapPoint = { code: string; name: string; lat: number; lon: number };
export type MapItem = { id: string; code: string; mode: "SEA" | "AIR"; direction: string; done: boolean; from: MapPoint; to: MapPoint };

const SEA = "#1f6fb2";
const AIR = "#e07b17";

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

// Đặt kinh độ trong khoảng [-30, 330) để châu Mỹ nằm bên phải Thái Bình Dương (nhìn từ Việt Nam),
// tuyến châu Á – Mỹ đi qua Thái Bình Dương thay vì vòng qua châu Âu.
const lonN = (lon: number) => (lon < -30 ? lon + 360 : lon);

/** Đường cong nhẹ giữa hai điểm (Bezier bậc 2) để các tuyến trùng nhau dễ phân biệt. */
function arc(a: [number, number], b: [number, number], bend = 0.18): [number, number][] {
  const [y1, x1] = a, [y2, x2] = b;
  const mx = (x1 + x2) / 2, my = (y1 + y2) / 2;
  const cx = mx - (y2 - y1) * bend, cy = my + (x2 - x1) * bend;
  const out: [number, number][] = [];
  for (let i = 0; i <= 32; i++) {
    const t = i / 32, u = 1 - t;
    out.push([u * u * y1 + 2 * u * t * cy + t * t * y2, u * u * x1 + 2 * u * t * cx + t * t * x2]);
  }
  return out;
}

export default function RouteMap({ items, height = 420, filters = true }: { items: MapItem[]; height?: number; filters?: boolean }) {
  const { L: T } = useLang();
  const box = useRef<HTMLDivElement>(null);
  const map = useRef<LMap | null>(null);
  const layer = useRef<LayerGroup | null>(null);
  const [ready, setReady] = useState(false);
  const [mode, setMode] = useState("");
  const [dir, setDir] = useState("");
  const [state, setState] = useState("");

  const shown = useMemo(
    () => items.filter((i) => (!mode || i.mode === mode) && (!dir || i.direction === dir) && (!state || (state === "done") === i.done)),
    [items, mode, dir, state],
  );

  useEffect(() => {
    let alive = true;
    (async () => {
      const L = (await import("leaflet")).default;
      if (!alive || !box.current || map.current) return;
      const m = L.map(box.current, { worldCopyJump: false, minZoom: 1, scrollWheelZoom: false, zoomAnimation: false, fadeAnimation: false, markerZoomAnimation: false }).setView([20, 110], 2);
      L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
        maxZoom: 12,
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
      }).addTo(m);
      map.current = m;
      layer.current = L.layerGroup().addTo(m);
      setReady(true);
    })();
    return () => {
      alive = false;
      map.current?.stop();
      map.current?.off();
      map.current?.remove();
      map.current = null;
    };
  }, []);

  useEffect(() => {
    if (!ready || !map.current || !layer.current) return;
    (async () => {
      const L = (await import("leaflet")).default;
      const g = layer.current!;
      g.clearLayers();

      // Gom theo tuyến (điểm đi → điểm đến, phương thức) và theo điểm
      const routes = new Map<string, { a: MapPoint; b: MapPoint; mode: string; list: MapItem[] }>();
      const points = new Map<string, { p: MapPoint; list: MapItem[] }>();
      for (const i of shown) {
        const k = `${i.from.code}>${i.to.code}>${i.mode}`;
        if (!routes.has(k)) routes.set(k, { a: i.from, b: i.to, mode: i.mode, list: [] });
        routes.get(k)!.list.push(i);
        for (const p of [i.from, i.to]) {
          if (!points.has(p.code)) points.set(p.code, { p, list: [] });
          const e = points.get(p.code)!;
          if (!e.list.includes(i)) e.list.push(i);
        }
      }
      const links = (list: MapItem[]) =>
        list.slice(0, 12).map((i) => `<a href="/shipments/${encodeURIComponent(i.id)}">${esc(i.code)}</a>`).join(", ") + (list.length > 12 ? ` … (+${list.length - 12})` : "");

      const bounds: [number, number][] = [];
      for (const r of routes.values()) {
        const a: [number, number] = [r.a.lat, lonN(r.a.lon)], b: [number, number] = [r.b.lat, lonN(r.b.lon)];
        const air = r.mode === "AIR";
        L.polyline(arc(a, b, air ? -0.18 : 0.18), { color: air ? AIR : SEA, weight: Math.min(2 + r.list.length, 7), opacity: 0.75, dashArray: air ? "6 6" : undefined })
          .bindPopup(`<b>${esc(r.a.name)} → ${esc(r.b.name)}</b><br>${air ? T("✈️ Hàng không", "✈️ Air") : T("🚢 Đường biển", "🚢 Sea")} · ${r.list.length} ${T("lô", "shipment(s)")}<br>${links(r.list)}`)
          .addTo(g);
      }
      for (const { p, list } of points.values()) {
        const ll: [number, number] = [p.lat, lonN(p.lon)];
        bounds.push(ll);
        L.circleMarker(ll, { radius: 5 + Math.min(list.length, 6), color: "#123a5e", weight: 2, fillColor: "#fff", fillOpacity: 1 })
          .bindTooltip(`${esc(p.name)} (${esc(p.code)})`)
          .bindPopup(`<b>${esc(p.name)}</b> (${esc(p.code)})<br>${list.length} ${T("lô", "shipment(s)")}: ${links(list)}`)
          .addTo(g);
      }
      if (bounds.length === 1) map.current!.setView(bounds[0], 5);
      else if (bounds.length > 1) map.current!.fitBounds(bounds, { padding: [30, 30], maxZoom: 6 });
    })();
  }, [ready, shown]);

  return (
    <div>
      {filters && (
        <div className="inline map-filters">
          <select value={mode} onChange={(e) => setMode(e.target.value)} aria-label={T("Phương thức", "Mode")}>
            <option value="">{T("Mọi phương thức", "All modes")}</option><option value="SEA">{T("🚢 Đường biển", "🚢 Sea")}</option><option value="AIR">{T("✈️ Hàng không", "✈️ Air")}</option>
          </select>
          <select value={dir} onChange={(e) => setDir(e.target.value)} aria-label={T("Chiều hàng", "Direction")}>
            <option value="">{T("Nhập và xuất", "Import & export")}</option><option value="IMPORT">{T("Nhập khẩu", "Import")}</option><option value="EXPORT">{T("Xuất khẩu", "Export")}</option>
          </select>
          <select value={state} onChange={(e) => setState(e.target.value)} aria-label={T("Trạng thái", "Status")}>
            <option value="">{T("Mọi trạng thái", "All statuses")}</option><option value="open">{T("Đang xử lý", "In progress")}</option><option value="done">{T("Hoàn tất", "Completed")}</option>
          </select>
          <span className="small muted">
            {shown.length} {T("lô", "shipment(s)")} · <span style={{ color: SEA }}>━ {T("biển", "sea")}</span> · <span style={{ color: AIR }}>┅ {T("hàng không", "air")}</span>
          </span>
        </div>
      )}
      <div ref={box} className="routemap" style={{ height }} role="region" aria-label={T("Bản đồ tuyến vận chuyển", "Route map")} />
    </div>
  );
}
