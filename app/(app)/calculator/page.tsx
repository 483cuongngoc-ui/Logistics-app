import Calculator from "./Calculator";
import AirCalculator from "./AirCalculator";
import LclCalculator from "./LclCalculator";
import LoadCalculator from "./LoadCalculator";
import CurrencyConverter from "./CurrencyConverter";
import EtaEstimator, { type EtaInit } from "./EtaEstimator";
import { getL } from "@/lib/i18n-server";
import { requireEmail } from "@/lib/session";
import { prisma } from "@/lib/db";
import { routeStats } from "@/lib/eta";

type SP = { mode?: string; from?: string; to?: string; etd?: string; dir?: string };

export default async function CalculatorPage({ searchParams }: { searchParams: Promise<SP> }) {
  const { L } = await getL();
  const email = await requireEmail();
  const sp = await searchParams;
  const rows = await prisma.shipment.findMany({
    where: { userEmail: email, etd: { not: null }, actualArrival: { not: null } },
    select: { origin: true, destination: true, mode: true, etd: true, eta: true, actualArrival: true, isSample: true },
    take: 2000,
    orderBy: { etd: "desc" },
  });
  const history = routeStats(rows.map((r) => ({ origin: r.origin, destination: r.destination, mode: r.mode, etd: r.etd!, eta: r.eta, actual: r.actualArrival! })));
  const cut = (s?: string) => (s ?? "").slice(0, 80);
  const init: EtaInit = {
    mode: sp.mode === "AIR" ? "AIR" : sp.mode === "SEA" ? "SEA" : undefined,
    from: cut(sp.from), to: cut(sp.to),
    etd: /^\d{4}-\d{2}-\d{2}$/.test(sp.etd ?? "") ? sp.etd : undefined,
    direction: sp.dir === "IMPORT" ? "IMPORT" : sp.dir === "EXPORT" ? "EXPORT" : undefined,
  };
  return (
    <>
      <div className="page-head">
        <div>
          <h1>{L("Công cụ tính toán", "Calculators")}</h1>
          <p className="muted">{L("Thuế nhập khẩu, cước hàng không, cước đường biển hàng lẻ (LCL), ước tính thời gian giao hàng, xếp hàng vào container và quy đổi tiền tệ. Số mặc định là số liệu giả định.", "Import duty, air freight, sea LCL freight, delivery time estimate, container loading and currency conversion. Default figures are assumptions.")}</p>
          <p className="small"><a href="#thue">{L("Thuế", "Duty")}</a> · <a href="#cuoc-air">{L("Cước hàng không", "Air freight")}</a> · <a href="#cuoc-lcl">LCL</a> · <a href="#eta">{L("Thời gian giao hàng", "Delivery time")}</a> · <a href="#xephang">{L("Xếp hàng vào container", "Container loading")}</a> · <a href="#tygia">{L("Quy đổi tiền tệ", "Currency converter")}</a></p>
        </div>
      </div>
      <h2 id="thue">{L("1. Tính thuế nhập khẩu", "1. Import duty and VAT")}</h2>
      <Calculator />
      <h2 id="cuoc-air" style={{ marginTop: 32 }}>{L("2. Tính cước hàng không", "2. Air freight")}</h2>
      <AirCalculator />
      <h2 id="cuoc-lcl" style={{ marginTop: 32 }}>{L("3. Tính cước đường biển hàng lẻ (LCL)", "3. Sea LCL freight")}</h2>
      <LclCalculator />
      <h2 id="eta" style={{ marginTop: 32 }}>{L("4. Ước tính thời gian giao hàng (có trừ hao)", "4. Delivery time estimate (with buffer)")}</h2>
      <EtaEstimator key={JSON.stringify(init)} history={history} init={init} hasSample={rows.some((r) => r.isSample)} />
      <h2 id="xephang" style={{ marginTop: 32 }}>{L("5. Xếp hàng vào container (bao nhiêu thùng vừa 20'/40'/40HC)", "5. Container loading (cartons per 20'/40'/40HC)")}</h2>
      <LoadCalculator />
      <h2 id="tygia" style={{ marginTop: 32 }}>{L("6. Quy đổi tiền tệ", "6. Currency converter")}</h2>
      <CurrencyConverter />
    </>
  );
}
