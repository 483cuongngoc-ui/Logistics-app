import { prisma } from "./db";
import type { HsOption } from "./hs";

export const hsOptions = (email: string): Promise<HsOption[]> =>
  prisma.hsCode.findMany({ where: { userEmail: email }, select: { code: true, description: true, dutyRate: true, vatRate: true }, orderBy: { code: "asc" }, take: 2000 });
