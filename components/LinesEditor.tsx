"use client";
import { useState } from "react";

export interface Col {
  key: string;
  label: string;
  type?: "text" | "number" | "select";
  options?: { value: string; label: string }[];
  width?: number;
  placeholder?: string;
  upper?: boolean;
}

type Row = Record<string, string>;

const toRow = (cols: Col[], r: Record<string, unknown>): Row =>
  Object.fromEntries(cols.map((c) => [c.key, r[c.key] == null || r[c.key] === 0 ? (c.type === "select" ? String(c.options?.[0]?.value ?? "") : "") : String(r[c.key])]));

/**
 * Bảng nhập nhiều dòng (dòng hàng, container, dự toán…). Gửi dữ liệu về server dạng JSON trong một ô ẩn.
 * `footer` nhận các dòng hiện tại để hiện tổng cộng ngay khi gõ.
 */
export default function LinesEditor({
  name, cols, initial, addLabel, removeLabel, emptyRow, footer, max = 200,
}: {
  name: string; cols: Col[]; initial: Record<string, unknown>[]; addLabel: string; removeLabel: string;
  emptyRow?: Record<string, unknown>; footer?: (rows: Row[]) => React.ReactNode; max?: number;
}) {
  const blank = () => toRow(cols, emptyRow ?? {});
  const [rows, setRows] = useState<Row[]>(() => (initial.length ? initial.map((r) => toRow(cols, r)) : [blank()]));
  const set = (i: number, k: string, v: string) => setRows((rs) => rs.map((r, j) => (j === i ? { ...r, [k]: v } : r)));
  const json = JSON.stringify(rows.map((r) => Object.fromEntries(cols.map((c) => [c.key, c.type === "number" ? (r[c.key] === "" ? 0 : Number(r[c.key].replace(",", "."))) : r[c.key]]))));
  return (
    <div className="lines">
      <input type="hidden" name={name} value={json} />
      <div style={{ overflowX: "auto" }}>
        <table className="t lines-t">
          <thead>
            <tr>{cols.map((c) => <th key={c.key} className={c.type === "number" ? "num" : undefined} style={c.width ? { minWidth: c.width } : undefined}>{c.label}</th>)}<th aria-label={removeLabel} /></tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={i}>
                {cols.map((c) => (
                  <td key={c.key}>
                    {c.type === "select" ? (
                      <select value={r[c.key]} onChange={(e) => set(i, c.key, e.target.value)} aria-label={`${c.label} ${i + 1}`}>
                        {c.options!.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                      </select>
                    ) : (
                      <input
                        value={r[c.key]}
                        inputMode={c.type === "number" ? "decimal" : undefined}
                        placeholder={c.placeholder}
                        aria-label={`${c.label} ${i + 1}`}
                        className={c.type === "number" ? "num" : undefined}
                        onChange={(e) => set(i, c.key, c.upper ? e.target.value.toUpperCase() : e.target.value)}
                      />
                    )}
                  </td>
                ))}
                <td><button type="button" className="x" aria-label={`${removeLabel} ${i + 1}`} onClick={() => setRows((rs) => (rs.length > 1 ? rs.filter((_, j) => j !== i) : [blank()]))}>×</button></td>
              </tr>
            ))}
          </tbody>
          {footer && <tfoot>{footer(rows)}</tfoot>}
        </table>
      </div>
      {rows.length < max && <button type="button" className="btn ghost sm" style={{ marginTop: 8 }} onClick={() => setRows((rs) => [...rs, blank()])}>+ {addLabel}</button>}
    </div>
  );
}
