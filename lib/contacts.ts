import type { Lang } from "./i18n";

export const CONTACT_KINDS = ["SHIPPER", "CONSIGNEE", "SUPPLIER", "CUSTOMER", "FORWARDER", "CARRIER", "BROKER", "TRUCKING", "BANK", "OTHER"] as const;

const LABEL: Record<string, [string, string]> = {
  SHIPPER: ["Người gửi hàng (Shipper)", "Shipper"],
  CONSIGNEE: ["Người nhận hàng (Consignee)", "Consignee"],
  SUPPLIER: ["Nhà cung cấp", "Supplier"],
  CUSTOMER: ["Khách hàng", "Customer"],
  FORWARDER: ["Forwarder", "Forwarder"],
  CARRIER: ["Hãng tàu / hãng bay", "Carrier / airline"],
  BROKER: ["Đại lý hải quan", "Customs broker"],
  TRUCKING: ["Nhà xe / vận tải nội địa", "Trucking"],
  BANK: ["Ngân hàng", "Bank"],
  OTHER: ["Khác", "Other"],
};

export const contactKind = (k: string, lang: Lang = "vi") => (LABEL[k] ?? LABEL.OTHER)[lang === "en" ? 1 : 0];
export const isKind = (k: string) => (CONTACT_KINDS as readonly string[]).includes(k);

/** Địa chỉ nhiều dòng để in lên chứng từ. */
export const contactBlock = (c?: { name: string; address: string; country: string; taxId: string; contactName: string; phone: string; email: string } | null, taxLabel = "Tax ID") =>
  c
    ? [c.name, c.address, c.country, c.taxId && `${taxLabel}: ${c.taxId}`, [c.contactName, c.phone, c.email].filter(Boolean).join(" · ")].filter(Boolean).join("\n")
    : "";
