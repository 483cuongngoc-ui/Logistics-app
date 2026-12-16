import Calculator from "./Calculator";

export default function CalculatorPage() {
  return (
    <>
      <div className="page-head">
        <div>
          <h1>Tính thuế nhập khẩu</h1>
          <p className="muted">Ước tính trị giá tính thuế, thuế nhập khẩu, thuế GTGT theo Incoterms (số mặc định là số liệu giả định)</p>
        </div>
      </div>
      <Calculator />
    </>
  );
}
