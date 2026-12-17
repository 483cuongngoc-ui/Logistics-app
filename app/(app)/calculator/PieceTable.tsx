"use client";

import type { Piece } from "@/lib/air";

export type PieceRow = Record<keyof Piece, string>;

const n = (s: string) => { const x = parseFloat(String(s).replace(",", ".")); return Number.isFinite(x) ? x : 0; };
export const toPieces = (rows: PieceRow[]): Piece[] => rows.map((r) => ({ qty: n(r.qty), l: n(r.l), w: n(r.w), h: n(r.h), kg: n(r.kg) }));

/** Bảng nhập kiện hàng (số kiện, kích thước cm, kg/kiện), thêm/xóa dòng. */
export default function PieceTable({ rows, onChange, label }: { rows: PieceRow[]; onChange: (rows: PieceRow[]) => void; label: string }) {
  const set = (i: number, k: keyof Piece) => (e: React.ChangeEvent<HTMLInputElement>) =>
    onChange(rows.map((x, j) => (j === i ? { ...x, [k]: e.target.value } : x)));
  return (
    <>
      <div style={{ overflowX: "auto" }}>
        <table className="t">
          <thead><tr><th className="num">Số kiện</th><th className="num">Dài (cm)</th><th className="num">Rộng</th><th className="num">Cao</th><th className="num">Kg/kiện</th><th></th></tr></thead>
          <tbody>
            {rows.map((row, i) => (
              <tr key={i}>
                {(["qty", "l", "w", "h", "kg"] as const).map((k) => (
                  <td key={k}>
                    <input type="number" step="any" min="0" value={row[k]} onChange={set(i, k)} aria-label={`${label}: ${k} dòng ${i + 1}`} style={{ width: "100%", minWidth: 52, padding: "6px" }} />
                  </td>
                ))}
                <td>{rows.length > 1 && <button type="button" className="btn ghost sm" onClick={() => onChange(rows.filter((_, j) => j !== i))} aria-label={`Xóa dòng ${i + 1}`}>✕</button>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p><button type="button" className="btn ghost sm" onClick={() => onChange([...rows, { qty: "1", l: "", w: "", h: "", kg: "" }])}>+ Thêm loại kiện</button></p>
    </>
  );
}
