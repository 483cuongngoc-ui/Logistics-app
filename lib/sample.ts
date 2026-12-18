// Dữ liệu mẫu (GIẢ ĐỊNH) để thử dashboard. Ngày tính tương đối so với hôm nay.
const day = 86400000;
const d = (offset: number) => {
  const t = new Date(Date.now() + offset * day);
  return new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth(), t.getUTCDate()));
};
const range = (n: number) => Array.from({ length: n }, (_, i) => i + 1);

export function sampleShipments() {
  return withStepDates([
    {
      docsReceived: 11,
      data: { code: "MAU-NK-001", direction: "IMPORT", mode: "SEA", incoterm: "FOB", origin: "Thượng Hải (CNSHA)", destination: "Cát Lái (VNCLI)", partner: "Công ty A (Trung Quốc)", cargo: "Linh kiện điện tử", hsCode: "8536.69", equipment: "1x40HC", etd: d(-130), eta: d(-122), actualArrival: d(-123), invoiceValue: 20000, freight: 1200, insurance: 30, otherCosts: 450, dutyRate: 10, vatRate: 10, exchangeRate: 25000, notes: "Số liệu giả định", completedSteps: range(16) },
    },
    {
      docsReceived: 11,
      data: { code: "MAU-NK-002", direction: "IMPORT", mode: "AIR", incoterm: "FCA", origin: "Incheon (ICN)", destination: "Tân Sơn Nhất (SGN)", partner: "Công ty B (Hàn Quốc)", cargo: "Mỹ phẩm", hsCode: "3304.99", equipment: "320 kg", etd: d(-95), eta: d(-94), actualArrival: d(-94), invoiceValue: 15000, freight: 1100, insurance: 25, otherCosts: 180, dutyRate: 20, vatRate: 10, exchangeRate: 25000, notes: "Số liệu giả định", completedSteps: range(16) },
    },
    {
      docsReceived: 9,
      data: { code: "MAU-XK-001", direction: "EXPORT", mode: "SEA", incoterm: "CIF", origin: "Cái Mép (VNCMT)", destination: "Rotterdam (NLRTM)", partner: "Công ty C (Hà Lan)", cargo: "Cà phê Robusta", hsCode: "0901.11", equipment: "2x20DC", etd: d(-65), eta: d(-35), actualArrival: d(-31), invoiceValue: 48000, freight: 3600, insurance: 60, otherCosts: 520, dutyRate: 0, vatRate: 0, exchangeRate: 25000, notes: "Số liệu giả định", completedSteps: range(12) },
    },
    {
      docsReceived: 6,
      // Hạn hiệu lực giả định: minh họa thẻ "Chứng từ sắp hết hạn" trên Dashboard.
      docExpiry: { "Giấy chứng nhận xuất xứ": 4 },
      data: { code: "MAU-NK-003", direction: "IMPORT", mode: "SEA", incoterm: "CIF", origin: "Laem Chabang (THLCH)", destination: "Cát Lái (VNCLI)", partner: "Công ty D (Thái Lan)", cargo: "Nhựa nguyên sinh", hsCode: "3901.10", equipment: "2x40DC", etd: d(-8), eta: d(3), actualArrival: null, invoiceValue: 32000, freight: 900, insurance: 40, otherCosts: 600, dutyRate: 0, vatRate: 10, exchangeRate: 25000, notes: "Số liệu giả định – C/O form D hưởng thuế 0%", completedSteps: range(8) },
    },
    {
      docsReceived: 3,
      docExpiry: { "Booking Confirmation": -1 },
      data: { code: "MAU-XK-002", direction: "EXPORT", mode: "AIR", incoterm: "FCA", origin: "Nội Bài (HAN)", destination: "Narita (NRT)", partner: "Công ty E (Nhật Bản)", cargo: "Hàng may mặc", hsCode: "6205.20", equipment: "540 kg", etd: d(5), eta: d(6), actualArrival: null, invoiceValue: 22000, freight: 0, insurance: 0, otherCosts: 150, dutyRate: 0, vatRate: 0, exchangeRate: 25000, notes: "Số liệu giả định", completedSteps: range(4) },
    },
    {
      docsReceived: 10,
      data: { code: "MAU-NK-004", direction: "IMPORT", mode: "SEA", incoterm: "CFR", origin: "Busan (KRPUS)", destination: "Hải Phòng (VNHPH)", partner: "Công ty F (Hàn Quốc)", cargo: "Thép cuộn", hsCode: "7208.39", equipment: "3x20DC", etd: d(-40), eta: d(-33), actualArrival: d(-29), invoiceValue: 41000, freight: 1500, insurance: 55, otherCosts: 700, dutyRate: 5, vatRate: 10, exchangeRate: 25000, notes: "Số liệu giả định", completedSteps: range(16) },
    },
    {
      // Đã đến cảng nhưng chưa lấy hàng: minh họa cảnh báo DEM/DET trên Dashboard.
      docsReceived: 8,
      data: { code: "MAU-NK-005", direction: "IMPORT", mode: "SEA", incoterm: "FOB", origin: "Ningbo (CNNGB)", destination: "Cát Lái (VNCLI)", partner: "Công ty G (Trung Quốc)", cargo: "Đồ gia dụng", hsCode: "7323.93", equipment: "1x40HC", etd: d(-14), eta: d(-7), actualArrival: d(-6), invoiceValue: 26000, freight: 1300, insurance: 35, otherCosts: 480, dutyRate: 20, vatRate: 10, exchangeRate: 25000, notes: "Số liệu giả định – Free time: 5", completedSteps: range(11) },
    },
    {
      docsReceived: 8,
      data: { code: "MAU-NK-006", direction: "IMPORT", mode: "AIR", incoterm: "FCA", origin: "Frankfurt (FRA)", destination: "Tân Sơn Nhất (SGN)", partner: "Công ty H (Đức)", cargo: "Thiết bị đo lường", hsCode: "9031.80", equipment: "85 kg", etd: d(-2), eta: d(-1), actualArrival: d(-1), invoiceValue: 18000, freight: 950, insurance: 30, otherCosts: 120, dutyRate: 0, vatRate: 10, exchangeRate: 25000, notes: "Số liệu giả định", completedSteps: range(10) },
    },
  ]);
}

