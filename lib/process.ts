export type Direction = "IMPORT" | "EXPORT";
export type Mode = "SEA" | "AIR";

export const DIRECTION_LABEL: Record<string, string> = { IMPORT: "Nhập khẩu", EXPORT: "Xuất khẩu" };
export const MODE_LABEL: Record<string, string> = { SEA: "Đường biển", AIR: "Hàng không" };

export const INCOTERMS = [
  { code: "EXW", group: "Mọi phương thức" },
  { code: "FCA", group: "Mọi phương thức" },
  { code: "CPT", group: "Mọi phương thức" },
  { code: "CIP", group: "Mọi phương thức" },
  { code: "DAP", group: "Mọi phương thức" },
  { code: "DPU", group: "Mọi phương thức" },
  { code: "DDP", group: "Mọi phương thức" },
  { code: "FAS", group: "Chỉ đường biển" },
  { code: "FOB", group: "Chỉ đường biển" },
  { code: "CFR", group: "Chỉ đường biển" },
  { code: "CIF", group: "Chỉ đường biển" },
];
export const SEA_ONLY = ["FAS", "FOB", "CFR", "CIF"];

/** Các bước quy trình theo chiều hàng và phương thức vận tải. */
export function getSteps(direction: string, mode: string): string[] {
  const sea = mode === "SEA";
  const doc = sea ? "vận đơn (B/L)" : "vận đơn hàng không (AWB)";
  const vehicle = sea ? "tàu" : "máy bay";
  if (direction === "EXPORT") {
    return [
      "Ký hợp đồng ngoại thương, xác nhận đơn hàng",
      "Kiểm tra chính sách mặt hàng, mã HS, giấy phép xuất khẩu (nếu có)",
      "Nhận tiền đặt cọc / nhận và kiểm tra L/C",
      `Đặt chỗ (booking) với ${sea ? "hãng tàu" : "hãng bay"} hoặc nhận booking từ người mua (tùy Incoterms)`,
      "Chuẩn bị hàng, đóng gói, kẻ ký mã hiệu",
      sea ? "Lấy container rỗng, đóng hàng, niêm phong (seal)" : "Cân, đo kích thước, dán nhãn, đưa hàng đến kho hàng không",
      "Khai hải quan xuất khẩu, thông quan",
      sea ? "Hạ container tại bãi (CY) trước closing time, gửi SI và VGM" : "Giao hàng cho hãng bay/forwarder, soi chiếu an ninh",
      `Hàng lên ${vehicle}, nhận ${doc}`,
      "Xin C/O và các chứng thư khác (kiểm dịch, chất lượng, bảo hiểm nếu CIF/CIP)",
      "Gửi bộ chứng từ cho người mua hoặc xuất trình ngân hàng",
      "Thu tiền, lưu hồ sơ lô hàng",
    ];
  }
  return [
    "Ký hợp đồng ngoại thương (ghi rõ Incoterms và địa điểm)",
    "Kiểm tra chính sách mặt hàng: mã HS, thuế suất, giấy phép, kiểm tra chuyên ngành, loại C/O",
    "Thanh toán theo hợp đồng: chuyển tiền (T/T) hoặc mở L/C",
    `Đặt chỗ với ${sea ? "hãng tàu" : "hãng bay"} qua forwarder (nếu người mua thuê vận tải), báo cho người bán`,
    sea ? "Người bán đóng hàng, thông quan xuất khẩu, hạ container tại bãi" : "Người bán giao hàng cho hãng bay, thông quan xuất khẩu",
    `Hàng lên ${vehicle}, phát hành ${doc}`,
    "Mua bảo hiểm hàng hóa (nếu người mua chịu)",
    "Nhận bộ chứng từ (Invoice, Packing List, vận đơn, C/O…) và thông báo trước (pre-alert)",
    sea ? "Nhận Giấy báo hàng đến (Arrival Notice), thanh toán cước và phí địa phương" : "Nhận thông báo hàng đến, thanh toán cước và phí tại sân bay",
    sea ? "Lấy Lệnh giao hàng (D/O): xuất trình B/L gốc hoặc điện giao hàng" : "Lấy D/O tại forwarder/hãng bay",
    "Khai hải quan nhập khẩu (VNACCS/VCIS), nhận phân luồng",
    "Nộp thuế nhập khẩu, thuế GTGT; kiểm tra chuyên ngành, kiểm hóa (nếu có)",
    sea ? "Thông quan, thanh toán phí cảng, lấy container ra khỏi cảng" : "Thông quan, nhận hàng tại kho hàng không",
    "Vận chuyển về kho, kiểm tra số lượng và chất lượng",
    sea ? "Trả container rỗng đúng hạn, nhận lại tiền cược" : "Đối chiếu, thanh toán các phí dịch vụ",
    "Hoàn tất thanh toán, lưu hồ sơ lô hàng",
  ];
}

/** Danh sách chứng từ mặc định cho lô hàng mới. */
export function defaultDocuments(direction: string, mode: string, incoterm: string): string[] {
  const docs = [
    "Hợp đồng ngoại thương (Sales Contract)",
    "Hóa đơn thương mại (Commercial Invoice)",
    "Phiếu đóng gói (Packing List)",
    mode === "SEA" ? "Vận đơn đường biển (B/L)" : "Vận đơn hàng không (AWB)",
    "Giấy chứng nhận xuất xứ (C/O)",
  ];
  const buyerInsures = !["CIF", "CIP", "DAP", "DPU", "DDP"].includes(incoterm);
  if (direction === "EXPORT") {
    if (["CIF", "CIP"].includes(incoterm)) docs.push("Chứng thư bảo hiểm (Insurance Certificate)");
    docs.push("Tờ khai hải quan xuất khẩu", "Booking Confirmation");
    if (mode === "SEA") docs.push("Chi tiết làm vận đơn (SI) và VGM");
  } else {
    docs.push(buyerInsures ? "Chứng thư bảo hiểm (người mua mua)" : "Chứng thư bảo hiểm (người bán cung cấp)");
    docs.push(mode === "SEA" ? "Giấy báo hàng đến (Arrival Notice)" : "Thông báo hàng đến");
    docs.push("Lệnh giao hàng (D/O)", "Tờ khai hải quan nhập khẩu", "Chứng từ nộp thuế");
  }
  return docs;
}

export function progress(completed: number[], total: number) {
  const done = completed.filter((s) => s >= 1 && s <= total).length;
  const label = done === 0 ? "Chưa bắt đầu" : done >= total ? "Hoàn tất" : "Đang xử lý";
  return { done, total, pct: total ? Math.round((done / total) * 100) : 0, label };
}
