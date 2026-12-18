import { apiEmail } from "@/lib/session";
import { zipData, zipFiles } from "@/lib/backup";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function GET(req: Request) {
  const email = await apiEmail();
  if (!email) return new Response("Unauthorized", { status: 401 });
  const sp = new URL(req.url).searchParams;
  const day = new Date().toISOString().slice(0, 10);
  let body: Uint8Array | null;
  let name: string;
  if (sp.get("part") === "files") {
    const n = parseInt(sp.get("n") ?? "1", 10);
    body = Number.isFinite(n) && n >= 1 ? await zipFiles(email, n) : null;
    name = `logistics-hub_${day}_files-${n}.zip`;
  } else {
    body = await zipData(email);
    name = `logistics-hub_${day}_data.zip`;
  }
  if (!body) return new Response("Not found", { status: 404 });
  return new Response(new Uint8Array(body), {
    headers: {
      "Content-Type": "application/zip",
      "Content-Disposition": `attachment; filename="${name}"`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
