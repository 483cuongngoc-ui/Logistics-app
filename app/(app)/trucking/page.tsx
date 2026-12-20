import { prisma } from "@/lib/db";
import { requireOwner } from "@/lib/session";
import { getL } from "@/lib/i18n-server";
import { CONTAINER_TYPES } from "@/lib/cargo";
import { slotsOfType, tripStatus } from "@/lib/trucking";
import TruckMap, { type TruckPin } from "@/components/TruckMap";
import { assignTrip, deleteTrip, deleteTruck, runAutoAssign, saveTrip, saveTruck, setTripStatus, setTruckLocation, setTruckStatus } from "./actions";

export default async function TruckingPage({ searchParams }: { searchParams: Promise<{ msg?: string }> }) {
  const email = await requireOwner();
  const { L, lang } = await getL();
  const { msg = "" } = await searchParams;
  const [trucks, trips, ships] = await Promise.all([
    prisma.truck.findMany({ where: { userEmail: email }, orderBy: { plate: "asc" }, take: 500 }),
    prisma.trip.findMany({ where: { userEmail: email }, orderBy: [{ plannedAt: "asc" }, { createdAt: "desc" }], take: 500, include: { truck: { select: { plate: true } } } }),
    prisma.shipment.findMany({ where: { userEmail: email }, orderBy: { createdAt: "desc" }, select: { id: true, code: true }, take: 200 }),
  ]);
  const busy = new Set(trips.filter((t) => t.status === "ENROUTE" && t.truckId).map((t) => t.truckId!));
  const pins: TruckPin[] = trucks.filter((t) => t.lat != null && t.lon != null).map((t) => ({
    id: t.id, plate: t.plate, lat: t.lat!, lon: t.lon!, driver: [t.driverName, t.driverPhone].filter(Boolean).join(" · "),
    busy: busy.has(t.id), note: t.locNote, at: t.locAt ? t.locAt.toLocaleString(lang === "en" ? "en-US" : "vi-VN", { timeZone: "Asia/Ho_Chi_Minh" }) : "",
  }));
  const auto = msg.match(/^auto-(\d+)-(\d+)$/);
  const note = auto ? { cls: Number(auto[2]) ? "warn" : "ok", text: L(`Đã ghép ${auto[1]} chuyến; ${auto[2]} chuyến chưa ghép được (thiếu xe, tải trọng hoặc chỗ).`, `Assigned ${auto[1]} trip(s); ${auto[2]} could not be assigned (no free truck, payload or slots).`) }
    : ({
      truck: { cls: "ok", text: L("Đã lưu xe.", "Truck saved.") }, "trip-saved": { cls: "ok", text: L("Đã thêm chuyến.", "Trip added.") },
      saved: { cls: "ok", text: L("Đã cập nhật.", "Updated.") }, deleted: { cls: "ok", text: L("Đã xóa.", "Deleted.") },
      plate: { cls: "bad", text: L("Cần nhập biển số.", "License plate is required.") },
      trip: { cls: "bad", text: L("Cần container (hoặc lô), điểm lấy và điểm giao.", "Container (or shipment), pickup and drop-off are required.") },
      loc: { cls: "bad", text: L("Vị trí không hợp lệ: nhập 'vĩ độ, kinh độ' (VD 10.76, 106.79) hoặc mã cảng như VNCLI.", "Invalid location: use 'lat, lon' (e.g. 10.76, 106.79) or a port code like VNCLI.") },
      max: { cls: "bad", text: L("Đã đạt giới hạn số bản ghi.", "Record limit reached.") },
    } as Record<string, { cls: string; text: string }>)[msg] ?? null;
  const unassigned = trips.filter((t) => !t.truckId && (t.status === "PLANNED" || t.status === "ENROUTE")).length;

  return (
    <>
      <div className="page-head">
        <div>
          <h1>{L("Xe tải & chuyến container", "Trucks & container trips")}</h1>
          <p className="muted">{L("Quản lý xe, tài xế, vị trí xe và tự động ghép container vào xe theo tải trọng, số chỗ 20ft, ngày chạy và điểm lấy hàng. Vị trí xe do bạn nhập tay (chưa nối GPS).", "Manage trucks, drivers and truck positions, and auto-assign containers by payload, 20ft slots, run date and pickup point. Positions are entered manually (no GPS link yet).")}</p>
        </div>
      </div>
      {note && <p><span className={`badge ${note.cls}`} role="status">{note.text}</span></p>}

      <div className="card" style={{ marginBottom: 16 }}>
        <h2 style={{ marginTop: 0 }}>{L("Bản đồ xe", "Truck map")}</h2>
        {pins.length === 0 ? <p className="muted">{L("Chưa có xe nào có vị trí. Nhập vị trí ở bảng xe bên dưới.", "No truck has a position yet. Enter one in the table below.")}</p> : <TruckMap pins={pins} />}
        <p className="small muted">🟢 {L("đang chạy", "en route")} · ⚪ {L("rảnh", "idle")}</p>
      </div>

      <div className="grid g2" style={{ alignItems: "start", marginBottom: 16 }}>
        <div className="card">
          <h2 style={{ marginTop: 0 }}>{L("Thêm / sửa xe", "Add / update truck")}</h2>
          <form action={saveTruck} className="f">
            <div className="fields">
              <label>{L("Biển số", "Plate")}<input name="plate" required placeholder="51C-123.45" /></label>
              <label>{L("Tải trọng (kg)", "Payload (kg)")}<input name="capacityKg" type="number" min="0" step="any" defaultValue={28000} /></label>
              <label>{L("Số chỗ 20ft", "20ft slots")}
                <select name="slots" defaultValue="2"><option value="1">1 ({L("1×20'", "1×20'")})</option><option value="2">2 ({L("1×40' hoặc 2×20'", "1×40' or 2×20'")})</option></select>
              </label>
              <label>{L("Tài xế", "Driver")}<input name="driverName" /></label>
              <label>{L("Điện thoại tài xế", "Driver phone")}<input name="driverPhone" type="tel" /></label>
            </div>
            <button className="btn" type="submit">{L("Lưu xe", "Save truck")}</button>
          </form>
        </div>
        <div className="card">
          <h2 style={{ marginTop: 0 }}>{L("Thêm chuyến (container cần kéo)", "Add trip (container to haul)")}</h2>
          <form action={saveTrip} className="f">
            <div className="fields">
              <label>{L("Lô hàng (tùy chọn)", "Shipment (optional)")}
                <select name="shipmentId" defaultValue=""><option value="">—</option>{ships.map((s) => <option key={s.id} value={s.id}>{s.code}</option>)}</select>
              </label>
              <label>{L("Số container", "Container no.")}<input name="containerNo" placeholder="MSCU1234565" /></label>
              <label>{L("Loại", "Type")}<select name="containerType" defaultValue="40HC">{CONTAINER_TYPES.map((t) => <option key={t}>{t}</option>)}</select></label>
              <label>{L("Khối lượng cả bì (kg)", "Gross weight (kg)")}<input name="weightKg" type="number" min="0" step="any" /></label>
              <label>{L("Điểm lấy", "Pickup")}<input name="pickup" required placeholder="Cát Lái (VNCLI)" /></label>
              <label>{L("Điểm giao", "Drop-off")}<input name="dropoff" required placeholder="KCN Sóng Thần" /></label>
              <label>{L("Ngày chạy", "Run date")}<input name="plannedAt" type="date" /></label>
              <label className="wide">{L("Ghi chú", "Notes")}<input name="note" /></label>
            </div>
            <button className="btn" type="submit">{L("Thêm chuyến", "Add trip")}</button>
          </form>
        </div>
      </div>

      <div className="card" style={{ marginBottom: 16 }}>
        <h2 style={{ marginTop: 0 }}>{L("Đội xe", "Fleet")} ({trucks.length})</h2>
        {trucks.length === 0 ? <p className="muted">{L("Chưa có xe.", "No trucks yet.")}</p> : (
          <div style={{ overflowX: "auto" }}>
            <table className="t">
              <thead><tr><th>{L("Biển số", "Plate")}</th><th>{L("Tài xế", "Driver")}</th><th className="num">{L("Tải (kg)", "Payload")}</th><th className="num">{L("Chỗ", "Slots")}</th><th>{L("Trạng thái", "Status")}</th><th>{L("Vị trí (nhập tay)", "Position (manual)")}</th><th /></tr></thead>
              <tbody>
                {trucks.map((t) => (
                  <tr key={t.id}>
                    <td><b>{t.plate}</b></td>
                    <td className="small">{[t.driverName, t.driverPhone].filter(Boolean).join(" · ") || "—"}</td>
                    <td className="num">{t.capacityKg.toLocaleString(lang === "en" ? "en-US" : "vi-VN")}</td>
                    <td className="num">{t.slots}</td>
                    <td>
                      <form action={setTruckStatus.bind(null, t.id, t.status === "OFF" ? "AVAILABLE" : "OFF")}>
                        <button className={`badge ${t.status === "OFF" ? "bad" : busy.has(t.id) ? "ok" : ""}`} type="submit" title={L("Bấm để đổi nghỉ / sẵn sàng", "Click to toggle off / available")}>
                          {t.status === "OFF" ? L("Nghỉ", "Off") : busy.has(t.id) ? L("Đang chạy", "En route") : L("Sẵn sàng", "Available")}
                        </button>
                      </form>
                    </td>
                    <td>
                      <form action={setTruckLocation} className="inline">
                        <input type="hidden" name="id" value={t.id} />
                        <input name="loc" defaultValue={t.locNote} placeholder="10.76, 106.79 / VNCLI" aria-label={L("Vị trí", "Position")} />
                        <button className="btn ghost sm" type="submit">{L("Lưu", "Save")}</button>
                      </form>
                    </td>
                    <td><form action={deleteTruck.bind(null, t.id)}><button className="btn ghost sm" type="submit">{L("Xóa", "Delete")}</button></form></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className="card">
        <div className="inline" style={{ justifyContent: "space-between", alignItems: "center", flexWrap: "wrap" }}>
          <h2 style={{ margin: 0 }}>{L("Chuyến container", "Container trips")} ({trips.length}) · {L("chưa có xe", "unassigned")}: {unassigned}</h2>
          <form action={runAutoAssign}><button className="btn" type="submit" disabled={!unassigned || !trucks.length}>⚙️ {L("Tự động ghép xe", "Auto-assign trucks")}</button></form>
        </div>
        {trips.length === 0 ? <p className="muted">{L("Chưa có chuyến.", "No trips yet.")}</p> : (
          <div style={{ overflowX: "auto", marginTop: 12 }}>
            <table className="t">
              <thead><tr><th>{L("Ngày", "Date")}</th><th>Container</th><th className="num">kg</th><th>{L("Tuyến", "Route")}</th><th>{L("Xe", "Truck")}</th><th>{L("Trạng thái", "Status")}</th><th /></tr></thead>
              <tbody>
                {trips.map((t) => (
                  <tr key={t.id}>
                    <td className="small">{t.plannedAt ? t.plannedAt.toISOString().slice(0, 10) : "—"}</td>
                    <td><b>{t.containerNo || "—"}</b> <span className="small muted">{t.containerType} · {slotsOfType(t.containerType)}×20'</span>{t.shipmentCode && <div className="small muted">{t.shipmentCode}</div>}</td>
                    <td className="num">{t.weightKg.toLocaleString(lang === "en" ? "en-US" : "vi-VN")}</td>
                    <td className="small">{t.pickup} → {t.dropoff}</td>
                    <td>
                      <form action={assignTrip} className="inline">
                        <input type="hidden" name="tripId" value={t.id} />
                        <select name="truckId" defaultValue={t.truckId ?? ""} aria-label={L("Xe", "Truck")}>
                          <option value="">— {L("chưa gán", "unassigned")} —</option>
                          {trucks.map((k) => <option key={k.id} value={k.id}>{k.plate}</option>)}
                        </select>
                        <button className="btn ghost sm" type="submit">{L("Gán", "Set")}</button>
                      </form>
                    </td>
                    <td>
                      <span className={`badge ${t.status === "DONE" ? "ok" : t.status === "CANCELLED" ? "bad" : t.status === "ENROUTE" ? "warn" : ""}`}>{tripStatus(t.status, lang)}</span>
                      <div className="inline" style={{ marginTop: 4 }}>
                        {t.status === "PLANNED" && <form action={setTripStatus.bind(null, t.id, "ENROUTE")}><button className="btn ghost sm" type="submit" disabled={!t.truckId}>▶</button></form>}
                        {t.status === "ENROUTE" && <form action={setTripStatus.bind(null, t.id, "DONE")}><button className="btn ghost sm" type="submit">✔</button></form>}
                        {(t.status === "PLANNED" || t.status === "ENROUTE") && <form action={setTripStatus.bind(null, t.id, "CANCELLED")}><button className="btn ghost sm" type="submit">✖</button></form>}
                      </div>
                    </td>
                    <td><form action={deleteTrip.bind(null, t.id)}><button className="btn ghost sm" type="submit">{L("Xóa", "Delete")}</button></form></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </>
  );
}
