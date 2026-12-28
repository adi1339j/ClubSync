"use client";

import React, { useCallback, useEffect, useState, Suspense } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  ArrowRight,
  CalendarDays,
  CheckCircle2,
  Clock,
  Loader2,
  Mail,
  Plus,
  RotateCcw,
  ShieldCheck,
  Users,
  X,
  Zap,
} from "lucide-react";
import type { EventWithMeta, NotificationWithMeta } from "@/types/database";
import { useAuth } from "@/components/AuthProvider";
import { useToast } from "@/components/ToastProvider";
import { StatusBadge } from "@/components/StatusBadge";
import { RaceConditionModal } from "@/components/RaceConditionModal";
import { formatDateTime, formatRelativeTime } from "@/lib/format";
import { DEMO_ADMIN_ID } from "@/lib/seed-data";

function AdminDashboardInner() {
  const searchParams = useSearchParams();
  const { user, loading: authLoading, loginWithUserId, refreshAuth } = useAuth();
  const { showToast } = useToast();

  const [events, setEvents] = useState<EventWithMeta[]>([]);
  const [outbox, setOutbox] = useState<NotificationWithMeta[]>([]);
  const [loading, setLoading] = useState(true);
  const [createOpen, setCreateOpen] = useState(false);
  const [raceOpen, setRaceOpen] = useState(false);
  const [resetOpen, setResetOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [resetting, setResetting] = useState(false);

  // Create event form state
  const [title, setTitle] = useState("");
  const [clubName, setClubName] = useState("Lambda Tech Club");
  const [description, setDescription] = useState("");
  const [venue, setVenue] = useState("");
  const [eventTime, setEventTime] = useState(() => {
    const d = new Date(Date.now() + 4 * 24 * 60 * 60 * 1000);
    return d.toISOString().slice(0, 16);
  });
  const [deadline, setDeadline] = useState(() => {
    const d = new Date(Date.now() + 3 * 24 * 60 * 60 * 1000);
    return d.toISOString().slice(0, 16);
  });
  const [maxCapacity, setMaxCapacity] = useState(30);
  const [teamMin, setTeamMin] = useState(1);
  const [teamMax, setTeamMax] = useState(1);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const evRes = await fetch("/api/events", { cache: "no-store" });
      if (evRes.ok) {
        const d = await evRes.json();
        setEvents(d.events ?? []);
      }
      if (user?.role === "club_admin") {
        const obRes = await fetch("/api/notifications?scope=outbox", { cache: "no-store" });
        if (obRes.ok) {
          const ob = await obRes.json();
          setOutbox(ob.notifications ?? []);
        }
      }
    } finally {
      setLoading(false);
    }
  }, [user?.role]);

  useEffect(() => {
    if (!authLoading) loadData();
  }, [authLoading, loadData]);

  useEffect(() => {
    if (searchParams.get("race") === "1" && user?.role === "club_admin" && events.length > 0) {
      setRaceOpen(true);
    }
  }, [searchParams, user?.role, events.length]);

  const handleCreateEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await fetch("/api/events", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title,
          club_name: clubName,
          description,
          venue,
          event_time: eventTime,
          registration_deadline: deadline,
          max_capacity: Number(maxCapacity),
          team_size_min: Number(teamMin),
          team_size_max: Number(teamMax),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data?.error?.message ?? "Could not create event.", "error");
        return;
      }
      showToast(`Created "${data.event.title}"!`, "success");
      setCreateOpen(false);
      setTitle("");
      setDescription("");
      setVenue("");
      await loadData();
    } finally {
      setSubmitting(false);
    }
  };

  const handleResetDemo = async () => {
    setResetting(true);
    try {
      const res = await fetch("/api/admin/reset-demo", { method: "POST" });
      const data = await res.json();
      if (!res.ok) {
        showToast(data?.error?.message ?? "Reset failed.", "error");
        return;
      }
      setResetOpen(false);
      showToast(
        data.summary ?? "Demo data reset to clean baseline state.",
        "success"
      );
      await Promise.all([loadData(), refreshAuth()]);
    } finally {
      setResetting(false);
    }
  };

  if (!authLoading && user?.role !== "club_admin") {
    return (
      <div className="mx-auto max-w-md rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm">
        <ShieldCheck className="mx-auto h-10 w-10 text-indigo-600" />
        <h1 className="mt-3 text-xl font-bold text-slate-900">Club Admin Access Required</h1>
        <p className="mt-1.5 text-sm text-slate-600">
          Switch to the seeded Club Admin account (Niva Solis) to manage events, check-in desks,
          waitlist overrides, and the Concurrency Lab.
        </p>
        <div className="mt-5 flex flex-col gap-2">
          <button
            type="button"
            onClick={async () => {
              await loginWithUserId(DEMO_ADMIN_ID);
              showToast("Switched to Niva Solis (DEMO-A01)", "success");
            }}
            className="inline-flex min-h-[44px] items-center justify-center rounded-xl bg-indigo-600 px-5 text-sm font-bold text-white hover:bg-indigo-700"
          >
            Switch to Demo Club Admin
          </button>
          <Link
            href="/"
            className="inline-flex min-h-[40px] items-center justify-center text-xs font-semibold text-slate-500 hover:text-slate-800"
          >
            Return to Student View
          </Link>
        </div>
      </div>
    );
  }

  const activeEvents = events.filter((e) => e.status === "open").length;
  const totalConfirmed = events.reduce((acc, e) => acc + e.registered_count, 0);
  const totalWaitlist = events.reduce((acc, e) => acc + e.waitlist_count, 0);
  const totalCheckedIn = events.reduce((acc, e) => acc + e.checked_in_count, 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <span className="inline-flex items-center gap-1 rounded-full bg-teal-50 px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wide text-teal-800">
            <ShieldCheck className="h-3.5 w-3.5" /> Club Admin Console
          </span>
          <h1 className="mt-1.5 text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">
            Manage Events & Check-In
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Live rosters, waitlist overrides, dual-channel announcements, and concurrency testing.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setRaceOpen(true)}
            disabled={events.length === 0}
            className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-indigo-200 bg-indigo-50 px-3.5 text-xs font-bold text-indigo-700 hover:bg-indigo-100 disabled:opacity-50"
          >
            <Zap className="h-4 w-4" />
            Simulate Race Condition
          </button>
          <button
            type="button"
            onClick={() => setResetOpen(true)}
            disabled={resetting}
            className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-rose-200 bg-white px-3.5 text-xs font-semibold text-rose-700 hover:bg-rose-50 dark:border-rose-900 dark:bg-stone-900 dark:text-rose-400 dark:hover:bg-rose-950/40"
          >
            <RotateCcw className={`h-3.5 w-3.5 ${resetting ? "animate-spin" : ""}`} />
            Reset Demo Data
          </button>
          <button
            type="button"
            onClick={() => setCreateOpen(true)}
            className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-teal-600 px-4 text-xs font-bold text-white shadow-sm hover:bg-teal-700"
          >
            <Plus className="h-4 w-4" />
            New Event
          </button>
        </div>
      </div>

      {/* KPI Cards */}
      <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <p className="text-xs font-medium text-slate-500">Active Events</p>
          <p className="mt-1 text-2xl font-extrabold text-slate-900">{activeEvents}</p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <p className="text-xs font-medium text-slate-500">Confirmed Seats</p>
          <p className="mt-1 text-2xl font-extrabold text-emerald-700">{totalConfirmed}</p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <p className="text-xs font-medium text-slate-500">Waitlist Queue</p>
          <p className="mt-1 text-2xl font-extrabold text-amber-600">{totalWaitlist}</p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <p className="text-xs font-medium text-slate-500">Checked In</p>
          <p className="mt-1 text-2xl font-extrabold text-indigo-700">{totalCheckedIn}</p>
        </div>
      </section>

      {/* Events List */}
      <section className="space-y-3">
        <h2 className="text-sm font-bold uppercase tracking-wider text-slate-500">
          All Campus Events ({events.length})
        </h2>

        {loading ? (
          <div className="space-y-3">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-24 animate-pulse rounded-2xl bg-white" />
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {events.map((ev) => (
              <Link
                key={ev.id}
                href={`/admin/events/${ev.id}`}
                className="group flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:border-indigo-300 hover:shadow-md"
              >
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-indigo-600">{ev.club_name}</span>
                    <StatusBadge status={ev.status} />
                  </div>
                  <h3 className="mt-1.5 text-lg font-bold text-slate-900 group-hover:text-indigo-700">
                    {ev.title}
                  </h3>
                  <p className="mt-1 flex items-center gap-1.5 text-xs text-slate-500">
                    <CalendarDays className="h-3.5 w-3.5" />
                    {formatDateTime(ev.event_time)} · {ev.venue}
                  </p>
                </div>

                <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3 text-xs font-semibold">
                  <div className="flex flex-wrap items-center gap-3 text-slate-600">
                    <span className="flex items-center gap-1">
                      <Users className="h-3.5 w-3.5" />
                      {ev.registered_count}/{ev.max_capacity}
                    </span>
                    <span className="flex items-center gap-1 text-amber-700">
                      <Clock className="h-3.5 w-3.5" />
                      {ev.waitlist_count} waiting
                    </span>
                    <span className="flex items-center gap-1 text-emerald-700">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      {ev.checked_in_count} in
                    </span>
                  </div>
                  <span className="inline-flex items-center gap-1 text-indigo-600">
                    Open Desk <ArrowRight className="h-3.5 w-3.5" />
                  </span>
                </div>
              </Link>
            ))}
          </div>
        )}
      </section>

      {/* Simulated Email / Webhook Outbox Log */}
      <section className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
              <Mail className="h-4 w-4 text-emerald-600" />
              Simulated Email & Webhook Dispatch Log
            </h2>
            <p className="text-xs text-slate-500">
              Every waitlist promotion and club announcement logs an outbound alert here for students who do not check the app.
            </p>
          </div>
          <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-bold text-emerald-700">
            {outbox.length} dispatched
          </span>
        </div>

        {outbox.length === 0 ? (
          <p className="mt-4 text-xs text-slate-500">No simulated emails dispatched yet.</p>
        ) : (
          <div className="mt-4 max-h-72 space-y-2 overflow-y-auto pr-1">
            {outbox.map((log) => (
              <div
                key={log.id}
                className="rounded-xl border border-slate-200 bg-slate-50 p-3 font-mono text-[11px] text-slate-700"
              >
                <div className="mb-1 flex flex-wrap items-center justify-between gap-2 font-sans">
                  <span className="font-bold text-emerald-700">
                    TO: {log.user_name ?? "Student"} ({log.user_email ?? "campus.edu"})
                  </span>
                  <span className="text-slate-400">{formatRelativeTime(log.created_at)}</span>
                </div>
                <p className="leading-relaxed">{log.message}</p>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Create Event Modal */}
      {createOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/60 p-0 backdrop-blur-sm sm:items-center sm:p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleCreateEvent}
            className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-t-3xl bg-white p-6 shadow-2xl sm:rounded-3xl"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-slate-900">Create Campus Event</h2>
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                className="rounded-full p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-4 space-y-3.5">
              <div>
                <label className="text-xs font-semibold text-slate-700">Event Title</label>
                <input
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. Weekend Rust Workshop"
                  className="mt-1 min-h-[42px] w-full rounded-xl border border-slate-200 px-3 text-sm"
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="text-xs font-semibold text-slate-700">Club Name</label>
                  <input
                    required
                    value={clubName}
                    onChange={(e) => setClubName(e.target.value)}
                    className="mt-1 min-h-[42px] w-full rounded-xl border border-slate-200 px-3 text-sm"
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-slate-700">Venue</label>
                  <input
                    required
                    value={venue}
                    onChange={(e) => setVenue(e.target.value)}
                    placeholder="e.g. LH-104"
                    className="mt-1 min-h-[42px] w-full rounded-xl border border-slate-200 px-3 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-700">Description</label>
                <textarea
                  required
                  rows={2}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="What should students expect and bring?"
                  className="mt-1 w-full rounded-xl border border-slate-200 p-3 text-sm"
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="text-xs font-semibold text-slate-700">Event Time</label>
                  <input
                    required
                    type="datetime-local"
                    value={eventTime}
                    onChange={(e) => setEventTime(e.target.value)}
                    className="mt-1 min-h-[42px] w-full rounded-xl border border-slate-200 px-3 text-sm"
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-slate-700">
                    Registration Deadline
                  </label>
                  <input
                    required
                    type="datetime-local"
                    value={deadline}
                    onChange={(e) => setDeadline(e.target.value)}
                    className="mt-1 min-h-[42px] w-full rounded-xl border border-slate-200 px-3 text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="text-xs font-semibold text-slate-700">Max Seats</label>
                  <input
                    required
                    type="number"
                    min={1}
                    value={maxCapacity}
                    onChange={(e) => setMaxCapacity(Number(e.target.value))}
                    className="mt-1 min-h-[42px] w-full rounded-xl border border-slate-200 px-3 text-sm"
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-slate-700">Team Min</label>
                  <input
                    required
                    type="number"
                    min={1}
                    value={teamMin}
                    onChange={(e) => setTeamMin(Number(e.target.value))}
                    className="mt-1 min-h-[42px] w-full rounded-xl border border-slate-200 px-3 text-sm"
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-slate-700">Team Max</label>
                  <input
                    required
                    type="number"
                    min={teamMin}
                    value={teamMax}
                    onChange={(e) => setTeamMax(Number(e.target.value))}
                    className="mt-1 min-h-[42px] w-full rounded-xl border border-slate-200 px-3 text-sm"
                  />
                </div>
              </div>
            </div>

            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                className="min-h-[42px] rounded-xl border border-slate-200 px-4 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-indigo-600 px-5 text-xs font-bold text-white hover:bg-indigo-700 disabled:opacity-60"
              >
                {submitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                Publish Event
              </button>
            </div>
          </form>
        </div>
      )}

      <RaceConditionModal
        open={raceOpen}
        onClose={() => setRaceOpen(false)}
        events={events}
        onCompleted={loadData}
      />

      {/* Reset Demo Data Confirmation Modal */}
      {resetOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-stone-900/50 p-0 backdrop-blur-sm sm:items-center sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Confirm Reset Demo Data"
        >
          <div className="w-full max-w-md rounded-t-3xl bg-white p-6 shadow-2xl sm:rounded-3xl dark:bg-stone-900">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-rose-50 text-rose-600 dark:bg-rose-950/60 dark:text-rose-400">
                  <RotateCcw className="h-5 w-5" />
                </span>
                <div>
                  <h2 className="text-lg font-bold text-stone-900 dark:text-stone-100">
                    Reset Demo Data?
                  </h2>
                  <p className="text-xs text-stone-500 dark:text-stone-400">
                    Restores the clean baseline hackathon dataset
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setResetOpen(false)}
                className="rounded-full p-1 text-stone-400 hover:bg-stone-100 dark:hover:bg-stone-800"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <p className="mt-4 text-xs leading-relaxed text-stone-600 dark:text-stone-300">
              This will clear all current <strong>registrations</strong>, <strong>teams</strong>,{" "}
              <strong>announcements</strong>, and <strong>notifications</strong>, reset all event seat
              counters, and re-seed the 5 baseline demo events.
            </p>

            <div className="mt-6 flex justify-end gap-2.5">
              <button
                type="button"
                disabled={resetting}
                onClick={() => setResetOpen(false)}
                className="min-h-[42px] rounded-xl border border-stone-200 px-4 text-xs font-semibold text-stone-700 hover:bg-stone-50 dark:border-stone-700 dark:text-stone-300 dark:hover:bg-stone-800"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={resetting}
                onClick={handleResetDemo}
                className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-rose-600 px-5 text-xs font-bold text-white hover:bg-rose-700 disabled:opacity-60"
              >
                {resetting ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    Resetting...
                  </>
                ) : (
                  <>
                    <RotateCcw className="h-3.5 w-3.5" />
                    Confirm Reset
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default function AdminDashboardPage() {
  return (
    <Suspense fallback={<div className="h-64 animate-pulse rounded-3xl bg-white" />}>
      <AdminDashboardInner />
    </Suspense>
  );
}
