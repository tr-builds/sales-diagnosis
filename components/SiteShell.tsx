import Link from "next/link";
import { STORE_BADGE, STORE_FULL_NAME } from "@/lib/storeConfig";

const NAV = [
  { href: "/", label: "ダッシュボード", level: "I" },
  { href: "/products", label: "個別商品", level: "II" },
  { href: "/ads", label: "広告分析", level: "III" },
  { href: "/affiliate", label: "アフィリエイト", level: "" },
  { href: "/seo", label: "SEO・その他", level: "" },
  { href: "/rmail", label: "メルマガ", level: "" },
  { href: "/events", label: "イベント", level: "" },
  { href: "/promotions", label: "販促カレンダー", level: "" },
] as const;

export function SiteShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen flex bg-[var(--paper-warm)]">
      <aside className="hidden md:flex w-[232px] shrink-0 flex-col border-r border-[var(--sidebar-border)] bg-[var(--sidebar)] text-[var(--sidebar-foreground)]">
        <div className="px-5 pt-6 pb-5 border-b border-[var(--navy-dark)]">
          <Link href="/" className="block">
            <div className="flex items-center gap-2.5">
              <span className="inline-flex items-center justify-center w-8 h-8 rounded-md bg-[var(--orange)] text-white text-[14px] font-bold">
                {STORE_BADGE}
              </span>
              <div>
                <div className="text-[16px] font-bold text-white leading-none">売上診断</div>
                <div className="text-[10px] text-white/60 mt-1">Sales Diagnosis</div>
              </div>
            </div>
            <div className="mt-3 text-[11px] text-white/70">{STORE_FULL_NAME}</div>
          </Link>
        </div>

        <nav className="flex-1 px-2.5 py-4 overflow-y-auto">
          <div className="px-3 mb-2.5 text-[10px] font-semibold tracking-wider uppercase text-white/50">
            ドリルダウン
          </div>
          <ul className="space-y-0.5">
            {NAV.map((item) => (
              <li key={item.href}>
                <Link
                  href={item.href}
                  className="group flex items-center gap-2.5 px-3 py-2 rounded-md hover:bg-[var(--sidebar-accent)] transition-colors"
                >
                  <span className="w-5 text-[10px] font-bold text-white/40">
                    {item.level || "·"}
                  </span>
                  <span className="text-[13px] text-white/90 font-medium leading-tight group-hover:text-white">
                    {item.label}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </nav>

        <div className="px-5 py-4 border-t border-[var(--navy-dark)]">
          <div className="text-[10px] font-semibold tracking-wider uppercase text-white/40">
            設計原則
          </div>
          <p className="mt-1.5 text-[11px] text-white/60 leading-relaxed">
            数値で語らせる。<br />ラベルで断定しない。
          </p>
        </div>
      </aside>

      <main className="flex-1 min-w-0 bg-[var(--paper-warm)]">{children}</main>
    </div>
  );
}
