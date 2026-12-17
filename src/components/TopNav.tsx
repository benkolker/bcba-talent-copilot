"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Loader2, RotateCcw } from "lucide-react";
import { useToast } from "./ToastProvider";

const NAV_ITEMS = [
  { href: "/", label: "Overview" },
  { href: "/sourcing", label: "1. Find BCBAs" },
  { href: "/benchmarks", label: "2. ROI & Scoring" },
  { href: "/outreach", label: "3. Outreach" },
  { href: "/interviews/cand-01", label: "4. Interview", matchPrefix: "/interviews" },
];

export function TopNav() {
  const pathname = usePathname();
  const router = useRouter();
  const { toast } = useToast();
  const [aiStatus, setAiStatus] = useState<{
    liveAi: boolean;
    modeLabel: string;
  } | null>(null);
  const [resetting, setResetting] = useState(false);

  useEffect(() => {
    fetch("/api/status")
      .then((r) => r.json())
      .then((d) =>
        setAiStatus({ liveAi: Boolean(d.liveAi), modeLabel: d.modeLabel || "Demo Mode" })
      )
      .catch(() => setAiStatus({ liveAi: false, modeLabel: "Demo Mode" }));
  }, []);

  async function handleResetDemo() {
    setResetting(true);
    try {
      const res = await fetch("/api/reset-demo", { method: "POST" });
      if (res.ok) {
        toast({
          title: "Demo reset",
          description: "Restored 25 historical BCBAs and 8 RI/MA candidates.",
          variant: "success",
        });
        router.refresh();
        window.location.reload();
      } else {
        toast({
          title: "Reset failed",
          description: "Could not reset local database.",
          variant: "error",
        });
      }
    } catch {
      toast({
        title: "Reset failed",
        description: "Network error while resetting demo.",
        variant: "error",
      });
    } finally {
      setResetting(false);
    }
  }

  return (
    <header className="no-print sticky top-0 z-40 border-b border-slate-200 bg-white">
      <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
        <div className="flex min-w-0 items-center gap-6">
          <Link href="/" className="flex shrink-0 items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-md bg-[#0F2942] font-mono text-xs font-bold text-white">
              BT
            </span>
            <span className="whitespace-nowrap text-sm font-bold text-[#0F2942]">
              BCBA Talent Copilot
            </span>
          </Link>

          <nav className="hidden items-center gap-1 md:flex" aria-label="Primary navigation">
            {NAV_ITEMS.map((item) => {
              const isActive = item.matchPrefix
                ? pathname.startsWith(item.matchPrefix)
                : pathname === item.href;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`whitespace-nowrap rounded-md px-3 py-1.5 text-sm font-medium transition-colors ${
                    isActive
                      ? "bg-[#0F2942] text-white"
                      : "text-slate-700 hover:bg-slate-100 hover:text-[#0F2942]"
                  }`}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <button
            type="button"
            onClick={handleResetDemo}
            disabled={resetting}
            title="Reset demo data back to initial state"
            className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
          >
            {resetting ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin text-[#0284C7]" />
            ) : (
              <RotateCcw className="h-3.5 w-3.5 text-slate-500" />
            )}
            <span className="hidden sm:inline">Reset Demo</span>
          </button>

          <div
            className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-md border px-2.5 py-1.5 text-xs font-semibold ${
              aiStatus?.liveAi
                ? "border-emerald-300 bg-emerald-50 text-emerald-900"
                : "border-slate-300 bg-slate-50 text-[#0F2942]"
            }`}
          >
            <span
              className={`h-2 w-2 rounded-full ${
                aiStatus?.liveAi ? "bg-emerald-600" : "bg-[#0284C7]"
              }`}
            />
            {aiStatus?.liveAi ? "Live AI" : aiStatus ? aiStatus.modeLabel : "Demo Mode"}
          </div>
        </div>
      </div>

      {/* Mobile Nav */}
      <nav
        aria-label="Mobile navigation"
        className="flex items-center gap-1 overflow-x-auto border-t border-slate-200 px-4 py-2 md:hidden"
      >
        {NAV_ITEMS.map((item) => {
          const isActive = item.matchPrefix
            ? pathname.startsWith(item.matchPrefix)
            : pathname === item.href;
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`shrink-0 whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-semibold ${
                isActive ? "bg-[#0F2942] text-white" : "text-slate-700 hover:bg-slate-100"
              }`}
            >
              {item.label}
            </Link>
          );
        })}
      </nav>
    </header>
  );
}
