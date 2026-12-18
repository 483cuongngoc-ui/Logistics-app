// Tọa độ GẦN ĐÚNG (độ thập phân) của các cảng biển (mã UN/LOCODE 5 ký tự) và sân bay (mã IATA 3 ký tự)
// thường gặp, dùng để vẽ bản đồ tuyến. Không dùng cho mục đích hàng hải / hàng không.
export type Place = { name: string; lat: number; lon: number; kind: "SEA" | "AIR" };

const P = (name: string, lat: number, lon: number): Place => ({ name, lat, lon, kind: "SEA" });
const A = (name: string, lat: number, lon: number): Place => ({ name, lat, lon, kind: "AIR" });

export const PLACES: Record<string, Place> = {
  // Cảng biển Việt Nam
  VNCLI: P("Cát Lái", 10.76, 106.79),
  VNSGN: P("Cảng Sài Gòn", 10.77, 106.71),
  VNCMT: P("Cái Mép – Thị Vải", 10.53, 107.03),
  VNVUT: P("Vũng Tàu", 10.35, 107.07),
  VNHPH: P("Hải Phòng", 20.86, 106.68),
  VNDAD: P("Đà Nẵng (Tiên Sa)", 16.12, 108.21),
  VNUIH: P("Quy Nhơn", 13.77, 109.24),
  // Đông Bắc Á
  CNSHA: P("Thượng Hải", 31.23, 121.49),
  CNNGB: P("Ninh Ba", 29.87, 121.55),
  CNSZX: P("Thâm Quyến", 22.52, 113.9),
  CNCAN: P("Quảng Châu", 23.1, 113.3),
  CNXMN: P("Hạ Môn", 24.45, 118.08),
  CNTAO: P("Thanh Đảo", 36.07, 120.32),
  CNTSN: P("Thiên Tân", 39.0, 117.7),
  HKHKG: P("Hồng Kông", 22.3, 114.17),
  TWKHH: P("Cao Hùng", 22.61, 120.28),
  KRPUS: P("Busan", 35.1, 129.04),
  KRINC: P("Incheon (cảng)", 37.45, 126.6),
  JPTYO: P("Tokyo", 35.62, 139.78),
  JPYOK: P("Yokohama", 35.45, 139.65),
  JPOSA: P("Osaka", 34.65, 135.43),
  JPNGO: P("Nagoya", 35.08, 136.88),
  // Đông Nam Á, Nam Á, Trung Đông
  THLCH: P("Laem Chabang", 13.08, 100.88),
  THBKK: P("Bangkok (cảng)", 13.7, 100.57),
  SGSIN: P("Singapore", 1.26, 103.84),
  MYPKG: P("Port Klang", 3.0, 101.39),
  MYTPP: P("Tanjung Pelepas", 1.36, 103.55),
  IDTPP: P("Tanjung Priok (Jakarta)", -6.1, 106.88),
  PHMNL: P("Manila", 14.6, 120.96),
  KHKOS: P("Sihanoukville", 10.64, 103.5),
  KHPNH: P("Phnom Penh (cảng)", 11.57, 104.92),
  INNSA: P("Nhava Sheva", 18.95, 72.95),
  INMAA: P("Chennai", 13.1, 80.3),
  LKCMB: P("Colombo", 6.95, 79.85),
  AEJEA: P("Jebel Ali", 25.01, 55.06),
  // Châu Âu
  NLRTM: P("Rotterdam", 51.95, 4.14),
  DEHAM: P("Hamburg", 53.54, 9.97),
  BEANR: P("Antwerp", 51.26, 4.4),
  GBFXT: P("Felixstowe", 51.95, 1.32),
  FRLEH: P("Le Havre", 49.48, 0.12),
  ESVLC: P("Valencia", 39.44, -0.32),
  ITGOA: P("Genoa", 44.4, 8.92),
  // Bắc Mỹ, châu Đại Dương
  USLAX: P("Los Angeles", 33.73, -118.26),
  USLGB: P("Long Beach", 33.75, -118.2),
  USOAK: P("Oakland", 37.8, -122.32),
  USSEA: P("Seattle", 47.58, -122.35),
  USNYC: P("New York – New Jersey", 40.67, -74.05),
  USSAV: P("Savannah", 32.08, -81.09),
  USHOU: P("Houston", 29.73, -95.27),
  CAVAN: P("Vancouver", 49.29, -123.1),
  AUSYD: P("Sydney (cảng)", -33.97, 151.22),
  AUMEL: P("Melbourne", -37.84, 144.92),

  // Sân bay
  SGN: A("Tân Sơn Nhất", 10.82, 106.66),
  HAN: A("Nội Bài", 21.22, 105.81),
  DAD: A("Đà Nẵng", 16.04, 108.2),
  CXR: A("Cam Ranh", 11.99, 109.22),
  PVG: A("Phố Đông (Thượng Hải)", 31.14, 121.81),
  PEK: A("Bắc Kinh Thủ Đô", 40.08, 116.58),
  CAN: A("Bạch Vân (Quảng Châu)", 23.39, 113.3),
  SZX: A("Thâm Quyến", 22.64, 113.81),
  HKG: A("Hồng Kông", 22.31, 113.92),
  TPE: A("Đào Viên (Đài Bắc)", 25.08, 121.23),
  ICN: A("Incheon", 37.46, 126.44),
  NRT: A("Narita", 35.77, 140.39),
  HND: A("Haneda", 35.55, 139.78),
  KIX: A("Kansai", 34.43, 135.24),
  BKK: A("Suvarnabhumi", 13.69, 100.75),
  SIN: A("Changi", 1.36, 103.99),
  KUL: A("Kuala Lumpur", 2.74, 101.7),
  CGK: A("Soekarno–Hatta", -6.13, 106.66),
  MNL: A("Manila", 14.51, 121.02),
  DEL: A("New Delhi", 28.56, 77.1),
  BOM: A("Mumbai", 19.09, 72.87),
  DXB: A("Dubai", 25.25, 55.36),
  DOH: A("Doha", 25.27, 51.61),
  IST: A("Istanbul", 41.26, 28.74),
  FRA: A("Frankfurt", 50.04, 8.56),
  AMS: A("Amsterdam Schiphol", 52.31, 4.77),
  CDG: A("Paris Charles de Gaulle", 49.01, 2.55),
  LHR: A("London Heathrow", 51.47, -0.45),
  LUX: A("Luxembourg", 49.63, 6.21),
  LAX: A("Los Angeles", 33.94, -118.41),
  ORD: A("Chicago O'Hare", 41.98, -87.9),
  JFK: A("New York JFK", 40.64, -73.78),
  ANC: A("Anchorage", 61.17, -150.0),
  SYD: A("Sydney", -33.94, 151.18),
};

