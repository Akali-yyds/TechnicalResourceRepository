import type { ReactNode } from "react";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";

export function AppShell({ children }: { children: ReactNode }) {
  return (
    <div className="page-shell">
      <div className="mesh-orb left-[4%] top-[10%] h-72 w-72 bg-white/10" />
      <div className="mesh-orb right-[6%] top-[16%] h-96 w-96 bg-white/6 [animation-delay:0.4s]" />
      <div className="mesh-orb bottom-[8%] left-[34%] h-80 w-80 bg-white/5 [animation-delay:0.7s]" />

      <div className="relative min-h-screen pb-12">
        <SiteHeader />
        <main className="mx-auto max-w-[1680px] px-4 pt-8 sm:px-6 xl:px-10">{children}</main>
        <SiteFooter />
      </div>
    </div>
  );
}
