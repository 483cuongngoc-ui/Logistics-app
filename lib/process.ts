import type { Lang } from "./i18n";

export type Direction = "IMPORT" | "EXPORT";
export type Mode = "SEA" | "AIR";

export const DIRECTION_LABEL: Record<string, string> = { IMPORT: "Nhập khẩu", EXPORT: "Xuất khẩu" };
export const MODE_LABEL: Record<string, string> = { SEA: "Đường biển", AIR: "Hàng không" };
const DIRECTION_EN: Record<string, string> = { IMPORT: "Import", EXPORT: "Export" };
const MODE_EN: Record<string, string> = { SEA: "Sea freight", AIR: "Air freight" };
export const dirLabel = (d: string, lang: Lang = "vi") => (lang === "en" ? DIRECTION_EN : DIRECTION_LABEL)[d] ?? d;
export const modeLabel = (m: string, lang: Lang = "vi") => (lang === "en" ? MODE_EN : MODE_LABEL)[m] ?? m;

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
export function getSteps(direction: string, mode: string, lang: Lang = "vi"): string[] {
  if (lang === "en") return stepsEn(direction, mode);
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

function stepsEn(direction: string, mode: string): string[] {
  const sea = mode === "SEA";
  const doc = sea ? "the bill of lading (B/L)" : "the air waybill (AWB)";
  const vehicle = sea ? "vessel" : "aircraft";
  if (direction === "EXPORT") {
    return [
      "Sign the sales contract, confirm the order",
      "Check commodity regulations, HS code, export licence (if any)",
      "Receive the deposit / receive and check the L/C",
      `Book space with the ${sea ? "shipping line" : "airline"} or receive the booking from the buyer (per Incoterms)`,
      "Prepare, pack and mark the goods",
      sea ? "Pick up the empty container, stuff and seal it" : "Weigh, measure, label and deliver goods to the air cargo terminal",
      "Export customs declaration and clearance",
      sea ? "Gate in the container at the CY before closing time, send SI and VGM" : "Hand over to the airline/forwarder, security screening",
      `Goods loaded on the ${vehicle}, receive ${doc}`,
      "Obtain C/O and other certificates (phytosanitary, quality, insurance for CIF/CIP)",
      "Send the document set to the buyer or present it to the bank",
      "Collect payment, file the shipment records",
    ];
  }
  return [
    "Sign the sales contract (state the Incoterm and named place)",
    "Check commodity regulations: HS code, duty rates, licences, specialised inspection, C/O form",
    "Pay per contract: telegraphic transfer (T/T) or open an L/C",
    `Book space with the ${sea ? "shipping line" : "airline"} via a forwarder (if the buyer arranges freight), notify the seller`,
    sea ? "Seller stuffs the goods, clears export customs, gates in the container" : "Seller delivers to the airline, clears export customs",
    `Goods loaded on the ${vehicle}, ${doc} issued`,
    "Buy cargo insurance (if borne by the buyer)",
    "Receive the documents (invoice, packing list, transport document, C/O…) and the pre-alert",
    sea ? "Receive the Arrival Notice, pay freight and local charges" : "Receive the arrival notice, pay freight and airport charges",
    sea ? "Get the Delivery Order (D/O): surrender the original B/L or telex release" : "Get the D/O from the forwarder/airline",
    "Import customs declaration (VNACCS/VCIS), receive the inspection channel",
    "Pay import duty and VAT; specialised inspection, physical inspection (if any)",
    sea ? "Customs clearance, pay port charges, take the container out of the port" : "Customs clearance, collect goods at the air cargo terminal",
    "Truck to the warehouse, check quantity and quality",
    sea ? "Return the empty container on time, get the deposit back" : "Reconcile and pay service charges",
    "Complete payment, file the shipment records",
  ];
}

/** Tên tiếng Anh của các chứng từ mặc định (tên lưu trong cơ sở dữ liệu là tiếng Việt). */
const DOC_EN: Record<string, string> = {
  "Hợp đồng ngoại thương (Sales Contract)": "Sales Contract",
  "Hóa đơn thương mại (Commercial Invoice)": "Commercial Invoice",
  "Phiếu đóng gói (Packing List)": "Packing List",
  "Vận đơn đường biển (B/L)": "Bill of Lading (B/L)",
  "Vận đơn hàng không (AWB)": "Air Waybill (AWB)",
  "Giấy chứng nhận xuất xứ (C/O)": "Certificate of Origin (C/O)",
  "Chứng thư bảo hiểm (Insurance Certificate)": "Insurance Certificate",
  "Tờ khai hải quan xuất khẩu": "Export customs declaration",
  "Booking Confirmation": "Booking Confirmation",
  "Chi tiết làm vận đơn (SI) và VGM": "Shipping Instructions (SI) and VGM",
  "Chứng thư bảo hiểm (người mua mua)": "Insurance Certificate (bought by buyer)",
  "Chứng thư bảo hiểm (người bán cung cấp)": "Insurance Certificate (provided by seller)",
  "Giấy báo hàng đến (Arrival Notice)": "Arrival Notice",
  "Thông báo hàng đến": "Arrival notice",
  "Lệnh giao hàng (D/O)": "Delivery Order (D/O)",
  "Tờ khai hải quan nhập khẩu": "Import customs declaration",
  "Chứng từ nộp thuế": "Tax payment receipt",
};
/** Tên chứng từ để hiển thị: dịch tên mặc định, giữ nguyên tên người dùng tự đặt. */
export const docName = (name: string, lang: Lang = "vi") => (lang === "en" ? DOC_EN[name] ?? name : name);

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

export function progress(completed: number[], total: number, lang: Lang = "vi") {
  const done = completed.filter((s) => s >= 1 && s <= total).length;
  const en = lang === "en";
  const label = done === 0 ? (en ? "Not started" : "Chưa bắt đầu") : done >= total ? (en ? "Completed" : "Hoàn tất") : en ? "In progress" : "Đang xử lý";
  return { done, total, pct: total ? Math.round((done / total) * 100) : 0, label };
}
