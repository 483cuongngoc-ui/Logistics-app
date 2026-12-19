import Link from "next/link";
import { prisma } from "@/lib/db";
import { requireEmail } from "@/lib/session";
import { isOwnerAccount } from "@/lib/allow";
import { getSteps, progress, dirLabel, modeLabel } from "@/lib/process";
import { fmtDate, usd } from "@/lib/format";
import { logisticsCost } from "@/lib/calc";
import { getSettings } from "@/lib/settings";
import { getL } from "@/lib/i18n-server";
import type { Lang } from "@/lib/i18n";
import { parseListParams, shipmentWhere, filterAndSort, STATUS_OPTIONS, SORT_OPTIONS, SORT_EN, type ListParams, type SortKey } from "@/lib/filters";

function SortTh({ k, p, className, lang }: { k: SortKey; p: ListParams; className?: string; lang: Lang }) {
  const active = p.sort === k;
  const dir = active ? (p.dir === "asc" ? "desc" : "asc") : k === "code" ? "asc" : "desc";
  const qs = new URLSearchParams({ q: p.q, direction: p.direction, mode: p.mode, status: p.status, sort: k, dir });
  return (
    <th className={className} aria-sort={active ? (p.dir === "asc" ? "ascending" : "descending") : undefined}>
      <Link href={`/shipments?${qs}`} className="sortlink">{lang === "en" ? SORT_EN[k] : SORT_OPTIONS[k]}{active ? (p.dir === "asc" ? " ▲" : " ▼") : ""}</Link>
    </th>
  );
}

