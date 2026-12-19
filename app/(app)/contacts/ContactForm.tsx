import Link from "next/link";
import { CONTACT_KINDS, contactKind } from "@/lib/contacts";
import type { Lang } from "@/lib/i18n";
import { mkL } from "@/lib/i18n";
import { saveContact } from "./actions";

type C = { id: string; kind: string; name: string; address: string; country: string; taxId: string; contactName: string; phone: string; email: string; note: string };

export default function ContactForm({ c, lang, back, defaultKind }: { c?: C | null; lang: Lang; back?: string; defaultKind?: string }) {
  const L = mkL(lang);
  return (
    <form action={saveContact} className="f" key={c?.id ?? "new"}>
      {c && <input type="hidden" name="id" value={c.id} />}
      {back && <input type="hidden" name="back" value={back} />}
      <div className="fields">
        <label>{L("Vai trò", "Role")}
          <select name="kind" defaultValue={c?.kind ?? defaultKind ?? "CUSTOMER"}>{CONTACT_KINDS.map((k) => <option key={k} value={k}>{contactKind(k, lang)}</option>)}</select>
        </label>
        <label>{L("Tên công ty", "Company name")}<input name="name" required defaultValue={c?.name} placeholder="ABC TRADING CO., LTD" /></label>
        <label className="wide">{L("Địa chỉ (in trên chứng từ)", "Address (printed on documents)")}<textarea name="address" rows={2} defaultValue={c?.address} /></label>
        <label>{L("Quốc gia", "Country")}<input name="country" defaultValue={c?.country} placeholder="VIETNAM" /></label>
        <label>{L("Mã số thuế", "Tax ID")}<input name="taxId" defaultValue={c?.taxId} /></label>
        <label>{L("Người liên hệ", "Contact person")}<input name="contactName" defaultValue={c?.contactName} /></label>
        <label>{L("Điện thoại", "Phone")}<input name="phone" type="tel" defaultValue={c?.phone} /></label>
        <label>Email<input name="email" type="email" defaultValue={c?.email} /></label>
        <label className="wide">{L("Ghi chú (điều khoản, tài khoản ngân hàng, giờ làm việc…)", "Notes (terms, bank account, office hours…)")}<textarea name="note" rows={2} defaultValue={c?.note} /></label>
      </div>
      <div className="inline">
        <button className="btn" type="submit">{L("Lưu", "Save")}</button>
        {c && <Link className="btn ghost" href="/contacts">{L("Hủy", "Cancel")}</Link>}
      </div>
    </form>
  );
}
