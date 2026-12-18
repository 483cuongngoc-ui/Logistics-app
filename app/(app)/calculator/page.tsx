import Calculator from "./Calculator";
import AirCalculator from "./AirCalculator";
import LclCalculator from "./LclCalculator";
import { getL } from "@/lib/i18n-server";

export default async function CalculatorPage() {
  const { L } = await getL();
  return (
    <>
      <div className="page-head">
        <div>
          <h1>{L("Công cụ tính toán", "Calculators")}</h1>
          <p className="muted">{L("Thuế nhập khẩu, cước hàng không và cước đường biển hàng lẻ (LCL). Số mặc định là số liệu giả định.", "Import duty, air freight and sea LCL freight. Default figures are assumptions.")}</p>
        </div>
      </div>
      <h2 id="thue">{L("1. Tính thuế nhập khẩu", "1. Import duty and VAT")}</h2>
      <Calculator />
      <h2 id="cuoc-air" style={{ marginTop: 32 }}>{L("2. Tính cước hàng không", "2. Air freight")}</h2>
      <AirCalculator />
      <h2 id="cuoc-lcl" style={{ marginTop: 32 }}>{L("3. Tính cước đường biển hàng lẻ (LCL)", "3. Sea LCL freight")}</h2>
      <LclCalculator />
    </>
  );
}