const iso = (x: Date) => x.toISOString().slice(0, 10);
const plus = (x: Date, n: number) => new Date(x.getTime() + n * day);

/** Ngày hết hạn giả định của chứng từ (khớp theo phần đầu tên), hoặc null. */
export function sampleDocExpiry(map: Partial<Record<string, number>> | undefined, name: string): Date | null {
  if (!map) return null;
  const key = Object.keys(map).find((k) => name.startsWith(k));
  const off = key === undefined ? undefined : map[key];
  return off === undefined ? null : d(off);
}

/** Ngày hoàn thành giả định cho từng bước, bám theo ETD và ngày đến; không vượt quá hôm nay. */
function withStepDates<T extends { data: { direction: string; etd: Date | null; eta: Date | null; actualArrival: Date | null; completedSteps: number[] } }>(list: T[]) {
  const today = d(0);
  return list.map((x) => {
    const { direction, etd, eta, actualArrival, completedSteps } = x.data;
    const arr = actualArrival ?? eta ?? today;
    const dep = etd ?? arr;
    const offset = direction === "IMPORT"
      ? (n: number) => (n <= 6 ? plus(dep, (n - 7) * 3) : n <= 8 ? plus(dep, n - 6) : plus(arr, [-1, 0, 1, 2, 3, 3, 5, 7][n - 9]))
      : (n: number) => (n <= 8 ? plus(dep, (n - 9) * 2) : plus(dep, (n - 9) * 3));
    const stepDates: Record<string, string> = {};
    for (const n of completedSteps) {
      const t = offset(n);
      stepDates[String(n)] = iso(t > today ? today : t);
    }
    return { ...x, data: { ...x.data, stepDates } };
  });
}

const dd = (n: number) => {
  const t = new Date();
  return new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth(), t.getUTCDate() + n));
};

/** Công nợ mẫu (số liệu giả định) cho vài lô, để thẻ “Công nợ đến hạn” có dữ liệu minh họa. */
export function samplePayments(code: string) {
  const P = (kind: string, party: string, description: string, amount: number, currency: string, method: string, due: number, paid?: number) =>
    ({ kind, party, description, amount, currency, method, dueDate: dd(due), paidAt: paid == null ? null : dd(paid) });
  const map: Record<string, ReturnType<typeof P>[]> = {
    "MAU-NK-003": [
      P("PAYABLE", "Công ty D (Thái Lan)", "Tiền hàng – thanh toán L/C trả ngay", 32000, "USD", "L/C", 5),
      P("PAYABLE", "Forwarder (giả định)", "Local charges + phí D/O", 6500000, "VND", "T/T", 4),
    ],
    "MAU-XK-002": [
      P("RECEIVABLE", "Công ty E (Nhật Bản)", "Đặt cọc 30%", 6600, "USD", "T/T", -10, -9),
      P("RECEIVABLE", "Công ty E (Nhật Bản)", "70% còn lại sau khi giao hàng", 15400, "USD", "T/T", 20),
    ],
    "MAU-NK-005": [P("PAYABLE", "Hãng tàu (giả định)", "Cước O/F + THC", 1300, "USD", "T/T", -2)],
    "MAU-XK-001": [P("RECEIVABLE", "Công ty C (Hà Lan)", "Tiền hàng – D/P", 48000, "USD", "D/P", -40, -33)],
  };
  return map[code] ?? [];
}
