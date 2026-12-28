"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Calendar as CalendarIcon,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Clock,
  MapPin,
  Users,
} from "lucide-react";
import type { EventWithMeta } from "@/types/database";
import { useAuth } from "@/components/AuthProvider";
import { StatusBadge } from "@/components/StatusBadge";
import { formatEventTime } from "@/lib/format";

function dateKey(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export default function CalendarPage() {
  const { user } = useAuth();
  const [events, setEvents] = useState<EventWithMeta[]>([]);
  const [loading, setLoading] = useState(true);
  const [filterMode, setFilterMode] = useState<"all" | "mine">("all");

  const today = useMemo(() => new Date(), []);
  const [viewYear, setViewYear] = useState(today.getFullYear());
  const [viewMonth, setViewMonth] = useState(today.getMonth());
  const [selectedKey, setSelectedKey] = useState<string>(dateKey(today));

  const loadEvents = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/events", { cache: "no-store" });
      if (!res.ok) return;
      const data = await res.json();
      setEvents(data.events ?? []);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadEvents();
  }, [loadEvents, user?.id]);

  const filteredEvents = useMemo(() => {
    if (filterMode === "mine") {
      return events.filter(
        (e) => e.my_registration && e.my_registration.status !== "cancelled"
      );
    }
    return events;
  }, [events, filterMode]);

  const eventsByDay = useMemo(() => {
    const map = new Map<string, EventWithMeta[]>();
    for (const ev of filteredEvents) {
      const k = dateKey(new Date(ev.event_time));
      const arr = map.get(k) ?? [];
      arr.push(ev);
      map.set(k, arr);
    }
    return map;
  }, [filteredEvents]);

  // Build 6-week (or 5-week) calendar cells for viewYear/viewMonth
  const calendarCells = useMemo(() => {
    const firstOfMonth = new Date(viewYear, viewMonth, 1);
    const startWeekday = firstOfMonth.getDay(); // 0 = Sun
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
    const totalCells = Math.ceil((startWeekday + daysInMonth) / 7) * 7;

    const cells: Array<{ date: Date; inMonth: boolean; key: string }> = [];
    for (let i = 0; i < totalCells; i++) {
      const d = new Date(viewYear, viewMonth, 1 - startWeekday + i);
      cells.push({
        date: d,
        inMonth: d.getMonth() === viewMonth,
        key: dateKey(d),
      });
    }
    return cells;
  }, [viewYear, viewMonth]);

  const monthLabel = new Date(viewYear, viewMonth, 1).toLocaleDateString("en-IN", {
    month: "long",
    year: "numeric",
  });

  const goPrevMonth = () => {
    if (viewMonth === 0) {
      setViewYear((y) => y - 1);
      setViewMonth(11);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const goNextMonth = () => {
    if (viewMonth === 11) {
      setViewYear((y) => y + 1);
      setViewMonth(0);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const goToday = () => {
    const now = new Date();
    setViewYear(now.getFullYear());
    setViewMonth(now.getMonth());
    setSelectedKey(dateKey(now));
  };

  const selectedDateObj = useMemo(() => {
    const [y, m, d] = selectedKey.split("-").map(Number);
    return new Date(y, m - 1, d);
  }, [selectedKey]);

  const selectedEvents = eventsByDay.get(selectedKey) ?? [];
  const todayKey = dateKey(today);

  return (
    <div className="space-y-6">
      {/* Header & Filter Toggle */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-teal-50 px-3 py-1 text-xs font-semibold text-teal-800 ring-1 ring-inset ring-teal-200/70">
            <CalendarIcon className="h-3.5 w-3.5" />
            Monthly Schedule
          </span>
          <h1 className="mt-2 text-2xl font-extrabold tracking-tight text-stone-900 sm:text-3xl dark:text-stone-100">
            Campus Events Calendar
          </h1>
          <p className="mt-1 text-sm text-stone-600 dark:text-stone-400">
            Tap any highlighted date to see events, live seats, and quick registration links.
          </p>
        </div>

        <div className="inline-flex self-start rounded-xl border border-stone-200 bg-white p-1 shadow-sm dark:border-stone-700 dark:bg-stone-900">
          <button
            type="button"
            onClick={() => setFilterMode("all")}
            className={`min-h-[36px] rounded-lg px-3.5 text-xs font-semibold transition ${
              filterMode === "all"
                ? "bg-teal-600 text-white shadow-sm"
                : "text-stone-600 hover:bg-stone-50"
            }`}
          >
            All Events
          </button>
          <button
            type="button"
            onClick={() => setFilterMode("mine")}
            className={`min-h-[36px] rounded-lg px-3.5 text-xs font-semibold transition ${
              filterMode === "mine"
                ? "bg-teal-600 text-white shadow-sm"
                : "text-stone-600 hover:bg-stone-50"
            }`}
          >
            My Registered Events
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Monthly Calendar Grid */}
        <section className="rounded-3xl border border-stone-200/90 bg-white p-4 shadow-sm sm:p-6 lg:col-span-7 dark:border-stone-800 dark:bg-stone-900">
          <div className="flex items-center justify-between gap-2 pb-4">
            <h2 className="text-lg font-bold text-stone-900 dark:text-stone-100">{monthLabel}</h2>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={goPrevMonth}
                className="inline-flex min-h-[36px] min-w-[36px] items-center justify-center rounded-xl border border-stone-200 bg-white text-stone-600 hover:bg-stone-50"
                aria-label="Previous month"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={goToday}
                className="inline-flex min-h-[36px] items-center rounded-xl border border-stone-200 bg-[#FAF8F5] px-3 text-xs font-semibold text-stone-700 hover:bg-stone-100"
              >
                Today
              </button>
              <button
                type="button"
                onClick={goNextMonth}
                className="inline-flex min-h-[36px] min-w-[36px] items-center justify-center rounded-xl border border-stone-200 bg-white text-stone-600 hover:bg-stone-50"
                aria-label="Next month"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>

          <div className="grid grid-cols-7 gap-1 text-center text-[11px] font-bold uppercase tracking-wider text-stone-400">
            {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((day) => (
              <div key={day} className="py-2">
                {day}
              </div>
            ))}
          </div>

          {loading ? (
            <div className="h-72 animate-pulse rounded-2xl bg-stone-100" />
          ) : (
            <div className="grid grid-cols-7 gap-1.5">
              {calendarCells.map((cell) => {
                const dayEvents = eventsByDay.get(cell.key) ?? [];
                const isSelected = cell.key === selectedKey;
                const isToday = cell.key === todayKey;

                return (
                  <button
                    key={cell.key}
                    type="button"
                    onClick={() => {
                      setSelectedKey(cell.key);
                      if (!cell.inMonth) {
                        setViewYear(cell.date.getFullYear());
                        setViewMonth(cell.date.getMonth());
                      }
                    }}
                    className={`group flex min-h-[58px] flex-col items-start justify-between rounded-2xl border p-1.5 text-left transition sm:min-h-[78px] sm:p-2 ${
                      isSelected
                        ? "border-teal-500 bg-teal-50/70 ring-1 ring-teal-500 dark:bg-teal-950/50"
                        : isToday
                        ? "border-teal-300 bg-[#FAF8F5] dark:border-teal-700 dark:bg-stone-800/70"
                        : cell.inMonth
                        ? "border-stone-200/70 bg-white hover:border-teal-300 hover:bg-stone-50/60 dark:border-stone-800 dark:bg-stone-900 dark:hover:border-teal-700 dark:hover:bg-stone-800/50"
                        : "border-transparent bg-stone-50/50 text-stone-400 dark:bg-stone-950/40 dark:text-stone-600"
                    }`}
                  >
                    <span
                      className={`inline-flex h-6 w-6 items-center justify-center rounded-full text-xs font-semibold ${
                        isSelected
                          ? "bg-teal-600 text-white"
                          : isToday
                          ? "bg-teal-100 text-teal-800 dark:bg-teal-900 dark:text-teal-200"
                          : cell.inMonth
                          ? "text-stone-800 dark:text-stone-200"
                          : "text-stone-400 dark:text-stone-600"
                      }`}
                    >
                      {cell.date.getDate()}
                    </span>

                    {dayEvents.length > 0 && (
                      <div className="mt-1 w-full space-y-1">
                        {/* Mobile dots */}
                        <div className="flex flex-wrap gap-1 sm:hidden">
                          {dayEvents.slice(0, 3).map((ev) => (
                            <span
                              key={ev.id}
                              className={`h-1.5 w-1.5 rounded-full ${
                                ev.status === "closed"
                                  ? "bg-stone-400"
                                  : ev.registered_count >= ev.max_capacity
                                  ? "bg-amber-500"
                                  : "bg-teal-600"
                              }`}
                            />
                          ))}
                        </div>
                        {/* Desktop compact pills */}
                        <div className="hidden space-y-0.5 sm:block">
                          {dayEvents.slice(0, 2).map((ev) => (
                            <div
                              key={ev.id}
                              className={`truncate rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                                ev.status === "closed"
                                  ? "bg-stone-100 text-stone-600"
                                  : ev.registered_count >= ev.max_capacity
                                  ? "bg-amber-100/90 text-amber-900"
                                  : "bg-teal-100/80 text-teal-900"
                              }`}
                            >
                              {ev.title}
                            </div>
                          ))}
                          {dayEvents.length > 2 && (
                            <p className="px-1 text-[10px] font-semibold text-stone-500">
                              +{dayEvents.length - 2} more
                            </p>
                          )}
                        </div>
                      </div>
                    )}
                  </button>
                );
              })}
            </div>
          )}

          {/* Legend */}
          <div className="mt-4 flex flex-wrap items-center gap-4 border-t border-stone-100 pt-3 text-[11px] text-stone-500">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-teal-600" />
              Open seats
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-amber-500" />
              Waitlist only
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-stone-400" />
              Closed
            </span>
          </div>
        </section>

        {/* Selected Date Side Panel / Bottom Sheet */}
        <aside className="rounded-3xl border border-stone-200/90 bg-white p-5 shadow-sm sm:p-6 lg:col-span-5 dark:border-stone-800 dark:bg-stone-900">
          <div className="border-b border-stone-100 pb-3.5 dark:border-stone-800">
            <p className="text-[11px] font-bold uppercase tracking-wider text-teal-700 dark:text-teal-400">
              Selected Date
            </p>
            <h2 className="mt-0.5 text-lg font-bold text-stone-900 dark:text-stone-100">
              {selectedDateObj.toLocaleDateString("en-IN", {
                weekday: "long",
                day: "numeric",
                month: "long",
                year: "numeric",
              })}
            </h2>
          </div>

          {filterMode === "mine" && !user ? (
            <div className="mt-6 rounded-2xl border border-dashed border-stone-300 bg-[#FAF8F5] p-6 text-center">
              <p className="text-sm font-semibold text-stone-800">Sign in to see your schedule</p>
              <p className="mt-1 text-xs text-stone-500">
                Switch to Demo Student or verify your college email to filter by your registered events.
              </p>
              <Link
                href="/login"
                className="mt-4 inline-flex min-h-[40px] items-center rounded-xl bg-teal-600 px-4 text-xs font-semibold text-white hover:bg-teal-700"
              >
                Go to Sign In
              </Link>
            </div>
          ) : selectedEvents.length === 0 ? (
            <div className="mt-6 rounded-2xl border border-dashed border-stone-200 bg-[#FAF8F5] p-8 text-center">
              <CalendarDays className="mx-auto h-8 w-8 text-stone-400" />
              <p className="mt-2.5 text-sm font-semibold text-stone-700">
                No events on this day
              </p>
              <p className="mt-1 text-xs text-stone-500">
                Pick a highlighted date on the calendar or browse all upcoming events.
              </p>
              <Link
                href="/"
                className="mt-4 inline-flex min-h-[38px] items-center rounded-xl border border-stone-200 bg-white px-3.5 text-xs font-semibold text-stone-700 hover:bg-stone-50"
              >
                Browse Event Cards
              </Link>
            </div>
          ) : (
            <div className="mt-4 space-y-3">
              {selectedEvents.map((ev) => {
                const seatsLeft = Math.max(0, ev.max_capacity - ev.registered_count);
                return (
                  <div
                    key={ev.id}
                    className="rounded-2xl border border-stone-200 bg-[#FAF8F5] p-4 transition hover:border-teal-300 dark:border-stone-800 dark:bg-stone-800/60 dark:hover:border-teal-700"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-teal-700 dark:text-teal-400">
                        {ev.club_name}
                      </span>
                      {ev.my_registration && ev.my_registration.status !== "cancelled" ? (
                        <StatusBadge
                          status={ev.my_registration.status}
                          waitlistPosition={ev.my_registration.waitlist_position}
                        />
                      ) : (
                        <StatusBadge status={ev.status} />
                      )}
                    </div>

                    <h3 className="mt-1.5 text-base font-bold text-stone-900 dark:text-stone-100">
                      {ev.title}
                    </h3>

                    <div className="mt-2.5 space-y-1 text-xs text-stone-600 dark:text-stone-400">
                      <p className="flex items-center gap-1.5">
                        <Clock className="h-3.5 w-3.5 text-teal-600" />
                        {formatEventTime(ev.event_time)}
                      </p>
                      <p className="flex items-center gap-1.5">
                        <MapPin className="h-3.5 w-3.5 text-teal-600" />
                        {ev.venue}
                      </p>
                      <p className="flex items-center gap-1.5">
                        <Users className="h-3.5 w-3.5 text-teal-600" />
                        {ev.registered_count}/{ev.max_capacity} seats filled (
                        {seatsLeft === 0 ? `${ev.waitlist_count} waitlisted` : `${seatsLeft} open`})
                      </p>
                    </div>

                    <div className="mt-3.5 flex justify-end">
                      <Link
                        href={`/events/${ev.id}`}
                        className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-teal-600 px-3.5 text-xs font-semibold text-white hover:bg-teal-700"
                      >
                        {ev.my_registration && ev.my_registration.status !== "cancelled"
                          ? "View Ticket & Hub"
                          : ev.status === "closed"
                          ? "View Details"
                          : seatsLeft === 0
                          ? "Join Waitlist"
                          : "Register Now"}
                        <ArrowRight className="h-3.5 w-3.5" />
                      </Link>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
