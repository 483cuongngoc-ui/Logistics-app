"use client";

import Link from "next/link";
import { useActionState, useEffect, useRef } from "react";
import type { FormState } from "@/app/(app)/shipments/actions";
import { INCOTERMS } from "@/lib/process";
import { inputDate } from "@/lib/format";

type S = {
  code?: string; direction?: string; mode?: string; incoterm?: string; origin?: string; destination?: string;
  partner?: string; cargo?: string; hsCode?: string; equipment?: string; carrier?: string; voyage?: string; blNo?: string; bookingNo?: string; containerNos?: string; etd?: Date | null; eta?: Date | null;
  actualArrival?: Date | null; invoiceValue?: number; freight?: number; insurance?: number; otherCosts?: number;
  dutyRate?: number; vatRate?: number; exchangeRate?: number; notes?: string;
};

export default function ShipmentForm({
  action, s = {}, submitLabel, cancelHref,
}: { action: (prev: FormState | null, f: FormData) => Promise<FormState | null>; s?: S; submitLabel: string; cancelHref: string }) {
  const [state, formAction, pending] = useActionState(action, null);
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
        <legend>Thông tin chung</legend>
        <div className="fields">
          <label>Mã lô hàng<input name="code" defaultValue={s.code} placeholder="VD: NK-2026-001" /></label>
          <label>Chiều hàng
            <select name="direction" defaultValue={s.direction ?? "IMPORT"}>
              <option value="IMPORT">Nhập khẩu</option>
              <option value="EXPORT">Xuất khẩu</option>
            </select>
          </label>
          <label>Phương thức vận tải
            <select name="mode" defaultValue={s.mode ?? "SEA"}>
              <option value="SEA">Đường biển</option>
              <option value="AIR">Hàng không</option>
            </select>
          </label>
          <label>Incoterms 2020
            <select name="incoterm" defaultValue={s.incoterm ?? "FOB"}>
              {["Mọi phương thức", "Chỉ đường biển"].map((g) => (
                <optgroup key={g} label={g}>
                  {INCOTERMS.filter((i) => i.group === g).map((i) => <option key={i.code}>{i.code}</option>)}
                </optgroup>
              ))}
            </select>
            <span className="hint">FAS/FOB/CFR/CIF với hàng không sẽ tự đổi sang FCA/CPT/CIP</span>
          </label>
          <label>Đối tác (người bán / người mua)<input name="partner" defaultValue={s.partner} /></label>
          <label>Mô tả hàng hóa<input name="cargo" defaultValue={s.cargo} /></label>
          <label>Mã HS<input name="hsCode" defaultValue={s.hsCode} placeholder="VD: 8536.69" /></label>
          <label>Container / trọng lượng<input name="equipment" defaultValue={s.equipment} placeholder="VD: 2x40HC hoặc 350 kg" /></label>
        </div>
      </fieldset>
      <fieldset>
        <legend>Hành trình</legend>
        <div className="fields">
          <label>Cảng / sân bay đi<input name="origin" defaultValue={s.origin} placeholder="VD: Thượng Hải (CNSHA)" /></label>
          <label>Cảng / sân bay đến<input name="destination" defaultValue={s.destination} placeholder="VD: Cát Lái (VNCLI)" /></label>
          <label>ETD (dự kiến đi)<input type="date" name="etd" defaultValue={inputDate(s.etd)} /></label>
          <label>ETA (dự kiến đến)<input type="date" name="eta" defaultValue={inputDate(s.eta)} /></label>
          <label>Ngày đến thực tế<input type="date" name="actualArrival" defaultValue={inputDate(s.actualArrival)} /><span className="hint">Dùng để tính tỷ lệ đúng hạn và lead time</span></label>
        </div>
      </fieldset>
      <fieldset>
        <legend>Chứng từ vận tải</legend>
        <div className="fields">
          <label>Hãng tàu / hãng bay<input name="carrier" defaultValue={s.carrier} placeholder="VD: Maersk, Vietnam Airlines" /></label>
          <label>Tàu – chuyến / số hiệu chuyến bay<input name="voyage" defaultValue={s.voyage} placeholder="VD: MAERSK XYZ 245E hoặc VN310" /></label>
          <label>Số B/L hoặc AWB<input name="blNo" defaultValue={s.blNo} placeholder="VD: MAEU123456789 / 738-12345678" /></label>
          <label>Số booking<input name="bookingNo" defaultValue={s.bookingNo} /></label>
          <label>Số container<input name="containerNos" defaultValue={s.containerNos} placeholder="VD: MSKU1234565, TGHU7654321" /><span className="hint">Nhiều số cách nhau dấu phẩy</span></label>
        </div>
      </fieldset>
      <fieldset>
        <legend>Giá trị, chi phí và thuế</legend>
        <div className="fields">
          <label>Giá trị hóa đơn (USD)<input type="number" step="0.01" min="0" name="invoiceValue" defaultValue={s.invoiceValue ?? ""} /></label>
          <label>Cước vận tải quốc tế (USD)<input type="number" step="0.01" min="0" name="freight" defaultValue={s.freight ?? ""} /></label>
          <label>Phí bảo hiểm (USD)<input type="number" step="0.01" min="0" name="insurance" defaultValue={s.insurance ?? ""} /></label>
          <label>Chi phí khác (USD)<input type="number" step="0.01" min="0" name="otherCosts" defaultValue={s.otherCosts ?? ""} /><span className="hint">Phí địa phương, D/O, THC, vận chuyển nội địa…</span></label>
          <label>Thuế suất nhập khẩu (%)<input type="number" step="0.01" min="0" name="dutyRate" defaultValue={s.dutyRate ?? 0} /></label>
          <label>Thuế suất GTGT (%)<input type="number" step="0.01" min="0" name="vatRate" defaultValue={s.vatRate ?? 10} /></label>
          <label>Tỷ giá (VND/USD)<input type="number" step="1" min="0" name="exchangeRate" defaultValue={s.exchangeRate || ""} placeholder="Để trống nếu không cần quy đổi" /></label>
        </div>
      </fieldset>
      <fieldset>
        <legend>Ghi chú</legend>
        <textarea name="notes" rows={3} defaultValue={s.notes} />
      </fieldset>
      <div className="inline">
        <button className="btn" type="submit" disabled={pending}>{pending ? "Đang lưu…" : submitLabel}</button>
        <Link className="btn ghost" href={cancelHref}>Hủy</Link>
      </div>
    </form>
  );
}
