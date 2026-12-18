"use client";

import Link from "next/link";
import { useActionState, useEffect, useRef } from "react";
import type { FormState } from "@/app/(app)/shipments/actions";
import { INCOTERMS } from "@/lib/process";
import { inputDate } from "@/lib/format";
import type { HsOption } from "@/lib/hs";
import { useLang } from "./I18n";
import FxButton from "./FxButton";

type S = {
  code?: string; direction?: string; mode?: string; incoterm?: string; origin?: string; destination?: string;
  partner?: string; cargo?: string; hsCode?: string; equipment?: string; carrier?: string; voyage?: string; blNo?: string; bookingNo?: string; containerNos?: string; etd?: Date | null; eta?: Date | null;
  actualArrival?: Date | null; invoiceValue?: number; freight?: number; insurance?: number; otherCosts?: number;
  dutyRate?: number; vatRate?: number; exchangeRate?: number; notes?: string;
};

export default function ShipmentForm({
  action, s = {}, submitLabel, cancelHref, hs = [],
}: { action: (prev: FormState | null, f: FormData) => Promise<FormState | null>; s?: S; submitLabel: string; cancelHref: string; hs?: HsOption[] }) {
  const { L } = useLang();
  const [state, formAction, pending] = useActionState(action, null);
  /** Chọn mã HS có trong thư viện: tự điền thuế suất (và mô tả nếu đang trống). */
  function onHs(e: React.ChangeEvent<HTMLInputElement>) {
    const h = hs.find((x) => x.code === e.target.value.trim());
    const form = e.target.form;
    if (!h || !form) return;
    const set = (name: string, v: string) => { const el = form.elements.namedItem(name) as HTMLInputElement | null; if (el) el.value = v; };
    if (h.dutyRate != null) set("dutyRate", String(h.dutyRate));
    if (h.vatRate != null) set("vatRate", String(h.vatRate));
    const cargo = form.elements.namedItem("cargo") as HTMLInputElement | null;
    if (cargo && !cargo.value.trim() && h.description) cargo.value = h.description;
  }
  const errRef = useRef<HTMLParagraphElement>(null);
  useEffect(() => { if (state?.error) errRef.current?.scrollIntoView({ behavior: "smooth", block: "center" }); }, [state]);
  // Sau khi báo lỗi, hiện lại đúng dữ liệu người dùng vừa nhập.
  if (state) {
    const v = state.values;
    const d = (k: string) => (v[k] ? new Date(v[k] + "T00:00:00Z") : null);
    const n = (k: string) => (v[k] === "" || v[k] == null ? undefined : Number(v[k]));
    s = { ...v, etd: d("etd"), eta: d("eta"), actualArrival: d("actualArrival"), invoiceValue: n("invoiceValue"), freight: n("freight"),
      insurance: n("insurance"), otherCosts: n("otherCosts"), dutyRate: n("dutyRate"), vatRate: n("vatRate"), exchangeRate: n("exchangeRate") };
  }
  return (
    <form className="f" action={formAction} key={state?.n ?? 0}>
      {state?.error && <p ref={errRef} className="note" role="alert" style={{ background: "var(--badbg)", borderColor: "var(--bad)", color: "var(--bad)" }}>{state.error}</p>}
      <fieldset>
        <legend>{L("Thông tin chung", "General")}</legend>
        <div className="fields">
          <label>{L("Mã lô hàng", "Shipment code")}<input name="code" defaultValue={s.code} placeholder={L("VD: NK-2026-001", "e.g. IMP-2026-001")} /></label>
          <label>{L("Chiều hàng", "Direction")}
            <select name="direction" defaultValue={s.direction ?? "IMPORT"}>
              <option value="IMPORT">{L("Nhập khẩu", "Import")}</option>
              <option value="EXPORT">{L("Xuất khẩu", "Export")}</option>
            </select>
          </label>
          <label>{L("Phương thức vận tải", "Transport mode")}
            <select name="mode" defaultValue={s.mode ?? "SEA"}>
              <option value="SEA">{L("Đường biển", "Sea freight")}</option>
              <option value="AIR">{L("Hàng không", "Air freight")}</option>
            </select>
          </label>
          <label>Incoterms 2020
            <select name="incoterm" defaultValue={s.incoterm ?? "FOB"}>
              {["Mọi phương thức", "Chỉ đường biển"].map((g) => (
                <optgroup key={g} label={g === "Mọi phương thức" ? L(g, "Any mode") : L(g, "Sea and inland waterway only")}>
                  {INCOTERMS.filter((i) => i.group === g).map((i) => <option key={i.code}>{i.code}</option>)}
                </optgroup>
              ))}
            </select>
            <span className="hint">{L("FAS/FOB/CFR/CIF với hàng không sẽ tự đổi sang FCA/CPT/CIP", "FAS/FOB/CFR/CIF are switched to FCA/CPT/CIP for air freight")}</span>
          </label>
          <label>{L("Đối tác (người bán / người mua)", "Partner (seller / buyer)")}<input name="partner" defaultValue={s.partner} /></label>
          <label>{L("Mô tả hàng hóa", "Cargo description")}<input name="cargo" defaultValue={s.cargo} /></label>
          <label>{L("Mã HS", "HS code")}<input name="hsCode" defaultValue={s.hsCode} placeholder={L("VD: 8536.69", "e.g. 8536.69")} list="hs-lib" onChange={onHs} />
            <datalist id="hs-lib">{hs.map((h) => <option key={h.code} value={h.code}>{h.description}</option>)}</datalist>
            <span className="hint">{hs.length ? L("Chọn mã trong thư viện để tự điền thuế suất", "Pick a code from your library to fill in the rates") : <>{L("Lưu mã hay dùng ở ", "Save frequent codes in the ")}<Link href="/hs">{L("Thư viện mã HS", "HS code library")}</Link></>}</span></label>
          <label>{L("Container / trọng lượng", "Containers / weight")}<input name="equipment" defaultValue={s.equipment} placeholder={L("VD: 2x40HC hoặc 350 kg", "e.g. 2x40HC or 350 kg")} /></label>
        </div>
      </fieldset>
      <fieldset>
        <legend>{L("Hành trình", "Routing")}</legend>
        <div className="fields">
          <label>{L("Cảng / sân bay đi", "Port / airport of loading")}<input name="origin" defaultValue={s.origin} placeholder={L("VD: Thượng Hải (CNSHA)", "e.g. Shanghai (CNSHA)")} /></label>
          <label>{L("Cảng / sân bay đến", "Port / airport of discharge")}<input name="destination" defaultValue={s.destination} placeholder={L("VD: Cát Lái (VNCLI)", "e.g. Cat Lai (VNCLI)")} /></label>
          <label>{L("ETD (dự kiến đi)", "ETD (estimated departure)")}<input type="date" name="etd" defaultValue={inputDate(s.etd)} /></label>
          <label>{L("ETA (dự kiến đến)", "ETA (estimated arrival)")}<input type="date" name="eta" defaultValue={inputDate(s.eta)} /></label>
          <label>{L("Ngày đến thực tế", "Actual arrival")}<input type="date" name="actualArrival" defaultValue={inputDate(s.actualArrival)} /><span className="hint">{L("Dùng để tính tỷ lệ đúng hạn và lead time", "Used for on-time rate and lead time")}</span></label>
        </div>
      </fieldset>
      <fieldset>
        <legend>{L("Chứng từ vận tải", "Transport documents")}</legend>
        <div className="fields">
          <label>{L("Hãng tàu / hãng bay", "Shipping line / airline")}<input name="carrier" defaultValue={s.carrier} placeholder={L("VD: Maersk, Vietnam Airlines", "e.g. Maersk, Vietnam Airlines")} /></label>
          <label>{L("Tàu – chuyến / số hiệu chuyến bay", "Vessel – voyage / flight number")}<input name="voyage" defaultValue={s.voyage} placeholder={L("VD: MAERSK XYZ 245E hoặc VN310", "e.g. MAERSK XYZ 245E or VN310")} /></label>
          <label>{L("Số B/L hoặc AWB", "B/L or AWB number")}<input name="blNo" defaultValue={s.blNo} placeholder={L("VD: MAEU123456789 / 738-12345678", "e.g. MAEU123456789 / 738-12345678")} /></label>
          <label>{L("Số booking", "Booking number")}<input name="bookingNo" defaultValue={s.bookingNo} /></label>
          <label>{L("Số container", "Container numbers")}<input name="containerNos" defaultValue={s.containerNos} placeholder={L("VD: MSKU1234565, TGHU7654321", "e.g. MSKU1234565, TGHU7654321")} /><span className="hint">{L("Nhiều số cách nhau dấu phẩy", "Separate several numbers with commas")}</span></label>
        </div>
      </fieldset>
      <fieldset>
        <legend>{L("Giá trị, chi phí và thuế", "Value, costs and taxes")}</legend>
        <div className="fields">
          <label>{L("Giá trị hóa đơn (USD)", "Invoice value (USD)")}<input type="number" step="0.01" min="0" name="invoiceValue" defaultValue={s.invoiceValue ?? ""} /></label>
          <label>{L("Cước vận tải quốc tế (USD)", "International freight (USD)")}<input type="number" step="0.01" min="0" name="freight" defaultValue={s.freight ?? ""} /></label>
          <label>{L("Phí bảo hiểm (USD)", "Insurance (USD)")}<input type="number" step="0.01" min="0" name="insurance" defaultValue={s.insurance ?? ""} /></label>
          <label>{L("Chi phí khác (USD)", "Other costs (USD)")}<input type="number" step="0.01" min="0" name="otherCosts" defaultValue={s.otherCosts ?? ""} /><span className="hint">{L("Phí địa phương, D/O, THC, vận chuyển nội địa…", "Local charges, D/O, THC, inland trucking…")}</span></label>
          <label>{L("Thuế suất nhập khẩu (%)", "Import duty rate (%)")}<input type="number" step="0.01" min="0" name="dutyRate" defaultValue={s.dutyRate ?? 0} /></label>
          <label>{L("Thuế suất GTGT (%)", "VAT rate (%)")}<input type="number" step="0.01" min="0" name="vatRate" defaultValue={s.vatRate ?? 10} /></label>
          <label>{L("Tỷ giá (VND/USD)", "Exchange rate (VND/USD)")}<input type="number" step="1" min="0" name="exchangeRate" defaultValue={s.exchangeRate || ""} placeholder={L("Để trống nếu không cần quy đổi", "Leave empty if not needed")} /><FxButton /></label>
        </div>
      </fieldset>
      <fieldset>
        <legend>{L("Ghi chú", "Notes")}</legend>
        <textarea name="notes" rows={3} defaultValue={s.notes} />
      </fieldset>
      <div className="inline">
        <button className="btn" type="submit" disabled={pending}>{pending ? L("Đang lưu…", "Saving…") : submitLabel}</button>
        <Link className="btn ghost" href={cancelHref}>{L("Hủy", "Cancel")}</Link>
      </div>
    </form>
  );
}
