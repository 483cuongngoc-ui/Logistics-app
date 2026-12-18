import Link from "next/link";
import { prisma } from "@/lib/db";
import { requireEmail } from "@/lib/session";
import { getSteps, progress, DIRECTION_LABEL, MODE_LABEL } from "@/lib/process";
import { fmtDate, usd } from "@/lib/format";
import { logisticsCost } from "@/lib/calc";
import { getSettings } from "@/lib/settings";
import { parseListParams, shipmentWhere, filterAndSort, STATUS_OPTIONS, SORT_OPTIONS, type ListParams, type SortKey } from "@/lib/filters";

function SortTh({ k, p, className }: { k: SortKey; p: ListParams; className?: string }) {
  const active = p.sort === k;
  const dir = active ? (p.dir === "asc" ? "desc" : "asc") : k === "code" ? "asc" : "desc";
  const qs = new URLSearchParams({ q: p.q, direction: p.direction, mode: p.mode, status: p.status, sort: k, dir });
  return (
    <th className={className} aria-sort={active ? (p.dir === "asc" ? "ascending" : "descending") : undefined}>
      <Link href={`/shipments?${qs}`} className="sortlink">{SORT_OPTIONS[k]}{active ? (p.dir === "asc" ? " ▲" : " ▼") : ""}</Link>
    </th>
  );
}

export default async function ShipmentsPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const email = await requireEmail();
  const p = parseListParams(await searchParams);
  const { q, direction, mode, status } = p;
  const all = await prisma.shipment.findMany({
    where: shipmentWhere(email, p),
    include: { documents: { select: { received: true, expiresAt: true } } },
    orderBy: [{ etd: "desc" }, { createdAt: "desc" }],
  });
  const list = filterAndSort(all, p, await getSettings(email));
  const exportQs = new URLSearchParams({ q, direction, mode, status, sort: p.sort, dir: p.dir });

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Lô hàng</h1>
          <p className="muted">{list.length} lô hàng{list.length !== all.length && ` (lọc từ ${all.length})`}</p>
        </div>
        <div className="inline">
          {list.length > 0 && (
            // Thẻ <a> thường (không dùng Link) để trình duyệt tải file.
            <a className="btn ghost" href={`/api/export?${exportQs}`}>⬇ Xuất Excel</a>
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
        <select name="status" defaultValue={status}>
          {STATUS_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
        </select>
        <input type="hidden" name="sort" value={p.sort} />
        <input type="hidden" name="dir" value={p.dir} />
        <button className="btn ghost" type="submit">Lọc</button>
        {(q || direction || mode || status) && <Link className="btn ghost" href="/shipments">Xóa lọc</Link>}
      </form>
      <div className="card" style={{ padding: 0, overflowX: "auto" }}>
        {list.length === 0 ? (
          <div className="empty">
            {all.length === 0 && !q && !direction && !mode ? (
              <><p>Chưa có lô hàng nào.</p><Link className="btn" href="/shipments/new">Tạo lô hàng đầu tiên</Link></>
            ) : (
              <><p>Không có lô hàng nào khớp bộ lọc.</p><Link className="btn ghost" href="/shipments">Xóa lọc</Link></>
            )}
          </div>
        ) : (
          <table className="t">
            <thead>
              <tr><SortTh k="code" p={p} /><th>Loại</th><th className="hide-sm">Tuyến</th><SortTh k="etd" p={p} /><SortTh k="eta" p={p} /><SortTh k="progress" p={p} /><SortTh k="cost" p={p} className="hide-sm num" /><th className="hide-sm">Chứng từ</th></tr>
            </thead>
            <tbody>
              {list.map((s) => {
                const p = progress(s.completedSteps, getSteps(s.direction, s.mode).length);
                const got = s.documents.filter((d) => d.received).length;
                return (
                  <tr key={s.id}>
                    <td><Link href={`/shipments/${s.id}`} style={{ whiteSpace: "nowrap" }}><b>{s.code}</b></Link><div className="small muted">{s.cargo}</div>{s.blNo && <div className="small muted">{s.mode === "SEA" ? "B/L" : "AWB"}: {s.blNo}</div>}</td>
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
                    <td className="hide-sm small num">{usd(logisticsCost(s))}</td>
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
