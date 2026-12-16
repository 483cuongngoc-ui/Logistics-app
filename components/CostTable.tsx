import { calcImport, INCOTERM_NOTE, type CostInput } from "@/lib/calc";
import { usd, vnd } from "@/lib/format";

export default function CostTable({ input, exchangeRate }: { input: CostInput; exchangeRate?: number }) {
  const r = calcImport(input);
  const rows: [string, string, number, boolean?][] = [
    ["Giá trị hóa đơn", `Giá ${input.incoterm}`, input.invoiceValue],
    ["+ Cước vận tải", r.addFreight ? "Cộng vào trị giá tính thuế" : "Đã nằm trong giá hóa đơn", r.addFreight ? input.freight : 0],
    ["+ Phí bảo hiểm", r.addInsurance ? "Cộng vào trị giá tính thuế" : "Đã nằm trong giá hóa đơn", r.addInsurance ? input.insurance : 0],
    ["Trị giá tính thuế", "≈ CIF tại cửa khẩu nhập", r.customsValue, true],
    ["Thuế nhập khẩu", `Trị giá × ${input.dutyRate}%`, r.duty],
    ["Thuế GTGT", `(Trị giá + thuế NK) × ${input.vatRate}%`, r.vat],
    ["Tổng thuế phải nộp", "Thuế NK + GTGT", r.totalTax, true],
    ["Chi phí khác", "Phí địa phương, vận chuyển nội địa…", input.otherCosts],
    ["Giá vốn nhập kho ước tính", "Hóa đơn + cước, BH người mua trả + chi phí khác + thuế NK (không gồm GTGT được khấu trừ)", r.landedCost, true],
  ];
  const fx = exchangeRate && exchangeRate > 0 ? exchangeRate : 0;
  return (
    <div>
      <table className="t">
        <thead><tr><th>Khoản mục</th><th className="hide-sm">Cách tính</th><th className="num">USD</th>{fx > 0 && <th className="num">VND</th>}</tr></thead>
        <tbody>
          {rows.map(([a, b, v, strong]) => (
            <tr key={a} className={strong ? "total" : undefined}>
              <td>{a}</td><td className="muted small hide-sm">{b}</td><td className="num">{usd(v)}</td>{fx > 0 && <td className="num">{vnd(v * fx)}</td>}
            </tr>
          ))}
        </tbody>
      </table>
      {INCOTERM_NOTE[input.incoterm] && <p className="note" style={{ marginTop: 12 }}>{INCOTERM_NOTE[input.incoterm]}</p>}
      <p className="muted small" style={{ marginTop: 8 }}>
        Kết quả là ước tính để học tập. Thuế suất phụ thuộc mã HS và C/O ưu đãi; tỷ giá tính thuế theo quy định hiện hành. Kiểm tra văn bản pháp luật trước khi áp dụng.
      </p>
    </div>
  );
}
