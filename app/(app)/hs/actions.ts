"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { requireEmail, requireOwner } from "@/lib/session";
import { cleanHs } from "@/lib/hs";

const str = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
const rate = (f: FormData, k: string) => {
  const v = str(f, k).replace(",", ".");
  if (!v) return null;
  const n = parseFloat(v);
  return Number.isFinite(n) && n >= 0 && n <= 1000 ? n : null;
};

export async function saveHs(f: FormData) {
  const email = await requireOwner();
  const code = cleanHs(str(f, "code"));
  if (code.replace(/\./g, "").length < 4) redirect("/hs?msg=code");
  const data = { description: str(f, "description").slice(0, 300), dutyRate: rate(f, "dutyRate"), vatRate: rate(f, "vatRate"), note: str(f, "note").slice(0, 300) };
  if ((await prisma.hsCode.count({ where: { userEmail: email } })) >= 2000) redirect("/hs?msg=max");
  await prisma.hsCode.upsert({ where: { userEmail_code: { userEmail: email, code } }, create: { userEmail: email, code, ...data }, update: data });
  revalidatePath("/hs");
  redirect("/hs?msg=saved");
}

export async function deleteHs(id: string) {
  const email = await requireEmail();
  await prisma.hsCode.deleteMany({ where: { id, userEmail: email } });
  revalidatePath("/hs");
}

/** Gom các mã HS đã dùng trong lô hàng của người dùng vào thư viện (không ghi đè mã đã có). */
export async function importHsFromShipments() {
  const email = await requireOwner();
  const rows = await prisma.shipment.findMany({
    where: { userEmail: email, hsCode: { not: "" } },
    select: { hsCode: true, cargo: true, dutyRate: true, vatRate: true },
    orderBy: { updatedAt: "desc" },
  });
  const have = new Set((await prisma.hsCode.findMany({ where: { userEmail: email }, select: { code: true } })).map((x) => x.code));
  let n = 0;
  for (const r of rows) {
    const code = cleanHs(r.hsCode);
    if (code.replace(/\./g, "").length < 4 || have.has(code)) continue;
    have.add(code);
    await prisma.hsCode.create({ data: { userEmail: email, code, description: r.cargo.slice(0, 300), dutyRate: r.dutyRate, vatRate: r.vatRate } });
    n++;
  }
  revalidatePath("/hs");
  redirect(`/hs?msg=imported-${n}`);
}
