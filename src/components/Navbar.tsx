"use client";

import React, { useState, useRef, useEffect } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Bell,
  CalendarDays,
  ChevronDown,
  LogOut,
  ShieldCheck,
  Sparkles,
  Ticket,
  User as UserIcon,
  Database,
  HardDrive,
} from "lucide-react";
import { useAuth } from "@/components/AuthProvider";
import { useToast } from "@/components/ToastProvider";

export function Navbar() {
  const pathname = usePathname();
  const router = useRouter();
  const { user, demoUsers, storageMode, unreadCount, loginWithUserId, logout } = useAuth();
  const { showToast } = useToast();
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleClick(e: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, []);

  const handleSwitchUser = async (targetId: string, label: string) => {
    try {
      await loginWithUserId(targetId);
      setMenuOpen(false);
      showToast(`Switched to ${label}`, "success");
      router.refresh();
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Could not switch account", "error");
    }
  };

  const handleLogout = async () => {
    await logout();
    setMenuOpen(false);
    showToast("Signed out", "info");
    router.push("/login");
  };

  const navLinks = [
    { href: "/", label: "Events", icon: CalendarDays },
    { href: "/my-events", label: "My Tickets", icon: Ticket },
    { href: "/notifications", label: "Alerts", icon: Bell, badge: unreadCount },
    ...(user?.role === "club_admin"
      ? [{ href: "/admin", label: "Admin", icon: ShieldCheck }]
      : []),
  ];

  const isActive = (href: string) => {
    if (href === "/") return pathname === "/" || pathname.startsWith("/events/");
    return pathname === href || pathname.startsWith(`${href}/`);
  };

  return (
    <>
      <header className="sticky top-0 z-40 border-b border-slate-200/80 bg-white/95 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
          <div className="flex items-center gap-6">
            <Link href="/" className="flex items-center gap-2 font-bold tracking-tight text-slate-900">
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-600 text-white shadow-sm">
                <Sparkles className="h-4 w-4" />
              </span>
              <span className="text-lg">
                Club<span className="text-indigo-600">Sync</span>
              </span>
            </Link>

            <nav className="hidden items-center gap-1 md:flex" aria-label="Primary navigation">
              {navLinks.map((link) => {
                const active = isActive(link.href);
                const Icon = link.icon;
                return (
                  <Link
                    key={link.href}
                    href={link.href}
                    className={`relative inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-medium transition ${
                      active
                        ? "bg-indigo-50 text-indigo-700"
                        : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                    }`}
                  >
                    <Icon className="h-4 w-4" />
                    <span>{link.label}</span>
                    {link.badge ? (
                      <span className="ml-0.5 inline-flex h-5 min-w-[20px] items-center justify-center rounded-full bg-indigo-600 px-1.5 text-[11px] font-bold text-white">
                        {link.badge > 9 ? "9+" : link.badge}
                      </span>
                    ) : null}
                  </Link>
                );
              })}
            </nav>
          </div>

          <div className="flex items-center gap-2.5">
            <span
              className={`hidden items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold ring-1 ring-inset sm:inline-flex ${
                storageMode === "supabase"
                  ? "bg-emerald-50 text-emerald-700 ring-emerald-200"
                  : "bg-amber-50 text-amber-800 ring-amber-200"
              }`}
              title={
                storageMode === "supabase"
                  ? "Connected to Supabase PostgreSQL with atomic RPCs"
                  : "Running in zero-config Local Demo Fallback mode with async mutex locking"
              }
            >
              {storageMode === "supabase" ? (
                <Database className="h-3 w-3" />
              ) : (
                <HardDrive className="h-3 w-3" />
              )}
              {storageMode === "supabase" ? "Supabase Live" : "Local Demo"}
            </span>

            {user ? (
              <div className="relative" ref={menuRef}>
                <button
                  type="button"
                  onClick={() => setMenuOpen((o) => !o)}
                  className="inline-flex min-h-[40px] items-center gap-2 rounded-full border border-slate-200 bg-white pl-2 pr-3 py-1 text-left text-sm font-medium text-slate-800 shadow-sm transition hover:bg-slate-50"
                >
                  <span
                    className={`flex h-7 w-7 items-center justify-center rounded-full text-xs font-bold text-white ${
                      user.role === "club_admin" ? "bg-indigo-600" : "bg-slate-700"
                    }`}
                  >
                    {user.name
                      .split(" ")
                      .map((p) => p[0])
                      .join("")
                      .slice(0, 2)}
                  </span>
                  <span className="hidden max-w-[120px] truncate sm:inline">{user.name}</span>
                  <span
                    className={`hidden rounded px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide md:inline ${
                      user.role === "club_admin"
                        ? "bg-indigo-100 text-indigo-700"
                        : "bg-slate-100 text-slate-600"
                    }`}
                  >
                    {user.role === "club_admin" ? "Admin" : "Student"}
                  </span>
                  <ChevronDown className="h-3.5 w-3.5 text-slate-500" />
                </button>

                {menuOpen && (
                  <div className="absolute right-0 mt-2 w-72 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl">
                    <div className="border-b border-slate-100 bg-slate-50 px-4 py-3">
                      <p className="text-sm font-semibold text-slate-900">{user.name}</p>
                      <p className="text-xs text-slate-500">
                        {user.roll_no} · {user.email}
                      </p>
                      <p className="mt-1 text-[11px] font-semibold uppercase tracking-wide text-indigo-600">
                        {user.role === "club_admin"
                          ? `Club Admin${user.club_affiliation ? ` · ${user.club_affiliation}` : ""}`
                          : "Student Account"}
                      </p>
                    </div>

                    <div className="max-h-64 overflow-y-auto py-1.5">
                      <p className="px-4 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                        Switch Demo Role / Account
                      </p>
                      {demoUsers.map((du) => (
                        <button
                          key={du.id}
                          type="button"
                          onClick={() => handleSwitchUser(du.id, `${du.name} (${du.role === "club_admin" ? "Admin" : "Student"})`)}
                          className={`flex w-full items-center justify-between px-4 py-2 text-left text-xs transition hover:bg-indigo-50 ${
                            du.id === user.id ? "bg-indigo-50/70 font-semibold text-indigo-700" : "text-slate-700"
                          }`}
                        >
                          <div className="min-w-0">
                            <p className="truncate">{du.name}</p>
                            <p className="text-[11px] text-slate-400">{du.roll_no}</p>
                          </div>
                          <span
                            className={`ml-2 shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                              du.role === "club_admin"
                                ? "bg-indigo-100 text-indigo-700"
                                : "bg-slate-100 text-slate-600"
                            }`}
                          >
                            {du.role === "club_admin" ? "Admin" : "Student"}
                          </span>
                        </button>
                      ))}
                    </div>

                    <div className="border-t border-slate-100 p-1.5">
                      <Link
                        href="/login"
                        onClick={() => setMenuOpen(false)}
                        className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100"
                      >
                        <UserIcon className="h-3.5 w-3.5" />
                        Open Demo Login Page
                      </Link>
                      <button
                        type="button"
                        onClick={handleLogout}
                        className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-xs font-medium text-rose-600 hover:bg-rose-50"
                      >
                        <LogOut className="h-3.5 w-3.5" />
                        Sign Out
                      </button>
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <Link
                href="/login"
                className="inline-flex min-h-[40px] items-center justify-center rounded-full bg-indigo-600 px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-700"
              >
                Demo Login
              </Link>
            )}
          </div>
        </div>
      </header>

      {/* Fixed Mobile Bottom Navigation */}
      <nav
        aria-label="Mobile navigation"
        className="fixed bottom-0 left-0 right-0 z-40 border-t border-slate-200 bg-white/95 backdrop-blur md:hidden"
      >
        <div
          className={`grid h-16 ${
            navLinks.length === 4 ? "grid-cols-4" : "grid-cols-3"
          }`}
        >
          {navLinks.map((link) => {
            const active = isActive(link.href);
            const Icon = link.icon;
            return (
              <Link
                key={link.href}
                href={link.href}
                className={`relative flex flex-col items-center justify-center gap-1 text-[11px] font-medium transition ${
                  active ? "text-indigo-600" : "text-slate-500"
                }`}
              >
                <div className="relative">
                  <Icon className="h-5 w-5" />
                  {link.badge ? (
                    <span className="absolute -right-2 -top-1.5 inline-flex h-4 min-w-[16px] items-center justify-center rounded-full bg-indigo-600 px-1 text-[10px] font-bold text-white">
                      {link.badge > 9 ? "9+" : link.badge}
                    </span>
                  ) : null}
                </div>
                <span>{link.label}</span>
              </Link>
            );
          })}
        </div>
      </nav>
    </>
  );
}
