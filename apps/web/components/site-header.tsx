"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { SessionNav } from "@/components/session-nav";

const navItems = [
  { href: "/", label: "首页" },
  { href: "/resources", label: "资源库" },
  { href: "/tags", label: "标签" },
  { href: "/import", label: "导入" },
  { href: "/library", label: "个人库" },
];

export function SiteHeader() {
  const pathname = usePathname();

  return (
    <header className="sticky top-4 z-40 px-4 sm:px-6 xl:px-10">
      <div className="glass-panel mx-auto max-w-[1680px] px-5 py-4 sm:px-6 xl:px-8">
        <div className="flex items-center justify-between gap-4">
          <Link href="/" className="flex min-w-0 items-center gap-4">
            <div className="surface-panel flex h-12 w-12 shrink-0 items-center justify-center rounded-full">
              <span className="text-sm font-bold text-white">TR</span>
            </div>
            <div className="min-w-0">
              <p className="eyebrow text-[0.62rem]">Technical Resource Repository</p>
              <p className="mt-1 truncate text-lg font-semibold text-white">技术资源仓库</p>
            </div>
          </Link>

          <div className="flex items-center gap-2">
            <nav className="hidden items-center gap-2 lg:flex">
              {navItems.map((item) => {
                const isActive = pathname === item.href;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={`px-4 py-2 text-sm transition ${isActive ? "chip is-accent" : "chip"}`}
                  >
                    {item.label}
                  </Link>
                );
              })}
            </nav>

            <SessionNav />
          </div>
        </div>
      </div>
    </header>
  );
}
