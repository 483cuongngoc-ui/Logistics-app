import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { requireEmail } from "@/lib/session";
import ShipmentForm from "@/components/ShipmentForm";
import { updateShipment } from "../../actions";

export default async function EditShipmentPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const email = await requireEmail();
  const s = await prisma.shipment.findFirst({ where: { id, userEmail: email } });
  if (!s) notFound();
  return (
    <>
      <div className="page-head"><div><h1>Sửa lô hàng {s.code}</h1></div></div>
      <ShipmentForm action={updateShipment.bind(null, id)} s={s} submitLabel="Lưu thay đổi" cancelHref={`/shipments/${id}`} />
    </>
  );
}
