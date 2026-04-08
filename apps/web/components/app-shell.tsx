import Link from "next/link";
import type { ReactNode } from "react";

const navItems = [
  { href: "/", label: "首页" },
  { href: "/resources", label: "资源库" },
  { href: "/import", label: "导入" },
  { href: "/library", label: "我的资源" },
  { href: "/auth", label: "登录" },
];

export function AppShell({ children }: { children: ReactNode }) {
  return (
    <div className="page-shell">
      <div className="background-ribbon left-[8%] top-[12%] h-56 w-56 bg-emerald-300/12" />
      <div className="background-ribbon right-[10%] top-[22%] h-72 w-72 bg-cyan-400/10 [animation-delay:0.35s]" />
      <div className="background-ribbon bottom-[12%] left-[35%] h-64 w-64 bg-sky-500/10 [animation-delay:0.7s]" />

      <div className="relative mx-auto flex min-h-screen w-full max-w-7xl flex-col px-4 pb-12 pt-6 sm:px-6 lg:px-8">
        <header className="animated-entry glass-panel sticky top-4 z-20 mb-8 rounded-[28px] px-5 py-4" data-delay="0">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            <div className="space-y-1">
              <Link href="/" className="inline-flex items-center gap-3">
                <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-emerald-300/18 text-lg font-bold text-emerald-100 accent-ring">
                  TR
                </span>
                <div>
                  <p className="eyebrow text-[0.68rem]">Technical Resource Repository</p>
                  <h1 className="text-lg font-semibold text-white">技术资源仓库</h1>
                </div>
              </Link>
            </div>

            <nav className="flex flex-wrap items-center gap-2 text-sm text-white/75">
              {navItems.map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  className="rounded-full border border-white/8 bg-white/4 px-4 py-2 transition hover:border-emerald-300/30 hover:bg-white/8 hover:text-white"
                >
                  {item.label}
                </Link>
              ))}
            </nav>
          </div>
        </header>

        <main className="flex-1">{children}</main>
      </div>
    </div>
  );
}
