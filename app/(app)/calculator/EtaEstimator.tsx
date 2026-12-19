"use client";

import { useMemo, useState } from "react";
import { useLang } from "@/components/I18n";
import { locale } from "@/lib/i18n";
import { DEFAULTS, estimate, latestStart, routeKey, toDate, iso, daysBetween, type EtaInput, type Mode, type Region, type Risk, type RouteStat } from "@/lib/eta";

export type EtaInit = { mode?: Mode; from?: string; to?: string; etd?: string; direction?: string };

const todayIso = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};
const num = (s: string) => { const x = parseFloat(String(s).replace(",", ".")); return Number.isFinite(x) ? x : 0; };

export default function EtaEstimator({ history, init, hasSample }: { history: RouteStat[]; init: EtaInit; hasSample: boolean }) {
  const { L, lang } = useLang();
  const mode0: Mode = init.mode === "AIR" ? "AIR" : "SEA";
  const [mode, setMode] = useState<Mode>(mode0);
  const [from, setFrom] = useState(init.from ?? "");
  const [to, setTo] = useState(init.to ?? "");
  const [etdKnown, setEtdKnown] = useState(!!init.etd);
  const [start, setStart] = useState(init.etd || todayIso());
  const [required, setRequired] = useState("");
  const d0 = DEFAULTS[mode0];
  const [v, setV] = useState({
    originDays: String(d0.originDays), freqDays: String(d0.freqDays), transitDays: String(d0.transitDays), transship: "0",
    destDays: String(d0.destDays), congestionPct: String(d0.congestionPct), extraDays: "0",
  });
  const [risk, setRisk] = useState<Risk>("mid");
  const [rollover, setRollover] = useState(false);
  const [workSat, setWorkSat] = useState(false);
  const imp = init.direction === "IMPORT";
  const [originRegion, setOriginRegion] = useState<Region>(imp ? "CN" : "VN");
  const [destRegion, setDestRegion] = useState<Region>(imp ? "VN" : "WEST");
  const [customHolidays, setCustom] = useState("");

  const switchMode = (m: Mode) => {
    setMode(m);
    const d = DEFAULTS[m];
    setV((x) => ({ ...x, originDays: String(d.originDays), freqDays: String(d.freqDays), transitDays: String(d.transitDays), destDays: String(d.destDays), congestionPct: String(d.congestionPct) }));
  };

  const input: EtaInput = {
    mode, start, etdKnown, originDays: num(v.originDays), freqDays: num(v.freqDays), transitDays: num(v.transitDays), transship: num(v.transship),
    destDays: num(v.destDays), congestionPct: num(v.congestionPct), risk, rollover, extraDays: num(v.extraDays), workSat, originRegion, destRegion, customHolidays,
  };
  const r = estimate(input);
  const req = toDate(required);
  const latest = useMemo(() => (req && r.ok ? latestStart(input, req) : null), [JSON.stringify(input), required]); // eslint-disable-line react-hooks/exhaustive-deps
  const airAlt = useMemo(() => {
    if (mode !== "SEA" || !r.ok) return null;
    const d = DEFAULTS.AIR;
    return estimate({ ...input, mode: "AIR", ...d, transship: 0, rollover: false, extraDays: 0 }).scenarios[2];
  }, [JSON.stringify(input)]); // eslint-disable-line react-hooks/exhaustive-deps

  const stat = history.find((h) => h.key === routeKey(from, to, mode));
  const modeStats = history.filter((h) => h.mode === mode);

  const fmt = (d: Date) => d.toLocaleDateString(locale(lang), { weekday: "short", day: "2-digit", month: "2-digit", year: "numeric", timeZone: "UTC" });
  const field = (k: keyof typeof v, label: string, hint?: string, step = "1") => (
    <label>{label}<input type="number" step={step} min="0" value={v[k]} onChange={(e) => setV({ ...v, [k]: e.target.value })} />{hint && <span className="hint">{hint}</span>}</label>
  );
  const regionSel = (value: Region, set: (r: Region) => void, label: string) => (
    <label>{label}
      <select value={value} onChange={(e) => set(e.target.value as Region)}>
        <option value="VN">{L("Việt Nam", "Vietnam")}</option>
        <option value="CN">{L("Trung Quốc", "China")}</option>
        <option value="WEST">{L("Mỹ / châu Âu", "US / Europe")}</option>
        <option value="OTHER">{L("Khác (chỉ nghỉ cuối tuần)", "Other (weekends only)")}</option>
      </select>
    </label>
  );
  const names = { fast: L("Nhanh nhất", "Best case"), likely: L("Khả năng cao", "Most likely"), safe: L("An toàn (đã trừ hao)", "Safe (with buffer)") };
  const status = !req || !r.ok ? null
    : r.scenarios[2].deliver <= req ? "ok"
    : r.scenarios[1].deliver <= req ? "warn" : "bad";
  const routes = [...new Set(history.flatMap((h) => [h.origin, h.destination]))];

  return (
    <div className="grid g2">
      <div className="card">
        <h2>{L("Thông tin chuyến hàng", "Shipment")}</h2>
        <div className="fields">
          <label>{L("Phương thức", "Mode")}
            <select value={mode} onChange={(e) => switchMode(e.target.value as Mode)}>
              <option value="SEA">{L("Đường biển", "Sea")}</option>
              <option value="AIR">{L("Hàng không", "Air")}</option>
            </select>
          </label>
          <label>{L("Nơi đi", "Origin")}<input list="eta-places" value={from} onChange={(e) => setFrom(e.target.value)} placeholder="Cát Lái (VNCLI)" /></label>
          <label>{L("Nơi đến", "Destination")}<input list="eta-places" value={to} onChange={(e) => setTo(e.target.value)} placeholder="Los Angeles (USLAX)" /></label>
          <datalist id="eta-places">{routes.map((x) => <option key={x} value={x} />)}</datalist>
          <label style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
            <input type="checkbox" checked={etdKnown} onChange={(e) => setEtdKnown(e.target.checked)} style={{ width: "auto" }} />
            {L("Đã có ETD (đã book chỗ)", "ETD already booked")}
          </label>
          <label>{etdKnown ? L("Ngày tàu/máy bay chạy (ETD)", "ETD") : L("Ngày hàng sẵn sàng", "Cargo ready date")}
            <input type="date" value={start} onChange={(e) => setStart(e.target.value)} />
          </label>
          <label>{L("Ngày khách cần nhận hàng", "Date the customer needs it")}
            <input type="date" value={required} onChange={(e) => setRequired(e.target.value)} />
            <span className="hint">{L("Không bắt buộc. Nhập để app kiểm tra có kịp không.", "Optional. Enter it to check whether you will make it.")}</span>
          </label>
        </div>

        <h2 style={{ marginTop: 16 }}>{L("Thời gian từng chặng", "Legs")}</h2>
        <div className="fields">
          {!etdKnown && field("originDays", L("Làm hàng đầu đi (ngày làm việc)", "Origin handling (working days)"), L("Đóng hàng, kéo cont / ra kho, thông quan xuất", "Packing, trucking, export clearance"))}
          {!etdKnown && field("freqDays", L("Tần suất chuyến (ngày)", "Sailing / flight frequency (days)"), L("7 = mỗi tuần 1 chuyến. Dùng để tính thời gian chờ chuyến.", "7 = weekly service. Used for waiting time."))}
          {field("transitDays", L("Transit time hãng công bố (ngày)", "Carrier transit time (days)"), L("Lấy từ lịch tàu / lịch bay của hãng", "From the carrier schedule"))}
          {field("transship", L("Số lần chuyển tải", "Transshipments"), L("0 = đi thẳng (direct)", "0 = direct service"))}
          {field("destDays", L("Thông quan & giao hàng đầu đến (ngày làm việc)", "Destination clearance & delivery (working days)"))}
        </div>

        <h2 style={{ marginTop: 16 }}>{L("Rủi ro & trừ hao", "Risks & buffer")}</h2>
        <div className="fields">
          {field("congestionPct", L("Kẹt cảng / thời tiết (% transit)", "Congestion / weather (% of transit)"), L("Kịch bản an toàn cộng đủ %, khả năng cao cộng một nửa", "Safe case adds all of it, likely case half"))}
          <label>{L("Rủi ro kiểm hóa / kiểm dịch", "Inspection risk")}
            <select value={risk} onChange={(e) => setRisk(e.target.value as Risk)}>
              <option value="low">{L("Thấp (luồng xanh)", "Low")}</option>
              <option value="mid">{L("Trung bình", "Medium")}</option>
              <option value="high">{L("Cao (hàng mới, kiểm dịch, luồng đỏ)", "High (new item, quarantine, red channel)")}</option>
            </select>
          </label>
          {field("extraDays", L("Trừ hao thêm (ngày)", "Extra buffer (days)"), L("Ví dụ mức trễ thường gặp của tuyến này", "e.g. the usual delay on this route"))}
          <label style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
            <input type="checkbox" checked={rollover} onChange={(e) => setRollover(e.target.checked)} style={{ width: "auto" }} />
            {L("Mùa cao điểm, dễ rớt chuyến (roll-over)", "Peak season, roll-over risk")}
          </label>
          <label style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
            <input type="checkbox" checked={workSat} onChange={(e) => setWorkSat(e.target.checked)} style={{ width: "auto" }} />
            {L("Cảng / hải quan làm Thứ 7", "Port / customs work on Saturday")}
          </label>
          {regionSel(originRegion, setOriginRegion, L("Lịch nghỉ đầu đi", "Origin holidays"))}
          {regionSel(destRegion, setDestRegion, L("Lịch nghỉ đầu đến", "Destination holidays"))}
          <label>{L("Ngày nghỉ thêm", "Extra days off")}
            <input value={customHolidays} onChange={(e) => setCustom(e.target.value)} placeholder="26/04/2027, 2027-04-16" />
            <span className="hint">{L("Ví dụ Giỗ Tổ, lễ địa phương. Cách nhau dấu phẩy.", "Local holidays, comma separated.")}</span>
          </label>
        </div>
      </div>

      <div className="card">
        <h2>{L("Kết quả ước tính", "Estimate")}</h2>
        {!r.ok ? <p className="muted">{L("Nhập ngày hợp lệ để xem kết quả.", "Enter a valid date.")}</p> : (
          <>
            <div className="grid" style={{ gridTemplateColumns: "repeat(3, 1fr)", gap: 10 }}>
              {r.scenarios.map((s) => (
                <div className="kpi" key={s.key}>
                  <div className="l">{names[s.key]}</div>
                  <div className="v" style={{ fontSize: 22 }}>{s.days} {L("ngày", "days")}</div>
                  <div className="small muted">{fmt(s.deliver)}</div>
                </div>
              ))}
            </div>
            <p className="small" style={{ marginTop: 10 }}>
              {L(`Nên hứa với khách khoảng `, `Promise the customer around `)}<b>{fmt(r.scenarios[2].deliver)}</b>
              {L(`, cố gắng giao `, `, aim for `)}<b>{fmt(r.scenarios[1].deliver)}</b>.{" "}
              {L(`Thời gian trừ hao: ${r.bufferDays} ngày (${r.bufferPct}%).`, `Buffer: ${r.bufferDays} days (${r.bufferPct}%).`)}
            </p>

            {status && (
              <div className="card" style={{ background: status === "ok" ? "var(--okbg)" : status === "warn" ? "var(--warnbg)" : "var(--badbg)", border: 0, margin: "8px 0" }} role="status">
                {status === "ok" && <b>{L("✓ Kịp: kể cả khi gặp rủi ro vẫn giao trước ngày khách cần.", "✓ On time, even with delays.")}</b>}
                {status === "warn" && <b>{L("⚠ Sát: bình thường thì kịp, nhưng nếu gặp rủi ro có thể trễ.", "⚠ Tight: on time normally, late if delays occur.")}</b>}
                {status === "bad" && <b>{L("✗ Không kịp: kể cả kịch bản khả năng cao cũng giao sau ngày khách cần.", "✗ Late: even the most likely case misses the date.")}</b>}
                <div className="small" style={{ marginTop: 6 }}>
                  {req && L(`Còn ${daysBetween(toDate(start) ?? req, req)} ngày tính từ ngày bắt đầu.`, `${daysBetween(toDate(start) ?? req, req)} days from the start date.`)}{" "}
                  {status !== "ok" && latest && L(`Muốn chắc chắn kịp, ${etdKnown ? "ETD" : "hàng"} phải sẵn sàng trước `, `To be safe, ${etdKnown ? "ETD" : "cargo"} must be ready by `)}
                  {status !== "ok" && latest && <b>{fmt(latest)}</b>}
                </div>
                {status !== "ok" && (
                  <ul className="small" style={{ margin: "6px 0 0", paddingLeft: 18 }}>
                    {num(v.transship) > 0 && <li>{L("Chọn hãng đi thẳng (direct) để bỏ thời gian chuyển tải.", "Choose a direct service to skip transshipment time.")}</li>}
                    {!etdKnown && <li>{L("Đẩy nhanh đóng hàng, book chỗ sớm, làm thủ tục hải quan trước.", "Speed up packing, book early, pre-clear customs.")}</li>}
                    {airAlt && req && airAlt.deliver <= req && <li>{L(`Chuyển sang hàng không: ước tính an toàn ${fmt(airAlt.deliver)} (${airAlt.days} ngày), chi phí cao hơn nhiều.`, `Switch to air: safe estimate ${fmt(airAlt.deliver)} (${airAlt.days} days), at a much higher cost.`)}</li>}
                    <li>{L("Báo khách sớm và thống nhất ngày giao mới bằng văn bản.", "Tell the customer early and agree a new date in writing.")}</li>
                  </ul>
                )}
              </div>
            )}

            <table className="t" style={{ marginTop: 8 }}>
              <thead><tr><th></th><th>{L("Khởi hành", "Departs")}</th><th>{L("Đến cảng/sân bay", "Arrives")}</th><th>{L("Giao hàng", "Delivered")}</th></tr></thead>
              <tbody>
                {r.scenarios.map((s) => (
                  <tr key={s.key}><td>{names[s.key]}</td><td className="small">{fmt(s.depart)}</td><td className="small">{fmt(s.arrive)}</td><td className="small">{fmt(s.deliver)}</td></tr>
                ))}
              </tbody>
            </table>

            {r.preHolidayRush && (
              <p className="small"><span className="badge warn">{L("Trước kỳ nghỉ dài", "Before a long holiday")}</span>{" "}
                {L(`Sắp tới ${r.preHolidayRush.split("|")[0]}: thường thiếu chỗ, giá cước tăng, dễ rớt chuyến. Nên book sớm và bật “dễ rớt chuyến”.`, `${r.preHolidayRush.split("|")[1]} is coming: space is tight, rates rise and roll-overs are common. Book early and tick “roll-over risk”.`)}
              </p>
            )}
            {r.holidaysHit.length > 0 && (
              <p className="small muted">
                {L("Đã bỏ qua các ngày nghỉ: ", "Skipped days off: ")}
                {[...new Map(r.holidaysHit.map((h) => [h.name + h.side, h])).values()].map((h) => {
                  const days = r.holidaysHit.filter((x) => x.name === h.name && x.side === h.side);
                  return `${(lang === "en" ? h.name.split("|")[1] : h.name.split("|")[0])} (${days.length} ${L("ngày", "d")}, ${h.side === "origin" ? L("đầu đi", "origin") : L("đầu đến", "destination")})`;
                }).join("; ")}
              </p>
            )}

            <h2 style={{ marginTop: 16 }}>{L("Số liệu thực tế của bạn", "Your actual data")}</h2>
            {stat ? (
              <div>
                <p className="small">
                  {L(`Tuyến ${stat.origin} → ${stat.destination}: ${stat.n} lô, transit thực tế (ETD → ngày đến) trung vị ${stat.transitMedian} ngày, trễ so với ETA trung bình ${stat.delayAvg} ngày, 80% số lô trễ không quá ${stat.delayP80} ngày, đúng hạn ${stat.onTimePct}%.`,
                     `${stat.origin} → ${stat.destination}: ${stat.n} shipments, median actual transit (ETD → arrival) ${stat.transitMedian} days, average delay vs ETA ${stat.delayAvg} days, 80% arrived within ${stat.delayP80} days of ETA, on time ${stat.onTimePct}%.`)}
                </p>
                <button type="button" className="btn ghost sm" onClick={() => setV({ ...v, transitDays: String(stat.transitMedian || v.transitDays), extraDays: String(stat.delayP80) })}>
                  {L("Dùng số liệu này (transit + trừ hao)", "Use these figures (transit + buffer)")}
                </button>
                {stat.n < 5 && <p className="hint">{L("Dưới 5 lô: số liệu còn ít, chỉ nên tham khảo.", "Fewer than 5 shipments: treat as indicative only.")}</p>}
              </div>
            ) : modeStats.length ? (
              <div className="tablewrap" style={{ overflowX: "auto" }}>
                <p className="small muted">{L("Chọn một tuyến bên dưới để dùng số liệu thực tế:", "Pick a route below to use your actual figures:")}</p>
                <table className="t">
                  <thead><tr><th>{L("Tuyến", "Route")}</th><th className="num">{L("Lô", "Shipm.")}</th><th className="num">{L("Transit", "Transit")}</th><th className="num">{L("Trễ TB", "Avg delay")}</th><th className="num">{L("Đúng hạn", "On time")}</th></tr></thead>
                  <tbody>
                    {modeStats.slice(0, 8).map((h) => (
                      <tr key={h.key} style={{ cursor: "pointer" }} onClick={() => { setFrom(h.origin); setTo(h.destination); }}>
                        <td className="small"><a href="#eta" onClick={(e) => e.preventDefault()}>{h.origin} → {h.destination}</a></td>
                        <td className="num">{h.n}</td><td className="num">{h.transitMedian}</td><td className="num">{h.delayAvg}</td><td className="num">{h.onTimePct}%</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="small muted">{L("Chưa có dữ liệu. Khi các lô có đủ ETD, ETA và ngày đến thực tế, app sẽ tự tính mức trễ thường gặp của từng tuyến.", "No data yet. Once shipments have ETD, ETA and actual arrival, the app calculates the usual delay per route.")}</p>
            )}
            {hasSample && (stat || modeStats.length > 0) && <p className="hint">{L("Có gồm dữ liệu mẫu.", "Includes sample data.")}</p>}
            <p className="muted small" style={{ marginTop: 12 }}>
              {L("Đây là ước tính tham khảo. Lịch nghỉ lễ là lịch tham khảo, có thể lệch 1–2 ngày so với lịch chính thức. Transit time thực tế phụ thuộc lịch tàu/bay của hãng.", "This is an indicative estimate. Holiday calendars are approximate and may differ by 1–2 days. Actual transit depends on the carrier schedule.")}
            </p>
          </>
        )}
      </div>
    </div>
  );
}
