import Link from "next/link";
import { prisma } from "@/lib/db";
import { requireEmail } from "@/lib/session";
import { getSteps, progress, DIRECTION_LABEL, MODE_LABEL } from "@/lib/process";
import { fmtDate } from "@/lib/format";

export default async function ShipmentsPage({ searchParams }: { searchParams: Promise<{ q?: string; direction?: string; mode?: string }> }) {
  const email = await requireEmail();
  const { q = "", direction = "", mode = "" } = await searchParams;
  const list = await prisma.shipment.findMany({
    where: {
      userEmail: email,
      ...(direction ? { direction } : {}),
      ...(mode ? { mode } : {}),
      ...(q
        ? { OR: ["code", "partner", "cargo", "origin", "destination"].map((k) => ({ [k]: { contains: q, mode: "insensitive" as const } })) }
        : {}),
    },
    include: { documents: { select: { received: true } } },
    orderBy: [{ etd: "desc" }, { createdAt: "desc" }],
  });

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Lô hàng</h1>
          <p className="muted">{list.length} lô hàng</p>
        </div>
        <div className="inline">
          {list.length > 0 && (
            // Thẻ <a> thường (không dùng Link) để trình duyệt tải file.
            <a className="btn ghost" href={`/api/export?${new URLSearchParams({ q, direction, mode })}`}>⬇ Xuất Excel</a>
          )}
          <Link className="btn ghost" href="/shipments/import">⬆ Nhập Excel</Link>
          <Link className="btn" href="/shipments/new">+ Tạo lô hàng</Link>
        </div>
      </div>
      <form className="toolbar" style={{ marginBottom: 16 }}>
        <input name="q" defaultValue={q} placeholder="Tìm mã, đối tác, hàng hóa, cảng…" />
        <select name="direction" defaultValue={direction}>
          <option value="">Tất cả chiều hàng</option>
          <option value="IMPORT">Nhập khẩu</option>
          <option value="EXPORT">Xuất khẩu</option>
        </select>
        <select name="mode" defaultValue={mode}>
          <option value="">Mọi phương thức</option>
          <option value="SEA">Đường biển</option>
          <option value="AIR">Hàng không</option>
        </select>
        <button className="btn ghost" type="submit">Lọc</button>
      </form>
      <div className="card" style={{ padding: 0, overflowX: "auto" }}>
        {list.length === 0 ? (
          <div className="empty">
            <p>Chưa có lô hàng nào.</p>
            <Link className="btn" href="/shipments/new">Tạo lô hàng đầu tiên</Link>
          </div>
        ) : (
          <table className="t">
            <thead>
              <tr><th>Mã lô</th><th>Loại</th><th className="hide-sm">Tuyến</th><th>ETD</th><th>ETA</th><th>Tiến độ</th><th className="hide-sm">Chứng từ</th></tr>
            </thead>
            <tbody>
              {list.map((s) => {
                const p = progress(s.completedSteps, getSteps(s.direction, s.mode).length);
                const got = s.documents.filter((d) => d.received).length;
                return (
                  <tr key={s.id}>
                    <td><Link href={`/shipments/${s.id}`} style={{ whiteSpace: "nowrap" }}><b>{s.code}</b></Link><div className="small muted">{s.cargo}</div></td>
                    <td>
                      <span className={`badge ${s.direction === "IMPORT" ? "imp" : "exp"}`}>{DIRECTION_LABEL[s.direction]}</span>{" "}
                      <span className="small">{s.mode === "SEA" ? "🚢" : "✈️"} {MODE_LABEL[s.mode]} · {s.incoterm}</span>
                    </td>
                    <td className="hide-sm small">{s.origin || "—"} → {s.destination || "—"}</td>
                    <td className="small">{fmtDate(s.etd)}</td>
                    <td className="small">{fmtDate(s.eta)}</td>
                    <td style={{ minWidth: 130 }}>
                      <div className={`bar ${p.pct === 100 ? "done" : ""}`}><span style={{ width: p.pct + "%" }} /></div>
                      <div className="small muted">{p.label} · {p.done}/{p.total}</div>
                    </td>
                    <td className="hide-sm">
                      <span className={`badge ${got === s.documents.length ? "ok" : "warn"}`}>{got}/{s.documents.length}</span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
    </>
  );
}