export default async function ShipmentsPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const email = await requireEmail();
  const owner = isOwnerAccount(email);
  const p = parseListParams(await searchParams);
  const { q, direction, mode, status } = p;
  const all = await prisma.shipment.findMany({
    where: shipmentWhere(email, p),
    include: { documents: { select: { received: true, expiresAt: true } } },
    orderBy: [{ etd: "desc" }, { createdAt: "desc" }],
  });
  const list = filterAndSort(all, p, await getSettings(email));
  const exportQs = new URLSearchParams({ q, direction, mode, status, sort: p.sort, dir: p.dir });
  const { L, lang } = await getL();
  const shared = await prisma.shipmentShare.findMany({
    where: { email },
    include: { shipment: { select: { id: true, code: true, cargo: true, direction: true, mode: true, origin: true, destination: true, eta: true, completedSteps: true, userEmail: true } } },
    orderBy: { createdAt: "desc" },
    take: 200,
  });

  return (
    <>
      {!owner && (
        <div className="card" role="status" style={{ marginBottom: 16, background: "var(--warnbg)", border: 0 }}>
          {L("Bạn đang dùng tài khoản được chia sẻ: chỉ xem / làm việc trên các lô hàng chủ web đã chia sẻ cho bạn (mục “Được chia sẻ với tôi”). Không tạo được lô mới.", "You are using a shared account: you can only view / work on shipments the owner shared with you (“Shared with me”). You cannot create new shipments.")}
        </div>
      )}
      <div className="page-head">
        <div>
          <h1>{L("Lô hàng", "Shipments")}</h1>
          <p className="muted">{L(`${list.length} lô hàng`, `${list.length} shipment(s)`)}{list.length !== all.length && L(` (lọc từ ${all.length})`, ` (of ${all.length})`)}</p>
        </div>
        <div className="inline">
          {list.length > 0 && (
            // Thẻ <a> thường (không dùng Link) để trình duyệt tải file.
            <a className="btn ghost" href={`/api/export?${exportQs}`}>{L("⬇ Xuất Excel", "⬇ Export Excel")}</a>
          )}
          {owner && <Link className="btn ghost" href="/shipments/import">{L("⬆ Nhập Excel", "⬆ Import Excel")}</Link>}
          {owner && <Link className="btn" href="/shipments/new">{L("+ Tạo lô hàng", "+ New shipment")}</Link>}
        </div>
      </div>
      <form className="toolbar" style={{ marginBottom: 16 }}>
        <input name="q" defaultValue={q} placeholder={L("Tìm mã, B/L, container, đối tác, hàng, cảng…", "Search code, B/L, container, partner, cargo, port…")} />
        <select name="direction" defaultValue={direction}>
          <option value="">{L("Tất cả chiều hàng", "Import & export")}</option>
          <option value="IMPORT">{dirLabel("IMPORT", lang)}</option>
          <option value="EXPORT">{dirLabel("EXPORT", lang)}</option>
        </select>
        <select name="mode" defaultValue={mode}>
          <option value="">{L("Mọi phương thức", "All modes")}</option>
          <option value="SEA">{modeLabel("SEA", lang)}</option>
          <option value="AIR">{modeLabel("AIR", lang)}</option>
        </select>
        <select name="status" defaultValue={status}>
          {STATUS_OPTIONS.map((o) => <option key={o.value} value={o.value}>{lang === "en" ? o.en : o.label}</option>)}
        </select>
        <input type="hidden" name="sort" value={p.sort} />
        <input type="hidden" name="dir" value={p.dir} />
        <button className="btn ghost" type="submit">{L("Lọc", "Filter")}</button>
        {(q || direction || mode || status) && <Link className="btn ghost" href="/shipments">{L("Xóa lọc", "Clear")}</Link>}
      </form>
      <div className="card" style={{ padding: 0, overflowX: "auto" }}>
        {list.length === 0 ? (
          <div className="empty">
            {all.length === 0 && !q && !direction && !mode ? (
              <><p>{L("Chưa có lô hàng nào.", "No shipments yet.")}</p>{owner && <Link className="btn" href="/shipments/new">{L("Tạo lô hàng đầu tiên", "Create your first shipment")}</Link>}</>
            ) : (
              <><p>{L("Không có lô hàng nào khớp bộ lọc.", "No shipments match the filter.")}</p><Link className="btn ghost" href="/shipments">{L("Xóa lọc", "Clear")}</Link></>
            )}
          </div>
        ) : (
          <table className="t">
            <thead>
              <tr><SortTh k="code" p={p} lang={lang} /><th>{L("Loại", "Type")}</th><th className="hide-sm">{L("Tuyến", "Route")}</th><SortTh k="etd" p={p} lang={lang} /><SortTh k="eta" p={p} lang={lang} /><SortTh k="progress" p={p} lang={lang} /><SortTh k="cost" p={p} className="hide-sm num" lang={lang} /><th className="hide-sm">{L("Chứng từ", "Docs")}</th></tr>
            </thead>
            <tbody>
              {list.map((s) => {
                const p = progress(s.completedSteps, getSteps(s.direction, s.mode).length, lang);
                const got = s.documents.filter((d) => d.received).length;
                return (
                  <tr key={s.id}>
                    <td><Link href={`/shipments/${s.id}`} style={{ whiteSpace: "nowrap" }}><b>{s.code}</b></Link><div className="small muted">{s.cargo}</div>{s.blNo && <div className="small muted">{s.mode === "SEA" ? "B/L" : "AWB"}: {s.blNo}</div>}</td>
                    <td>
                      <span className={`badge ${s.direction === "IMPORT" ? "imp" : "exp"}`}>{dirLabel(s.direction, lang)}</span>{" "}
                      <span className="small">{s.mode === "SEA" ? "🚢" : "✈️"} {modeLabel(s.mode, lang)} · {s.incoterm}</span>
                    </td>
                    <td className="hide-sm small">{s.origin || "—"} → {s.destination || "—"}</td>
                    <td className="small">{fmtDate(s.etd)}</td>
                    <td className="small">{fmtDate(s.eta)}</td>
                    <td style={{ minWidth: 130 }}>
                      <div className={`bar ${p.pct === 100 ? "done" : ""}`}><span style={{ width: p.pct + "%" }} /></div>
                      <div className="small muted">{p.label} · {p.done}/{p.total}</div>
                    </td>
                    <td className="hide-sm small num">{usd(logisticsCost(s), lang)}</td>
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
      {shared.length > 0 && (
        <div className="card" style={{ marginTop: 16 }} id="chiase">
          <h2 style={{ marginTop: 0 }}>{L("Được chia sẻ với tôi", "Shared with me")}</h2>
          <table className="t">
            <thead><tr><th>{L("Mã lô", "Code")}</th><th>{L("Loại", "Type")}</th><th className="hide-sm">{L("Tuyến", "Route")}</th><th>ETA</th><th>{L("Quyền", "Access")}</th><th className="hide-sm">{L("Chủ lô", "Owner")}</th></tr></thead>
            <tbody>
              {shared.map(({ shipment: s, role }) => {
                const pr = progress(s.completedSteps, getSteps(s.direction, s.mode).length, lang);
                return (
                  <tr key={s.id}>
                    <td><Link href={`/shipments/${s.id}`}><b>{s.code}</b></Link><div className="small muted">{s.cargo}</div></td>
                    <td className="small">{dirLabel(s.direction, lang)} · {s.mode === "SEA" ? "🚢" : "✈️"} {modeLabel(s.mode, lang)}<div className="muted">{pr.label} · {pr.done}/{pr.total}</div></td>
                    <td className="hide-sm small">{s.origin || "—"} → {s.destination || "—"}</td>
                    <td className="small">{fmtDate(s.eta)}</td>
                    <td><span className={`badge ${role === "EDIT" ? "ok" : ""}`}>{role === "EDIT" ? L("Sửa", "Edit") : L("Xem", "View")}</span></td>
                    <td className="hide-sm small muted">{s.userEmail}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
