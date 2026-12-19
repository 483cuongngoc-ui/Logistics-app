"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";

export interface NavItem { href: string; icon: string; label: string }

/** Menu chính: có biểu tượng và tô sáng trang đang mở để dễ tìm. */
export default function NavLinks({ items }: { items: NavItem[] }) {
  const path = usePathname();
  return (
    <nav aria-label="Menu">
      {items.map((i) => {
        const on = path === i.href || path.startsWith(i.href + "/");
        return (
          <Link key={i.href} href={i.href} className={on ? "on" : undefined} aria-current={on ? "page" : undefined}>
            <span aria-hidden="true" className="ni">{i.icon}</span>{i.label}
          </Link>
        );
      })}
    </nav>
  );
}
