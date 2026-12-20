"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { requireOwner } from "@/lib/session";
import { CONTAINER_TYPES } from "@/lib/cargo";
import { autoAssign, isTripStatus, parseLocation, slotsOfType } from "@/lib/trucking";

const str = (f: FormData, k: string, max = 200) => String(f.get(k) ?? "").trim().slice(0, max);
const num = (f: FormData, k: string) => {
  const n = parseFloat(str(f, k, 20).replace(",", "."));
  return Number.isFinite(n) && n >= 0 ? n : 0;
};
const day = (d: Date | null) => (d ? d.toISOString().slice(0, 10) : "none");
const done = (msg: string): never => { revalidatePath("/trucking"); redirect(`/trucking?msg=${msg}`); };

export async function saveTruck(f: FormData) {
  const email = await requireOwner();
  const plate = str(f, "plate", 20).toUpperCase();
  if (!plate) return done("plate");
  if ((await prisma.truck.count({ where: { userEmail: email } })) >= 500) return done("max");
  const slots = Math.min(Math.max(Math.round(num(f, "slots")) || 2, 1), 4);
  const data = { capacityKg: num(f, "capacityKg"), slots, driverName: str(f, "driverName", 100), driverPhone: str(f, "driverPhone", 40) };
  await prisma.truck.upsert({ where: { userEmail_plate: { userEmail: email, plate } }, create: { userEmail: email, plate, ...data }, update: data });
  return done("truck");
}

export async function deleteTruck(id: string) {
  const email = await requireOwner();
  await prisma.truck.deleteMany({ where: { id, userEmail: email } });
  return done("deleted");
}

export async function setTruckStatus(id: string, status: string) {
  const email = await requireOwner();
  await prisma.truck.updateMany({ where: { id, userEmail: email }, data: { status: status === "OFF" ? "OFF" : "AVAILABLE" } });
  return done("saved");
}

/** Cập nhật vị trí nhập tay: "lat, lon" hoặc mã cảng/sân bay trong danh sách có sẵn. */
export async function setTruckLocation(f: FormData) {
  const email = await requireOwner();
  const id = str(f, "id", 40);
  const text = str(f, "loc", 120);
  const pos = parseLocation(text);
  if (!pos) return done("loc");
  await prisma.truck.updateMany({ where: { id, userEmail: email }, data: { lat: pos.lat, lon: pos.lon, locNote: text, locAt: new Date() } });
  return done("saved");
}

export async function saveTrip(f: FormData) {
  const email = await requireOwner();
  const containerNo = str(f, "containerNo", 20).toUpperCase();
  const pickup = str(f, "pickup", 160), dropoff = str(f, "dropoff", 160);
  if (!containerNo && !str(f, "shipmentId", 40)) return done("trip");
  if (!pickup || !dropoff) return done("trip");
  if ((await prisma.trip.count({ where: { userEmail: email } })) >= 5000) return done("max");
  const sid = str(f, "shipmentId", 40);
  const ship = sid ? await prisma.shipment.findFirst({ where: { id: sid, userEmail: email }, select: { id: true, code: true } }) : null;
  const type = str(f, "containerType", 10);
  const d = str(f, "plannedAt", 10);
  await prisma.trip.create({
    data: {
      userEmail: email, shipmentId: ship?.id ?? null, shipmentCode: ship?.code ?? "", containerNo,
      containerType: (CONTAINER_TYPES as readonly string[]).includes(type) ? type : "40HC",
      weightKg: num(f, "weightKg"), pickup, dropoff, note: str(f, "note", 300),
      plannedAt: /^\d{4}-\d{2}-\d{2}$/.test(d) ? new Date(d + "T00:00:00Z") : null,
    },
  });
  return done("trip-saved");
}

export async function assignTrip(f: FormData) {
  const email = await requireOwner();
  const tripId = str(f, "tripId", 40), truckId = str(f, "truckId", 40);
  if (truckId && !(await prisma.truck.findFirst({ where: { id: truckId, userEmail: email }, select: { id: true } }))) return done("saved");
  await prisma.trip.updateMany({ where: { id: tripId, userEmail: email }, data: { truckId: truckId || null } });
  return done("saved");
}

export async function setTripStatus(id: string, status: string) {
  const email = await requireOwner();
  if (isTripStatus(status)) await prisma.trip.updateMany({ where: { id, userEmail: email }, data: { status } });
  return done("saved");
}

export async function deleteTrip(id: string) {
  const email = await requireOwner();
  await prisma.trip.deleteMany({ where: { id, userEmail: email } });
  return done("deleted");
}

/** Ghép tự động mọi chuyến PLANNED chưa có xe vào các xe đang sẵn sàng (xem lib/trucking.ts). */
export async function runAutoAssign() {
  const email = await requireOwner();
  const [trucks, trips] = await Promise.all([
    prisma.truck.findMany({ where: { userEmail: email } }),
    prisma.trip.findMany({ where: { userEmail: email, status: { in: ["PLANNED", "ENROUTE"] } } }),
  ]);
  const { assign, unassigned } = autoAssign(
    trucks.map((t) => ({ id: t.id, capacityKg: t.capacityKg, slots: t.slots, available: t.status === "AVAILABLE" })),
    trips.map((t) => ({ id: t.id, slots: slotsOfType(t.containerType), weightKg: t.weightKg, day: day(t.plannedAt), pickup: t.pickup, truckId: t.truckId })),
  );
  await prisma.$transaction(assign.map((a) => prisma.trip.updateMany({ where: { id: a.tripId, userEmail: email, truckId: null }, data: { truckId: a.truckId } })));
  return done(`auto-${assign.length}-${unassigned.length}`);
}
