"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { requireOwner } from "@/lib/session";
import { isKind } from "@/lib/contacts";

const str = (f: FormData, k: string, max = 200) => String(f.get(k) ?? "").trim().slice(0, max);

export async function saveContact(f: FormData) {
  const email = await requireOwner();
  const id = str(f, "id", 40);
  const name = str(f, "name", 160);
  const back = str(f, "back", 200).startsWith("/") ? str(f, "back", 200) : "/contacts";
  if (!name) redirect(`/contacts?msg=name${id ? "&edit=" + id : ""}`);
  const kind = isKind(str(f, "kind")) ? str(f, "kind") : "OTHER";
  const data = {
    kind, name, address: str(f, "address", 400), country: str(f, "country", 60), taxId: str(f, "taxId", 40),
    contactName: str(f, "contactName", 100), phone: str(f, "phone", 40), email: str(f, "email", 120), note: str(f, "note", 500),
  };
  if (id) {
    await prisma.contact.updateMany({ where: { id, userEmail: email }, data });
  } else {
    if ((await prisma.contact.count({ where: { userEmail: email } })) >= 2000) redirect("/contacts?msg=max");
    await prisma.contact.create({ data: { ...data, userEmail: email } });
  }
  revalidatePath("/contacts");
  redirect(back.includes("?") ? `${back}&msg=saved` : `${back}?msg=saved`);
}

export async function deleteContact(id: string) {
  const email = await requireOwner();
  await prisma.contact.deleteMany({ where: { id, userEmail: email } });
  revalidatePath("/contacts");
  redirect("/contacts?msg=deleted");
}
