import Link from "next/link";
import { getL } from "@/lib/i18n-server";
export default async function NotFound() {
  const { L } = await getL(true);
  return (<main><div className="card empty"><h1>{L("Không tìm thấy trang", "Page not found")}</h1><Link className="btn" href="/dashboard">{L("Về Dashboard", "Back to Dashboard")}</Link></div></main>);
}
