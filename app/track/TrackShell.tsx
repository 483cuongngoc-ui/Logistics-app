import Link from "next/link";
import LangSwitch from "@/components/LangSwitch";

/** Khung trang công khai cho khách hàng (không cần đăng nhập). */
export default function TrackShell({ children, title }: { children: React.ReactNode; title: string }) {
  return (
    <>
      <header className="nav">
        <div className="nav-inner">
          <Link href="/track" className="brand">⚓ Logistics Hub</Link>
          <span style={{ flex: 1, opacity: 0.8 }} className="small">{title}</span>
          <LangSwitch />
        </div>
      </header>
      <main style={{ maxWidth: 900 }}>{children}</main>
    </>
  );
}
