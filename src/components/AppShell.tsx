"use client";

import clsx from "clsx";
import { AlertTriangle, CalendarDays, ChevronLeft, ChevronRight, FlaskConical, LayoutDashboard, ListChecks, Moon, RefreshCw, Settings, ShieldCheck, Sparkles, Sun } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, type ReactNode } from "react";
import { useHolidayData } from "@/lib/holidays/service";
import { useEngine } from "@/lib/useEngine";
import { useStore } from "@/lib/store";
import { todayISO, toDay, fromDay } from "@/lib/dates";
import { Button, Skeleton, ToastProvider } from "./ui";

export const NAV = [
  { href: "/", label: "Dashboard", icon: LayoutDashboard },
  { href: "/calendar", label: "Calendar", icon: CalendarDays },
  { href: "/optimizer", label: "Optimizer", icon: Sparkles },
  { href: "/plan", label: "My Leave", icon: ListChecks },
  { href: "/policies", label: "Policies", icon: ShieldCheck },
  { href: "/simulator", label: "What-if", icon: FlaskConical },
  { href: "/settings", label: "Settings", icon: Settings },
];

function useTheme() {
  const theme = useStore((s) => s.theme);
  useEffect(() => {
    const apply = () => {
      const dark = theme === "dark" || (theme === "system" && matchMedia("(prefers-color-scheme: dark)").matches);
      document.documentElement.dataset.theme = dark ? "dark" : "light";
    };
    apply();
    const mq = matchMedia("(prefers-color-scheme: dark)");
    mq.addEventListener("change", apply);
    return () => mq.removeEventListener("change", apply);
  }, [theme]);
}

/** Fire browser notifications for upcoming eligible holidays (once per holiday per day). */
function useReminders() {
  const engine = useEngine();
  const { reminders, timezone, set } = useStore();
  useEffect(() => {
    if (!reminders.enabled || typeof Notification === "undefined" || Notification.permission !== "granted") return;
    const today = toDay(todayISO(timezone));
    const sent = { ...reminders.lastNotified };
    let changed = false;
    for (const e of engine.model.evaluated) {
      if (!e.eligible) continue;
      const d = toDay(e.effectiveDate);
      const left = d - today;
      if (left >= 0 && left <= reminders.daysBefore && sent[e.holiday.id] !== fromDay(today)) {
        new Notification(`${e.name} ${left === 0 ? "is today" : `in ${left} day${left > 1 ? "s" : ""}`}`, { body: `${e.effectiveDate} · ${e.holiday.country}` });
        sent[e.holiday.id] = fromDay(today);
        changed = true;
      }
    }
    if (changed) set({ reminders: { ...reminders, lastNotified: sent } });
  }, [engine.model, reminders, timezone, set]);
}

function DataBanner() {
  const engine = useEngine();
  const load = useHolidayData((s) => s.load);
  if (engine.loading || engine.issues.length === 0) return null;
  const hasError = engine.issues.some((i) => i.severity === "error");
  return (
    <div role="alert" className={clsx("no-print mb-5 flex items-start gap-3 rounded-[1.75rem] border px-5 py-4 text-sm", hasError ? "border-danger/30 bg-dangersoft" : "border-pending/30 bg-pendingsoft")}>
      <AlertTriangle size={18} className={hasError ? "text-danger" : "text-pending"} />
      <div className="flex-1 space-y-0.5">
        <p className="font-medium">Holiday data is incomplete</p>
        {engine.issues.slice(0, 4).map((i, k) => <p key={k} className="text-muted">{i.message}</p>)}
        <p className="text-muted">Recommendations may change once the data is complete. Add missing holidays on the Policies page.</p>
      </div>
      <Button size="sm" onClick={() => [...new Set(engine.issues.map((i) => i.country))].forEach((c) => void load(c, engine.year, true))}>
        <RefreshCw size={14} /> Retry
      </Button>
    </div>
  );
}

