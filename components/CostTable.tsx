import { calcImport, INCOTERM_NOTE, INCOTERM_NOTE_EN, type CostInput } from "@/lib/calc";
import { mkL, type Lang } from "@/lib/i18n";
import { usd, vnd } from "@/lib/format";

export default function CostTable({ input, exchangeRate, lang = "vi" }: { input: CostInput; exchangeRate?: number; lang?: Lang }) {
  const r = calcImport(input);
  const L = mkL(lang);
  const inPrice = L("Đã nằm trong giá hóa đơn", "Already in the invoice price");
  const added = L("Cộng vào trị giá tính thuế", "Added to the customs value");
  const rows: [string, string, number, boolean?][] = [
    [L("Giá trị hóa đơn", "Invoice value"), L(`Giá ${input.incoterm}`, `${input.incoterm} price`), input.invoiceValue],
    [L("+ Cước vận tải", "+ Freight"), r.addFreight ? added : inPrice, r.addFreight ? input.freight : 0],
    [L("+ Phí bảo hiểm", "+ Insurance"), r.addInsurance ? added : inPrice, r.addInsurance ? input.insurance : 0],
    [L("Trị giá tính thuế", "Customs value"), L("≈ CIF tại cửa khẩu nhập", "≈ CIF at the port of import"), r.customsValue, true],
    [L("Thuế nhập khẩu", "Import duty"), L(`Trị giá × ${input.dutyRate}%`, `Value × ${input.dutyRate}%`), r.duty],
    [L("Thuế GTGT", "VAT"), L(`(Trị giá + thuế NK) × ${input.vatRate}%`, `(Value + duty) × ${input.vatRate}%`), r.vat],
    [L("Tổng thuế phải nộp", "Total taxes payable"), L("Thuế NK + GTGT", "Duty + VAT"), r.totalTax, true],
    [L("Chi phí khác", "Other costs"), L("Phí địa phương, vận chuyển nội địa…", "Local charges, inland trucking…"), input.otherCosts],
    [L("Giá vốn nhập kho ước tính", "Estimated landed cost"), L("Hóa đơn + cước, BH người mua trả + chi phí khác + thuế NK (không gồm GTGT được khấu trừ)", "Invoice + freight and insurance paid by buyer + other costs + duty (excluding deductible VAT)"), r.landedCost, true],
  ];
  const fx = exchangeRate && exchangeRate > 0 ? exchangeRate : 0;
  return (
    <div>
      <table className="t">
        <thead><tr><th>{L("Khoản mục", "Item")}</th><th className="hide-sm">{L("Cách tính", "Basis")}</th><th className="num">USD</th>{fx > 0 && <th className="num">VND</th>}</tr></thead>
        <tbody>
          {rows.map(([a, b, v, strong]) => (
            <tr key={a} className={strong ? "total" : undefined}>
              <td>{a}</td><td className="muted small hide-sm">{b}</td><td className="num">{usd(v, lang)}</td>{fx > 0 && <td className="num">{vnd(v * fx, lang)}</td>}
            </tr>
          ))}
        </tbody>
      </table>
      {INCOTERM_NOTE[input.incoterm] && <p className="note" style={{ marginTop: 12 }}>{L(INCOTERM_NOTE[input.incoterm], INCOTERM_NOTE_EN[input.incoterm])}</p>}
      <p className="muted small" style={{ marginTop: 8 }}>
        {L("Kết quả là ước tính để học tập. Thuế suất phụ thuộc mã HS và C/O ưu đãi; tỷ giá tính thuế theo quy định hiện hành. Kiểm tra văn bản pháp luật trước khi áp dụng.", "Estimates for learning purposes. Duty rates depend on the HS code and preferential C/O; the customs exchange rate follows current regulations. Check the legal documents before applying.")}
      </p>
    </div>
  );
}