/** Lấy mã cảng / sân bay trong chuỗi như "Cát Lái (VNCLI)" hoặc "SGN". Trả về null nếu không thấy. */
export function placeCode(text: string | null | undefined): string | null {
  if (!text) return null;
  const t = text.trim().toUpperCase();
  const m = t.match(/\(([A-Z]{2}[A-Z0-9]{3}|[A-Z]{3})\)\s*$/);
  if (m) return m[1];
  if (/^([A-Z]{2}[A-Z0-9]{3}|[A-Z]{3})$/.test(t)) return t;
  return null;
}

export type Located = { code: string; name: string; lat: number; lon: number; custom: boolean };

/** Tọa độ của một điểm: ưu tiên tọa độ người dùng tự nhập, sau đó danh sách có sẵn. */
export function locate(text: string | null | undefined, custom: Map<string, { lat: number; lon: number }>): Located | null {
  const code = placeCode(text);
  if (!code) return null;
  const label = (text ?? "").replace(/\s*\([^)]*\)\s*$/, "").trim();
  const c = custom.get(code);
  if (c) return { code, name: label || code, lat: c.lat, lon: c.lon, custom: true };
  const p = PLACES[code];
  if (p) return { code, name: label || p.name, lat: p.lat, lon: p.lon, custom: false };
  return null;
}
