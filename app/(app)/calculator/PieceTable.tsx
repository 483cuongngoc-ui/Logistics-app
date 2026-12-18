"use client";

import type { Piece } from "@/lib/air";
import { useLang } from "@/components/I18n";

export type PieceRow = Record<keyof Piece, string>;

const n = (s: string) => { const x = parseFloat(String(s).replace(",", ".")); return Number.isFinite(x) ? x : 0; };
export const toPieces = (rows: PieceRow[]): Piece[] => rows.map((r) => ({ qty: n(r.qty), l: n(r.l), w: n(r.w), h: n(r.h), kg: n(r.kg) }));

/** Bảng nhập kiện hàng (số kiện, kích thước cm, kg/kiện), thêm/xóa dòng. */
export default function PieceTable({ rows, onChange, label }: { rows: PieceRow[]; onChange: (rows: PieceRow[]) => void; label: string }) {
  const { L } = useLang();
  const set = (i: number, k: keyof Piece) => (e: React.ChangeEvent<HTMLInputElement>) =>
    onChange(rows.map((x, j) => (j === i ? { ...x, [k]: e.target.value } : x)));
  return (
    <>
      <div style={{ overflowX: "auto" }}>
        <table className="t">
          <thead><tr><th className="num">{L("Số kiện", "Pieces")}</th><th className="num">{L("Dài (cm)", "L (cm)")}</th><th className="num">{L("Rộng", "W")}</th><th className="num">{L("Cao", "H")}</th><th className="num">{L("Kg/kiện", "Kg/piece")}</th><th></th></tr></thead>
          <tbody>
            {rows.map((row, i) => (
              <tr key={i}>
                {(["qty", "l", "w", "h", "kg"] as const).map((k) => (
                  <td key={k}>
                    <input type="number" step="any" min="0" value={row[k]} onChange={set(i, k)} aria-label={`${label}: ${k} ${L("dòng", "row")} ${i + 1}`} style={{ width: "100%", minWidth: 52, padding: "6px" }} />
                  </td>
                ))}
                <td>{rows.length > 1 && <button type="button" className="btn ghost sm" onClick={() => onChange(rows.filter((_, j) => j !== i))} aria-label={`${L("Xóa dòng", "Delete row")} ${i + 1}`}>✕</button>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p><button type="button" className="btn ghost sm" onClick={() => onChange([...rows, { qty: "1", l: "", w: "", h: "", kg: "" }])}>{L("+ Thêm loại kiện", "+ Add piece type")}</button></p>
    </>
  );
}
