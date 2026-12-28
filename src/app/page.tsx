"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  Calendar,
  Search,
  Users,
  ShieldCheck,
  RefreshCw,
} from "lucide-react";
import type { EventWithMeta } from "@/types/database";
import { useAuth } from "@/components/AuthProvider";
import { useToast } from "@/components/ToastProvider";
import { EventCard } from "@/components/EventCard";
import { DEMO_ADMIN_ID, DEMO_STUDENT_ID } from "@/lib/seed-data";

type FilterChip = "all" | "open" | "team" | "solo" | "mine";

export default function HomePage() {
  const { user, loginWithUserId } = useAuth();
  const { showToast } = useToast();
  const [events, setEvents] = useState<EventWithMeta[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<FilterChip>("all");
  const [quickLoggingIn, setQuickLoggingIn] = useState<string | null>(null);

  const loadEvents = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/events", { cache: "no-store" });
      if (!res.ok) throw new Error("Failed to load events");
      const data = await res.json();
      setEvents(data.events ?? []);
    } catch {
      showToast("Unable to load campus events.", "error");
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    loadEvents();
  }, [loadEvents, user?.id]);

  const handleQuickLogin = async (userId: string, label: string) => {
    setQuickLoggingIn(userId);
    try {
      await loginWithUserId(userId);
      showToast(`Signed in as ${label}`, "success");
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Login failed", "error");
    } finally {
      setQuickLoggingIn(null);
    }
  };

  const filteredEvents = useMemo(() => {
    return events.filter((ev) => {
      if (filter === "open" && ev.status !== "open") return false;
      if (filter === "team" && ev.team_size_max <= 1) return false;
      if (filter === "solo" && ev.team_size_max > 1) return false;
      if (filter === "mine" && (!ev.my_registration || ev.my_registration.status === "cancelled")) {
        return false;
      }
      if (search.trim()) {
        const q = search.toLowerCase();
        return (
          ev.title.toLowerCase().includes(q) ||
          ev.club_name.toLowerCase().includes(q) ||
          ev.venue.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [events, filter, search]);

  const chips: Array<{ key: FilterChip; label: string }> = [
    { key: "all", label: "All Events" },
    { key: "open", label: "Open" },
    { key: "team", label: "Team Events" },
    { key: "solo", label: "Solo" },
    ...(user ? [{ key: "mine" as FilterChip, label: "My Registered" }] : []),
  ];

  const openCount = events.filter((e) => e.status === "open").length;
  const totalSeats = events.reduce((acc, e) => acc + e.registered_count, 0);
  const totalWaitlist = events.reduce((acc, e) => acc + e.waitlist_count, 0);

  return (
    <div className="space-y-7">
      {/* Warm, Friendly Campus Welcome Card */}
      <section className="rounded-3xl border border-stone-200/90 bg-white p-6 shadow-sm sm:p-8 dark:border-stone-800 dark:bg-stone-900">
        <div className="flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
          <div className="max-w-2xl">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-teal-50 px-3 py-1 text-xs font-semibold text-teal-800 ring-1 ring-inset ring-teal-200/70 dark:bg-teal-950/60 dark:text-teal-300 dark:ring-teal-800">
              Campus Clubs & Events
            </span>
            <h1 className="mt-3 text-2xl font-extrabold tracking-tight text-stone-900 sm:text-3xl dark:text-stone-100">
              Discover campus events, without the group chat chaos.
            </h1>
            <p className="mt-2 text-sm leading-relaxed text-stone-600 sm:text-base dark:text-stone-400">
              Claim your spot in one tap, form teams with invite codes, keep your 6-digit QR ticket handy,
              and get notified right away if a waitlist seat opens up.
            </p>
            <div className="mt-4 flex flex-wrap items-center gap-2.5">
              <Link
                href="/calendar"
                className="inline-flex min-h-[42px] items-center gap-2 rounded-xl border border-stone-200 bg-[#FAF8F5] px-4 text-xs font-semibold text-stone-800 transition hover:border-teal-300 hover:bg-teal-50/50 dark:border-stone-700 dark:bg-stone-800 dark:text-stone-200 dark:hover:border-teal-600"
              >
                <Calendar className="h-4 w-4 text-teal-600" />
                View Monthly Calendar
              </Link>
              {user?.role === "club_admin" && (
                <Link
                  href="/admin"
                  className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-teal-600 px-4 text-xs font-semibold text-white shadow-sm transition hover:bg-teal-700"
                >
                  <ShieldCheck className="h-4 w-4" />
                  Open Club Admin Dashboard
                </Link>
              )}
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2.5 sm:gap-3 lg:shrink-0">
            <div className="rounded-2xl border border-stone-200/80 bg-[#FAF8F5] px-4 py-3 text-center dark:border-stone-800 dark:bg-stone-800/60">
              <p className="text-xl font-extrabold text-stone-900 sm:text-2xl dark:text-stone-100">
                {openCount}
              </p>
              <p className="text-[11px] font-medium text-stone-500 dark:text-stone-400">Open Events</p>
            </div>
            <div className="rounded-2xl border border-stone-200/80 bg-[#FAF8F5] px-4 py-3 text-center dark:border-stone-800 dark:bg-stone-800/60">
              <p className="text-xl font-extrabold text-teal-700 sm:text-2xl dark:text-teal-400">
                {totalSeats}
              </p>
              <p className="text-[11px] font-medium text-stone-500 dark:text-stone-400">Confirmed</p>
            </div>
            <div className="rounded-2xl border border-stone-200/80 bg-[#FAF8F5] px-4 py-3 text-center dark:border-stone-800 dark:bg-stone-800/60">
              <p className="text-xl font-extrabold text-amber-700 sm:text-2xl dark:text-amber-400">
                {totalWaitlist}
              </p>
              <p className="text-[11px] font-medium text-stone-500 dark:text-stone-400">Waitlisted</p>
            </div>
          </div>
        </div>

        {/* One-Click Demo Login Bar for Signed-Out Judges */}
        {!user && (
          <div className="mt-6 flex flex-col gap-3 rounded-2xl border border-teal-200/80 bg-teal-50/50 p-4 sm:flex-row sm:items-center sm:justify-between dark:border-teal-900 dark:bg-teal-950/30">
            <p className="text-xs leading-relaxed text-stone-700 sm:text-sm dark:text-stone-300">
              <strong className="text-stone-900 dark:text-stone-100">Quick Demo:</strong> Try ClubSync right away as a student or organizer, or{" "}
              <Link href="/login" className="font-semibold text-teal-700 underline dark:text-teal-400">
                sign in with college email OTP
              </Link>
              .
            </p>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={!!quickLoggingIn}
                onClick={() => handleQuickLogin(DEMO_STUDENT_ID, "Aarav Sharma (Student)")}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-white px-3.5 py-2 text-xs font-bold text-stone-800 shadow-sm ring-1 ring-stone-200 transition hover:bg-stone-50 disabled:opacity-60"
              >
                <Users className="h-3.5 w-3.5 text-teal-600" />
                {quickLoggingIn === DEMO_STUDENT_ID ? "Signing in..." : "Demo Student"}
              </button>
              <button
                type="button"
                disabled={!!quickLoggingIn}
                onClick={() => handleQuickLogin(DEMO_ADMIN_ID, "Ananya Rao (Club Admin)")}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-teal-600 px-3.5 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-teal-700 disabled:opacity-60"
              >
                <ShieldCheck className="h-3.5 w-3.5" />
                {quickLoggingIn === DEMO_ADMIN_ID ? "Signing in..." : "Demo Club Admin"}
              </button>
            </div>
          </div>
        )}
      </section>

      {/* Search & Filter Bar */}
      <section className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex gap-2 overflow-x-auto pb-1 sm:pb-0">
          {chips.map((chip) => (
            <button
              key={chip.key}
              type="button"
              onClick={() => setFilter(chip.key)}
              className={`min-h-[38px] shrink-0 rounded-full px-4 py-1.5 text-xs font-semibold transition ${
                filter === chip.key
                  ? "bg-teal-600 text-white shadow-sm"
                  : "border border-stone-200 bg-white text-stone-600 hover:bg-stone-50 dark:border-stone-700 dark:bg-stone-900 dark:text-stone-300 dark:hover:bg-stone-800"
              }`}
            >
              {chip.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <div className="relative flex-1 sm:w-64">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search events, clubs, venue..."
              className="min-h-[40px] w-full rounded-xl border border-stone-200 bg-white pl-9 pr-3 text-sm text-stone-900 placeholder:text-stone-400 dark:border-stone-700 dark:bg-stone-900 dark:text-stone-100"
            />
          </div>
          <button
            type="button"
            onClick={loadEvents}
            className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-xl border border-stone-200 bg-white text-stone-600 hover:bg-stone-50 dark:border-stone-700 dark:bg-stone-900 dark:text-stone-300 dark:hover:bg-stone-800"
            title="Refresh live seat counts"
            aria-label="Refresh events"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
          </button>
        </div>
      </section>

      {/* Event Grid */}
      {loading ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3].map((i) => (
            <div
              key={i}
              className="h-72 animate-pulse rounded-2xl border border-stone-200 bg-white p-5"
            >
              <div className="h-5 w-28 rounded-full bg-stone-200" />
              <div className="mt-4 h-6 w-3/4 rounded bg-stone-200" />
              <div className="mt-2 h-4 w-full rounded bg-stone-100" />
              <div className="mt-1 h-4 w-2/3 rounded bg-stone-100" />
            </div>
          ))}
        </div>
      ) : filteredEvents.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-stone-300 bg-white p-12 text-center">
          <p className="text-sm font-semibold text-stone-800">No matching events found.</p>
          <p className="mt-1 text-xs text-stone-500">
            Try clearing your search or switching filter tabs.
          </p>
          <button
            type="button"
            onClick={() => {
              setFilter("all");
              setSearch("");
            }}
            className="mt-4 inline-flex min-h-[40px] items-center rounded-xl bg-teal-50 px-4 py-2 text-xs font-semibold text-teal-800 hover:bg-teal-100"
          >
            Reset Filters
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {filteredEvents.map((ev) => (
            <EventCard key={ev.id} event={ev} />
          ))}
        </div>
      )}
    </div>
  );
}
