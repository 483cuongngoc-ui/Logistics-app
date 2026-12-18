export interface CostInput {
  incoterm: string;
  invoiceValue: number;
  freight: number;
  insurance: number;
  otherCosts: number;
  dutyRate: number; // %
  vatRate: number; // %
}

/**
 * Trị giá tính thuế nhập khẩu (ước tính): giá hóa đơn + cước + bảo hiểm đến cửa khẩu nhập đầu tiên
 * nếu chưa nằm trong giá hóa đơn (theo nhóm Incoterms).
 */
export function calcImport(i: CostInput) {
  const addFreight = ["EXW", "FCA", "FAS", "FOB"].includes(i.incoterm);
  const addInsurance = addFreight || ["CFR", "CPT"].includes(i.incoterm);
  const customsValue = i.invoiceValue + (addFreight ? i.freight : 0) + (addInsurance ? i.insurance : 0);
  const duty = (customsValue * i.dutyRate) / 100;
  const vat = ((customsValue + duty) * i.vatRate) / 100;
  const buyerFreight = addFreight ? i.freight : 0;
  const buyerInsurance = addInsurance ? i.insurance : 0;
  const landedCost = i.invoiceValue + buyerFreight + buyerInsurance + i.otherCosts + duty;
  return { addFreight, addInsurance, customsValue, duty, vat, totalTax: duty + vat, buyerFreight, buyerInsurance, landedCost };
}

export function logisticsCost(s: { freight: number; insurance: number; otherCosts: number }) {
  return s.freight + s.insurance + s.otherCosts;
}

export const INCOTERM_NOTE: Record<string, string> = {
  EXW: "Người mua còn chịu chi phí nội địa và thủ tục xuất khẩu tại nước bán; cần cộng các chi phí này vào trị giá tính thuế.",
  DAP: "Giá hóa đơn đã gồm vận tải đến nơi đến; chi phí phát sinh sau khi nhập khẩu (nếu tách được) được trừ khỏi trị giá tính thuế.",
  DPU: "Giá hóa đơn đã gồm vận tải và dỡ hàng tại nơi đến; xem xét trừ chi phí sau nhập khẩu.",
  DDP: "Người bán chịu cả thuế nhập khẩu; người mua thường không phải nộp thuế.",
};

export const INCOTERM_NOTE_EN: Record<string, string> = {
  EXW: "The buyer also bears inland costs and export formalities in the seller's country; add these to the customs value.",
  DAP: "The invoice price includes carriage to destination; post-importation costs (if separately stated) are deducted from the customs value.",
  DPU: "The invoice price includes carriage and unloading at destination; consider deducting post-importation costs.",
  DDP: "The seller also pays import duties; the buyer normally pays no tax.",
};
