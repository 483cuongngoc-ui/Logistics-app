import Calculator from "./Calculator";
import AirCalculator from "./AirCalculator";
import LclCalculator from "./LclCalculator";

export default function CalculatorPage() {
  return (
    <>
      <div className="page-head">
        <div>
          <h1>Công cụ tính toán</h1>
          <p className="muted">Thuế nhập khẩu, cước hàng không và cước đường biển hàng lẻ (LCL). Số mặc định là số liệu giả định.</p>
        </div>
      </div>
      <h2 id="thue">1. Tính thuế nhập khẩu</h2>
      <Calculator />
      <h2 id="cuoc-air" style={{ marginTop: 32 }}>2. Tính cước hàng không</h2>
      <AirCalculator />
      <h2 id="cuoc-lcl" style={{ marginTop: 32 }}>3. Tính cước đường biển hàng lẻ (LCL)</h2>
      <LclCalculator />
    </>
  );
}
