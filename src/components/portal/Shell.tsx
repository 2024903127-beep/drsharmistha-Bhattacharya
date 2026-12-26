"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { LayoutDashboard, CalendarClock, CalendarDays, Stethoscope, Users, Inbox, MessageCircle, IndianRupee, Globe, ShieldCheck, ClipboardList, ScrollText, Menu, X, LogOut } from "lucide-react";
import type { Module } from "@/lib/permissions";
import { BrandMark } from "@/components/site/BrandMark";

const icons: Record<Module, React.ComponentType<{ size?: number; "aria-hidden"?: boolean }>> = {
  dashboard: LayoutDashboard, schedule: CalendarClock, appointments: CalendarDays, consultation: Stethoscope, patients: Users, leads: Inbox,
  messages: MessageCircle, billing: IndianRupee, content: Globe, team: ShieldCheck, settings: ClipboardList, audit: ScrollText,
};
const roleLabel = { admin: "Owner / Admin", doctor: "Doctor", receptionist: "Receptionist", coordinator: "Coordinator" } as const;

export function Shell({ nav, user, children }: { nav: { mod: Module; label: string; href: string }[]; user: { name: string; role: keyof typeof roleLabel }; children: React.ReactNode }) {
  const path = usePathname();
  const [open, setOpen] = useState(false);

  const activeNav = nav.find((n) => path === n.href || path.startsWith(`${n.href}/`));

  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const links = (
    <nav aria-label="Staff" className="flex flex-col gap-0.5">
      {nav.map((n) => {
        const I = icons[n.mod], active = path === n.href || path.startsWith(`${n.href}/`);
        return (
          <Link key={n.mod} href={n.href} prefetch={true} onClick={() => setOpen(false)} aria-current={active ? "page" : undefined}
            className={`flex min-h-11 items-center gap-3 rounded-xl px-3.5 py-2 text-sm font-medium transition-colors ${active ? "bg-p-primary text-white shadow-sm" : "text-p-text hover:bg-white/80"}`}>
            <I size={17} aria-hidden />{n.label}
          </Link>
        );
      })}
    </nav>
  );

  const account = (
    <div className="mt-4 border-t border-p-border pt-3">
      <p className="text-sm font-semibold truncate">{user.name}</p>
      <p className="text-xs text-p-muted">{roleLabel[user.role]}</p>
      <form action="/api/staff/logout" method="post">
        <button className="p-btn p-btn-ghost mt-2.5 w-full text-xs !min-h-10">
          <LogOut size={14} aria-hidden />Sign out
        </button>
      </form>
    </div>
  );

  return (
    <div className="portal overflow-x-clip">
      {/* Desktop / Landscape Tablet Sidebar (>= 1024px) */}
      <aside className="glass !fixed inset-y-3 left-3 z-20 hidden w-60 xl:w-64 flex-col overflow-y-auto p-4 lg:flex">
        <div className="mb-4 flex items-center gap-2.5 px-1.5">
          <BrandMark className="size-9 shrink-0 drop-shadow-sm" />
          <p className="font-portal text-base font-semibold leading-tight text-p-primary">
            Dr. Sharmistha
            <span className="block text-xs font-normal text-p-muted">Staff portal</span>
          </p>
        </div>
        <div className="flex-1 overflow-y-auto pr-1">{links}</div>
        <div className="mt-auto pt-2">{account}</div>
      </aside>

      {/* Phone & Portrait Tablet Header (< 1024px) */}
      <header className="glass sticky top-2 sm:top-3 z-30 mx-3 mt-2 sm:mt-3 flex min-h-14 items-center justify-between gap-2 px-2.5 sm:px-3 lg:hidden">
        <button
          className="grid size-11 shrink-0 place-items-center rounded-xl hover:bg-white/60 transition-colors"
          aria-label="Open menu"
          aria-expanded={open}
          onClick={() => setOpen(true)}
        >
          <Menu size={22} />
        </button>
        <div className="min-w-0 text-center">
          <p className="font-portal text-sm sm:text-base font-semibold text-p-primary truncate">
            {activeNav?.label ?? "Staff portal"}
          </p>
          <p className="text-[11px] text-p-muted truncate hidden sm:block">
            {user.name} · {roleLabel[user.role]}
          </p>
        </div>
        <span className="size-11 shrink-0" aria-hidden />
      </header>

      {/* Mobile / Tablet Slide-over Navigation Drawer */}
      {open && (
        <div className="fixed inset-0 z-40 lg:hidden" role="dialog" aria-modal="true" aria-label="Staff navigation">
          <button className="absolute inset-0 bg-p-text/35" aria-label="Close menu" onClick={() => setOpen(false)} />
          <div className="glass absolute inset-y-2 sm:inset-y-3 left-2 sm:left-3 flex w-72 max-w-[85vw] flex-col overflow-y-auto p-4 overscroll-contain">
            <div className="mb-3 flex items-center justify-between gap-2 px-1">
              <div className="flex items-center gap-2.5">
                <BrandMark className="size-8 shrink-0" />
                <p className="font-portal text-base font-semibold leading-tight text-p-primary">
                  Dr. Sharmistha
                  <span className="block text-[11px] font-normal text-p-muted">Staff portal</span>
                </p>
              </div>
              <button
                className="grid size-10 place-items-center rounded-xl hover:bg-white/70"
                aria-label="Close menu"
                onClick={() => setOpen(false)}
              >
                <X size={20} />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto pr-1">{links}</div>
            <div className="mt-auto">{account}</div>
          </div>
        </div>
      )}

      {/* Workspace Content — min-w-0 prevents child grids/inputs from expanding mobile width */}
      <main className="min-w-0 px-3 pb-20 pt-4 sm:px-5 lg:ml-64 xl:ml-72 lg:px-8 lg:pt-8">{children}</main>
    </div>
  );
}
