import { redirect } from "next/navigation";
import { auth } from "@/auth";

export async function requireEmail(): Promise<string> {
  const s = await auth();
  const email = s?.user?.email?.toLowerCase();
  if (!email) redirect("/");
  return email;
}
