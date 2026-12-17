"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import { requireEmail } from "@/lib/session";
import { defaultDocuments } from "@/lib/process";
import { parseShipmentWorkbook, type ImportIssue } from "@/lib/importer";

export interface ImportResult {
  done: boolean;
  created: number;
  skipped: string[];
  issues: ImportIssue[];
}

const MAX_BYTES = 4 * 1024 * 1024;

export async function importShipments(_prev: ImportResult | null, f: FormData): Promise<ImportResult> {
  const email = await requireEmail();
  const file = f.get("file");
  const fail = (message: string): ImportResult => ({ done: true, created: 0, skipped: [], issues: [{ row: 0, message }] });
  if (!(file instanceof File) || file.size === 0) return fail("Hãy chọn một file Excel (.xlsx).");
  if (file.size > MAX_BYTES) return fail("File lớn hơn 4 MB.");
  if (!/\.xlsx$/i.test(file.name)) return fail("Chỉ nhận file .xlsx. Nếu là .xls hoặc .csv, hãy mở bằng Excel và lưu lại dưới dạng .xlsx.");

  const { rows, issues } = await parseShipmentWorkbook(await file.arrayBuffer());
  if (!rows.length) return { done: true, created: 0, skipped: [], issues };

  const existing = await prisma.shipment.findMany({
    where: { userEmail: email, code: { in: rows.map((r) => r.code), mode: "insensitive" } },
    select: { code: true },
  });
  const taken = new Set(existing.map((e) => e.code.toLowerCase()));
  const skipped: string[] = [];
  let created = 0;
  for (const { line, ...data } of rows) {
    if (taken.has(data.code.toLowerCase())) { skipped.push(`${data.code} (dòng ${line})`); continue; }
    await prisma.shipment.create({
      data: {
        ...data,
        userEmail: email,
        documents: { create: defaultDocuments(data.direction, data.mode, data.incoterm).map((name, i) => ({ name, sortOrder: i })) },
      },
    });
    created++;
  }
  if (created) {
    revalidatePath("/dashboard");
    revalidatePath("/shipments");
  }
  return { done: true, created, skipped, issues };
}