export function AppShell({ children }: { children: ReactNode }) {
  const path = usePathname();
  const router = useRouter();
  const { hydrated, onboarded, year, set, theme } = useStore();
  useTheme();
  useReminders();
  useEffect(() => {
    if (useStore.persist.hasHydrated()) useStore.setState({ hydrated: true });
    return useStore.persist.onFinishHydration(() => useStore.setState({ hydrated: true }));
  }, []);
  useEffect(() => {
    if (hydrated && !onboarded) router.replace("/onboarding");
  }, [hydrated, onboarded, router]);

  if (!hydrated || !onboarded)
    return (
      <div className="mx-auto max-w-5xl space-y-4 p-8">
        <Skeleton className="h-10 w-64" />
        <Skeleton className="h-40 w-full" />
        <Skeleton className="h-64 w-full" />
      </div>
    );

  const isDark = typeof document !== "undefined" && document.documentElement.dataset.theme === "dark";
  return (
    <ToastProvider>
      <div className="flex min-h-screen">
        <aside className="glass no-print sticky top-3 m-3 hidden h-[calc(100vh-1.5rem)] w-60 shrink-0 flex-col rounded-[2rem] p-4 md:flex">
          <div className="mb-8 flex items-center justify-center gap-2.5 px-2">
            <div className="btn-liquid grid h-9 w-9 place-items-center rounded-full text-white"><CalendarDays size={18} /></div>
            <span className="text-gradient text-lg font-semibold tracking-tight">HolidayWise</span>
          </div>
          <nav className="flex flex-1 flex-col gap-0.5" aria-label="Main">
            {NAV.map(({ href, label, icon: Icon }) => {
              const active = href === "/" ? path === "/" : path.startsWith(href);
              return (
                <Link key={href} href={href} aria-current={active ? "page" : undefined}
                  className={clsx("nav-pill flex items-center gap-3 rounded-full px-4 py-2.5 text-sm font-medium", active ? "btn-liquid text-white" : "text-muted hover:bg-accentsoft hover:text-accent")}>
                  <Icon size={18} /> {label}
                </Link>
              );
            })}
          </nav>
          <p className="px-2 text-center text-xs text-muted">Your data stays in this browser.</p>
        </aside>

        <div className="min-w-0 flex-1">
          <header className="no-print sticky top-3 z-30 mx-4 mt-3 flex items-center justify-between rounded-full glass px-3 py-1.5 md:mx-8">
            <div className="flex items-center gap-1">
              <Button variant="ghost" size="sm" aria-label="Previous year" onClick={() => set({ year: year - 1 })}><ChevronLeft size={16} /></Button>
              <span className="min-w-14 text-center text-sm font-semibold tabular-nums">{year}</span>
              <Button variant="ghost" size="sm" aria-label="Next year" onClick={() => set({ year: year + 1 })}><ChevronRight size={16} /></Button>
            </div>
            <Button variant="ghost" size="sm" aria-label="Toggle theme" onClick={() => set({ theme: isDark ? "light" : "dark" })}>
              {isDark || theme === "dark" ? <Sun size={16} /> : <Moon size={16} />}
            </Button>
          </header>
          <main className="mx-auto max-w-6xl px-4 pb-32 pt-8 md:px-8 md:pb-12">
            <DataBanner />
            {children}
          </main>
        </div>

        <nav aria-label="Main" className="glass no-print fixed inset-x-4 bottom-3 z-40 flex justify-around rounded-full px-2 py-1.5 md:hidden">
          {NAV.slice(0, 5).map(({ href, label, icon: Icon }) => {
            const active = href === "/" ? path === "/" : path.startsWith(href);
            return (
              <Link key={href} href={href} className={clsx("flex flex-1 flex-col items-center gap-0.5 rounded-full py-1.5 text-[11px] font-medium", active ? "btn-liquid text-white" : "text-muted")}>
                <Icon size={20} /> {label}
              </Link>
            );
          })}
          <Link href="/settings" className={clsx("flex flex-1 flex-col items-center gap-0.5 rounded-full py-1.5 text-[11px] font-medium", path.startsWith("/settings") || path.startsWith("/simulator") ? "btn-liquid text-white" : "text-muted")}>
            <Settings size={20} /> More
          </Link>
        </nav>
      </div>
    </ToastProvider>
  );
}
