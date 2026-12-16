import ShipmentForm from "@/components/ShipmentForm";
import { createShipment } from "../actions";

export default function NewShipmentPage() {
  return (
    <>
      <div className="page-head"><div><h1>Tạo lô hàng</h1><p className="muted">Danh sách chứng từ và các bước quy trình sẽ được tạo tự động theo chiều hàng, phương thức và Incoterms.</p></div></div>
      <ShipmentForm action={createShipment} submitLabel="Tạo lô hàng" cancelHref="/shipments" />
    </>
  );
}
