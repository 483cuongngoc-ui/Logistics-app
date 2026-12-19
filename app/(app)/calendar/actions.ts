"use server";
import { revalidatePath } from "next/cache";
import { randomBytes } from "node:crypto";
import { prisma } from "@/lib/db";
import { requireOwner } from "@/lib/session";

/** Tạo (hoặc đổi) link lịch riêng. Link cũ ngừng hoạt động ngay. */
export async function resetIcsToken() {
  const email = await requireOwner();
  const icsToken = randomBytes(24).toString("base64url");
  await prisma.userSetting.upsert({ where: { email }, create: { email, icsToken }, update: { icsToken } });
  revalidatePath("/calendar");
}

export async function disableIcs() {
  const email = await requireOwner();
  await prisma.userSetting.updateMany({ where: { email }, data: { icsToken: null } });
  revalidatePath("/calendar");
}
