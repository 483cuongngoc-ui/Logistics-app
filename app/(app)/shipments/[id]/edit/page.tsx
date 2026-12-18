import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { requireEmail } from "@/lib/session";
import ShipmentForm from "@/components/ShipmentForm";
import { updateShipment } from "../../actions";
import { roleOf, atLeast } from "@/lib/access";
import { getL } from "@/lib/i18n-server";
import { hsOptions } from "@/lib/hs-server";

export default async function EditShipmentPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const email = await requireEmail();
  const { L } = await getL();
  const r = await roleOf(id, email);
  if (!r || !atLeast(r.role, "EDIT")) notFound();
  const s = await prisma.shipment.findUnique({ where: { id } });
  if (!s) notFound();
  return (
    <>
      <div className="page-head"><div><h1>{L(`Sửa lô hàng ${s.code}`, `Edit shipment ${s.code}`)}</h1></div></div>
      <ShipmentForm action={updateShipment.bind(null, id)} s={s} submitLabel={L("Lưu thay đổi", "Save changes")} cancelHref={`/shipments/${id}`} hs={await hsOptions(r.owner)} />
    </>
  );
}
