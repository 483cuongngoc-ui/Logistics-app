import Link from "next/link";
export default function NotFound() {
  return (<main><div className="card empty"><h1>Không tìm thấy trang</h1><Link className="btn" href="/dashboard">Về Dashboard</Link></div></main>);
}
