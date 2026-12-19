import ShipmentForm from "@/components/ShipmentForm";
import { createShipment } from "../actions";
import { requireOwner } from "@/lib/session";
import { getL } from "@/lib/i18n-server";
import { hsOptions } from "@/lib/hs-server";

export default async function NewShipmentPage() {
  const email = await requireOwner();
  const { L } = await getL();
  return (
    <>
      <div className="page-head"><div><h1>{L("Tạo lô hàng", "New shipment")}</h1><p className="muted">{L("Danh sách chứng từ và các bước quy trình sẽ được tạo tự động theo chiều hàng, phương thức và Incoterms.", "The document checklist and process steps are generated from the direction, mode and Incoterm.")}</p></div></div>
      <ShipmentForm action={createShipment} submitLabel={L("Tạo lô hàng", "Create shipment")} cancelHref="/shipments" hs={await hsOptions(email)} />
    </>
  );
}
