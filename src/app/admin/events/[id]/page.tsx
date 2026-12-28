"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowUpCircle,
  CheckCircle2,
  Loader2,
  Megaphone,
  QrCode,
  Search,
  Settings,
  ShieldCheck,
  Trash2,
  Users,
  Zap,
} from "lucide-react";
import type { EventDetailResponse, RegistrationStatus } from "@/types/database";
import { useAuth } from "@/components/AuthProvider";
import { useToast } from "@/components/ToastProvider";
import { StatusBadge } from "@/components/StatusBadge";
import { RaceConditionModal } from "@/components/RaceConditionModal";
import { formatRelativeTime, toDatetimeLocalValue } from "@/lib/format";
import { DEMO_ADMIN_ID } from "@/lib/seed-data";

type AdminTab = "checkin" | "registrations" | "teams" | "announcements" | "settings";

export default function AdminEventManagePage() {
  const params = useParams<{ id: string }>();
  const eventId = params.id;
  const { user, loading: authLoading, loginWithUserId } = useAuth();
  const { showToast } = useToast();

  const [detail, setDetail] = useState<EventDetailResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<AdminTab>("checkin");
  const [raceOpen, setRaceOpen] = useState(false);

  // Check-in desk
  const [codeInput, setCodeInput] = useState("");
  const [checkinBusy, setCheckinBusy] = useState(false);
  const [checkinFeedback, setCheckinFeedback] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);

  // Registration filter
  const [regFilter, setRegFilter] = useState<"all" | RegistrationStatus>("all");
  const [regSearch, setRegSearch] = useState("");

  // Announcement form
  const [annTitle, setAnnTitle] = useState("");
  const [annMessage, setAnnMessage] = useState("");
  const [annBusy, setAnnBusy] = useState(false);

  // Settings form
  const [editTitle, setEditTitle] = useState("");
  const [editVenue, setEditVenue] = useState("");
  const [editCap, setEditCap] = useState(10);
  const [editStatus, setEditStatus] = useState<"open" | "closed">("open");
  const [editDeadline, setEditDeadline] = useState("");
  const [settingsBusy, setSettingsBusy] = useState(false);

  const loadDetail = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/events/${eventId}`, { cache: "no-store" });
      if (!res.ok) return;
      const data = (await res.json()) as EventDetailResponse;
      setDetail(data);
      setEditTitle(data.event.title);
      setEditVenue(data.event.venue);
      setEditCap(data.event.max_capacity);
      setEditStatus(data.event.status);
      setEditDeadline(toDatetimeLocalValue(data.event.registration_deadline));
    } finally {
      setLoading(false);
    }
  }, [eventId]);

  useEffect(() => {
    if (!authLoading) loadDetail();
  }, [authLoading, user?.id, loadDetail]);

  const handleCheckIn = async (opts: { checkInCode?: string; registrationId?: string }) => {
    setCheckinBusy(true);
    setCheckinFeedback(null);
    try {
      const res = await fetch(`/api/events/${eventId}/checkin`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(opts),
      });
      const data = await res.json();
      if (!res.ok) {
        const msg = data?.error?.message ?? "Check-in rejected.";
        setCheckinFeedback({ ok: false, message: msg });
        showToast(msg, "error");
        return;
      }
      const msg = `Checked in ${data.user_name} (${data.user_roll_no})!`;
      setCheckinFeedback({ ok: true, message: msg });
      setCodeInput("");
      showToast(msg, "success");
      await loadDetail();
    } finally {
      setCheckinBusy(false);
    }
  };

  const handlePromote = async (registrationId: string) => {
    const res = await fetch(`/api/registrations/${registrationId}/promote`, {
      method: "POST",
    });
    const data = await res.json();
    if (!res.ok) {
      showToast(data?.error?.message ?? "Promotion failed.", "error");
      return;
    }
    showToast(
      `Admin override: ${data.user_name} promoted to CONFIRMED & notified (in-app + email)!`,
      "success"
    );
    await loadDetail();
  };

  const handleRemoveReg = async (userId: string, name: string) => {
    if (
      !window.confirm(
        `Remove ${name}'s registration? If they held a confirmed seat, the oldest waitlisted student will be auto-promoted.`
      )
    ) {
      return;
    }
    const res = await fetch(`/api/events/${eventId}/cancel`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ userId }),
    });
    const data = await res.json();
    if (!res.ok) {
      showToast(data?.error?.message ?? "Could not remove registration.", "error");
      return;
    }
    if (data.promoted_user_name) {
      showToast(
        `Removed ${name}. Auto-promoted ${data.promoted_user_name} from waitlist!`,
        "success"
      );
    } else {
      showToast(`Removed ${name}'s registration.`, "info");
    }
    await loadDetail();
  };

  const handlePostAnnouncement = async (e: React.FormEvent) => {
    e.preventDefault();
    setAnnBusy(true);
    try {
      const res = await fetch(`/api/events/${eventId}/announcements`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: annTitle, message: annMessage }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data?.error?.message ?? "Failed to post announcement.", "error");
        return;
      }
      setAnnTitle("");
      setAnnMessage("");
      showToast(
        `Published! Sent ${data.recipients_count} in-app + ${data.recipients_count} simulated email alerts.`,
        "success"
      );
      await loadDetail();
    } finally {
      setAnnBusy(false);
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSettingsBusy(true);
    try {
      const res = await fetch(`/api/events/${eventId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: editTitle,
          venue: editVenue,
          max_capacity: Number(editCap),
          status: editStatus,
          registration_deadline: editDeadline,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data?.error?.message ?? "Update failed.", "error");
        return;
      }
      if (data.promoted_count > 0) {
        showToast(
          `Saved! Capacity boost auto-promoted ${data.promoted_count} waitlisted student(s)!`,
          "success"
        );
      } else {
        showToast("Event settings updated.", "success");
      }
      await loadDetail();
    } finally {
      setSettingsBusy(false);
    }
  };

  if (!authLoading && user?.role !== "club_admin") {
    return (
      <div className="mx-auto max-w-md rounded-2xl border border-slate-200 bg-white p-8 text-center">
        <ShieldCheck className="mx-auto h-10 w-10 text-indigo-600" />
        <h1 className="mt-3 text-xl font-bold text-slate-900">Club Admin Required</h1>
        <button
          type="button"
          onClick={async () => {
            await loginWithUserId(DEMO_ADMIN_ID);
            showToast("Switched to Demo Club Admin", "success");
          }}
          className="mt-4 inline-flex min-h-[44px] items-center rounded-xl bg-indigo-600 px-5 text-sm font-bold text-white"
        >
          Switch to Demo Admin
        </button>
      </div>
    );
  }

  if (loading || !detail) {
    return <div className="h-64 animate-pulse rounded-3xl bg-white" />;
  }

  const { event, teams, announcements, registrations = [] } = detail;
  const filteredRegs = registrations.filter((r) => {
    if (regFilter !== "all" && r.status !== regFilter) return false;
    if (regSearch.trim()) {
      const q = regSearch.toLowerCase();
      return (
        r.user_name.toLowerCase().includes(q) ||
        r.user_roll_no.toLowerCase().includes(q) ||
        r.check_in_code.includes(q)
      );
    }
    return true;
  });

  const tabs: Array<{ key: AdminTab; label: string; icon: React.ElementType }> = [
    { key: "checkin", label: "Check-In Desk", icon: QrCode },
    { key: "registrations", label: `Roster (${registrations.length})`, icon: Users },
    { key: "teams", label: `Teams (${teams.length})`, icon: ShieldCheck },
    { key: "announcements", label: `Alerts (${announcements.length})`, icon: Megaphone },
    { key: "settings", label: "Settings", icon: Settings },
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Link
          href="/admin"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Admin Console
        </Link>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setRaceOpen(true)}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-indigo-200 bg-indigo-50 px-3 text-xs font-bold text-indigo-700 hover:bg-indigo-100"
          >
            <Zap className="h-3.5 w-3.5" />
            Test Race Condition
          </button>
          <Link
            href={`/events/${event.id}`}
            className="inline-flex min-h-[38px] items-center rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            Student View
          </Link>
        </div>
      </div>

      {/* Header Summary */}
      <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-xs font-semibold text-indigo-600">{event.club_name}</p>
            <h1 className="text-xl font-extrabold text-slate-900 sm:text-2xl">{event.title}</h1>
          </div>
          <StatusBadge status={event.status} />
        </div>

        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-xl bg-slate-50 p-3">
            <p className="text-[11px] font-medium text-slate-500">Confirmed / Cap</p>
            <p className="text-lg font-extrabold text-slate-900">
              {event.registered_count} / {event.max_capacity}
            </p>
          </div>
          <div className="rounded-xl bg-amber-50 p-3">
            <p className="text-[11px] font-medium text-amber-800">Waitlisted</p>
            <p className="text-lg font-extrabold text-amber-700">{event.waitlist_count}</p>
          </div>
          <div className="rounded-xl bg-indigo-50 p-3">
            <p className="text-[11px] font-medium text-indigo-700">Checked In</p>
            <p className="text-lg font-extrabold text-indigo-700">{event.checked_in_count}</p>
          </div>
          <div className="rounded-xl bg-emerald-50 p-3">
            <p className="text-[11px] font-medium text-emerald-700">Teams</p>
            <p className="text-lg font-extrabold text-emerald-700">{event.team_count}</p>
          </div>
        </div>
      </section>

      {/* Tab Navigation */}
      <div className="flex gap-2 overflow-x-auto pb-1">
        {tabs.map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.key}
              type="button"
              onClick={() => setTab(t.key)}
              className={`inline-flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-xl px-4 text-xs font-bold transition ${
                tab === t.key
                  ? "bg-teal-600 text-white shadow-sm"
                  : "border border-stone-200 bg-white text-stone-600 hover:bg-stone-50"
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {t.label}
            </button>
          );
        })}
      </div>

      {/* CHECK-IN DESK */}
      {tab === "checkin" && (
        <section className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="text-lg font-bold text-slate-900">Attendance Check-In Desk</h2>
          <p className="mt-1 text-xs text-slate-500">
            Enter a student&apos;s 6-digit code (or paste a scanned QR string like{" "}
            <code className="font-mono">CLUBSYNC:...</code>). Double check-ins, waitlisted, and cancelled tickets are strictly rejected.
          </p>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (codeInput.trim()) handleCheckIn({ checkInCode: codeInput });
            }}
            className="mt-4 flex flex-col gap-2.5 sm:flex-row"
          >
            <input
              type="text"
              value={codeInput}
              onChange={(e) => setCodeInput(e.target.value)}
              placeholder="Enter 6-digit code (e.g. 482910)"
              className="min-h-[50px] flex-1 rounded-xl border-2 border-slate-200 px-4 font-mono text-lg tracking-widest text-slate-900 focus:border-indigo-500"
            />
            <button
              type="submit"
              disabled={checkinBusy || !codeInput.trim()}
              className="inline-flex min-h-[50px] items-center justify-center gap-2 rounded-xl bg-teal-600 px-6 text-sm font-bold text-white hover:bg-teal-700 disabled:opacity-50"
            >
              {checkinBusy ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <CheckCircle2 className="h-4 w-4" />
              )}
              Verify & Check In
            </button>
          </form>

          {checkinFeedback && (
            <div
              className={`mt-4 flex items-center gap-2.5 rounded-xl border p-3.5 text-sm font-semibold ${
                checkinFeedback.ok
                  ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                  : "border-rose-200 bg-rose-50 text-rose-800"
              }`}
            >
              {checkinFeedback.ok ? (
                <CheckCircle2 className="h-5 w-5 shrink-0" />
              ) : (
                <AlertTriangle className="h-5 w-5 shrink-0" />
              )}
              <span>{checkinFeedback.message}</span>
            </div>
          )}

          {/* Quick Reference of Codes for Live Demo */}
          <div className="mt-6 border-t border-slate-100 pt-4">
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
              Quick Demo Reference (Tap to fill code)
            </p>
            <div className="mt-2.5 flex flex-wrap gap-2">
              {registrations.map((r) => (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => setCodeInput(r.check_in_code)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs hover:border-indigo-300"
                >
                  <span className="font-mono font-bold text-slate-800">{r.check_in_code}</span>
                  <span className="text-slate-500">{r.user_name.split(" ")[0]}</span>
                  <span
                    className={`rounded px-1 text-[9px] font-bold uppercase ${
                      r.status === "confirmed"
                        ? "bg-emerald-100 text-emerald-700"
                        : r.status === "checked_in"
                        ? "bg-indigo-100 text-indigo-700"
                        : r.status === "waitlisted"
                        ? "bg-amber-100 text-amber-700"
                        : "bg-rose-100 text-rose-700"
                    }`}
                  >
                    {r.status}
                  </span>
                </button>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* REGISTRATIONS TABLE */}
      {tab === "registrations" && (
        <section className="space-y-4 rounded-3xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex gap-1.5 overflow-x-auto pb-1 sm:pb-0">
              {(["all", "confirmed", "waitlisted", "checked_in", "cancelled"] as const).map((f) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => setRegFilter(f)}
                  className={`min-h-[34px] shrink-0 rounded-full px-3 text-[11px] font-bold capitalize ${
                    regFilter === f
                      ? "bg-indigo-600 text-white"
                      : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                  }`}
                >
                  {f.replace("_", " ")}
                </button>
              ))}
            </div>
            <div className="relative sm:w-56">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={regSearch}
                onChange={(e) => setRegSearch(e.target.value)}
                placeholder="Name, roll no, code..."
                className="min-h-[36px] w-full rounded-xl border border-slate-200 pl-8 pr-3 text-xs"
              />
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[700px] text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-[11px] font-bold uppercase tracking-wider text-slate-400 dark:border-stone-800">
                  <th className="py-2.5 pr-3">Student</th>
                  <th className="py-2.5 pr-3">Roll No</th>
                  <th className="py-2.5 pr-3">Team</th>
                  <th className="py-2.5 pr-3">Check-In Code</th>
                  <th className="py-2.5 pr-3">Status</th>
                  <th className="py-2.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-stone-800">
                {filteredRegs.map((r) => (
                  <tr key={r.id} className="hover:bg-slate-50/70 dark:hover:bg-stone-800/40">
                    <td className="py-3 pr-3">
                      <p className="font-semibold text-slate-900 dark:text-stone-100">{r.user_name}</p>
                      <p className="text-[11px] text-slate-500 dark:text-stone-400">{r.user_email}</p>
                    </td>
                    <td className="py-3 pr-3">
                      <span className="inline-flex rounded-md bg-stone-100 px-2 py-0.5 font-mono text-[11px] font-bold text-stone-800 dark:bg-stone-800 dark:text-stone-200">
                        {r.user_roll_no}
                      </span>
                    </td>
                    <td className="py-3 pr-3 text-slate-600 dark:text-stone-300">
                      {r.team_name ?? "—"}
                    </td>
                    <td className="py-3 pr-3 font-mono font-bold text-slate-800">
                      {r.check_in_code}
                    </td>
                    <td className="py-3 pr-3">
                      <StatusBadge status={r.status} waitlistPosition={r.waitlist_position} />
                    </td>
                    <td className="py-3 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        {r.status === "confirmed" && (
                          <button
                            type="button"
                            onClick={() => handleCheckIn({ registrationId: r.id })}
                            className="inline-flex items-center gap-1 rounded-lg bg-indigo-50 px-2.5 py-1.5 text-[11px] font-bold text-indigo-700 hover:bg-indigo-100"
                          >
                            <CheckCircle2 className="h-3 w-3" />
                            Check In
                          </button>
                        )}
                        {r.status === "waitlisted" && (
                          <button
                            type="button"
                            onClick={() => handlePromote(r.id)}
                            className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 px-2.5 py-1.5 text-[11px] font-bold text-emerald-700 hover:bg-emerald-100"
                          >
                            <ArrowUpCircle className="h-3 w-3" />
                            Promote
                          </button>
                        )}
                        {r.status !== "cancelled" && (
                          <button
                            type="button"
                            onClick={() => handleRemoveReg(r.user_id, r.user_name)}
                            className="inline-flex items-center gap-1 rounded-lg bg-rose-50 px-2.5 py-1.5 text-[11px] font-bold text-rose-700 hover:bg-rose-100"
                            title="Remove registration (auto-promotes waitlist)"
                          >
                            <Trash2 className="h-3 w-3" />
                            Remove
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {filteredRegs.length === 0 && (
              <p className="py-8 text-center text-xs text-slate-500">No registrations match.</p>
            )}
          </div>
        </section>
      )}

      {/* TEAMS ROSTER */}
      {tab === "teams" && (
        <section className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="text-lg font-bold text-slate-900">Team Rosters</h2>
          {teams.length === 0 ? (
            <p className="mt-3 text-sm text-slate-500">No teams formed for this event.</p>
          ) : (
            <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
              {teams.map((t) => (
                <div key={t.id} className="rounded-2xl border border-slate-200 p-4">
                  <div className="flex items-start justify-between">
                    <div>
                      <h3 className="font-bold text-slate-900">{t.name}</h3>
                      <p className="text-xs text-slate-500">
                        Invite Code:{" "}
                        <span className="font-mono font-bold text-indigo-700">
                          {t.invite_code}
                        </span>
                      </p>
                    </div>
                    <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 text-xs font-bold text-indigo-700">
                      {t.member_count}/{event.team_size_max}
                    </span>
                  </div>
                  <ul className="mt-3 space-y-1.5 border-t border-slate-100 pt-2.5 text-xs">
                    {t.members.map((m) => (
                      <li key={m.user_id} className="flex items-center justify-between">
                        <span className="font-medium text-slate-800">
                          {m.name} ({m.roll_no}) {m.is_leader ? "👑" : ""}
                        </span>
                        <StatusBadge status={m.status} />
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* ANNOUNCEMENTS */}
      {tab === "announcements" && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          <form
            onSubmit={handlePostAnnouncement}
            className="space-y-3.5 rounded-3xl border border-slate-200 bg-white p-6 shadow-sm"
          >
            <h2 className="text-lg font-bold text-slate-900">Post Targeted Announcement</h2>
            <p className="text-xs text-slate-500">
              Sends both an <strong>in-app notification</strong> and a{" "}
              <strong>simulated email alert</strong> to all active (confirmed, checked-in, waitlisted) registrants.
            </p>
            <div>
              <label className="text-xs font-semibold text-slate-700">Title</label>
              <input
                required
                value={annTitle}
                onChange={(e) => setAnnTitle(e.target.value)}
                placeholder="e.g. Room Changed to LH-105"
                className="mt-1 min-h-[42px] w-full rounded-xl border border-slate-200 px-3 text-sm"
              />
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-700">Message</label>
              <textarea
                required
                rows={4}
                value={annMessage}
                onChange={(e) => setAnnMessage(e.target.value)}
                placeholder="Share clear venue/schedule instructions..."
                className="mt-1 w-full rounded-xl border border-slate-200 p-3 text-sm"
              />
            </div>
            <button
              type="submit"
              disabled={annBusy}
              className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 text-sm font-bold text-white hover:bg-indigo-700 disabled:opacity-60"
            >
              {annBusy ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Megaphone className="h-4 w-4" />
              )}
              Broadcast to All Registrants
            </button>
          </form>

          <section className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
            <h2 className="text-base font-bold text-slate-900">Published Announcements</h2>
            {announcements.length === 0 ? (
              <p className="mt-3 text-xs text-slate-500">None posted yet.</p>
            ) : (
              <div className="mt-3 space-y-3">
                {announcements.map((a) => (
                  <div key={a.id} className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
                    <p className="text-sm font-bold text-slate-900">{a.title}</p>
                    <p className="mt-1 text-xs text-slate-600">{a.message}</p>
                    <p className="mt-1.5 text-[11px] text-slate-400">
                      {a.author_name} · {formatRelativeTime(a.created_at)}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {/* SETTINGS & CAPACITY OVERRIDE */}
      {tab === "settings" && (
        <form
          onSubmit={handleSaveSettings}
          className="max-w-xl space-y-4 rounded-3xl border border-slate-200 bg-white p-6 shadow-sm"
        >
          <div>
            <h2 className="text-lg font-bold text-slate-900">Event Settings & Capacity Override</h2>
            <p className="text-xs text-slate-500">
              Increasing <strong>Max Capacity</strong> immediately auto-promotes the oldest waitlisted students in FIFO order.
            </p>
          </div>

          <div>
            <label className="text-xs font-semibold text-slate-700">Title</label>
            <input
              required
              value={editTitle}
              onChange={(e) => setEditTitle(e.target.value)}
              className="mt-1 min-h-[42px] w-full rounded-xl border border-slate-200 px-3 text-sm"
            />
          </div>
          <div>
            <label className="text-xs font-semibold text-slate-700">Venue</label>
            <input
              required
              value={editVenue}
              onChange={(e) => setEditVenue(e.target.value)}
              className="mt-1 min-h-[42px] w-full rounded-xl border border-slate-200 px-3 text-sm"
            />
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="text-xs font-semibold text-slate-700">
                Max Capacity (min: {event.registered_count})
              </label>
              <input
                required
                type="number"
                min={Math.max(1, event.registered_count)}
                value={editCap}
                onChange={(e) => setEditCap(Number(e.target.value))}
                className="mt-1 min-h-[42px] w-full rounded-xl border border-slate-200 px-3 text-sm"
              />
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-700">Status</label>
              <select
                value={editStatus}
                onChange={(e) => setEditStatus(e.target.value as "open" | "closed")}
                className="mt-1 min-h-[42px] w-full rounded-xl border border-slate-200 bg-white px-3 text-sm"
              >
                <option value="open">Open for Registration</option>
                <option value="closed">Closed</option>
              </select>
            </div>
          </div>
          <div>
            <label className="text-xs font-semibold text-slate-700">Registration Deadline</label>
            <input
              required
              type="datetime-local"
              value={editDeadline}
              onChange={(e) => setEditDeadline(e.target.value)}
              className="mt-1 min-h-[42px] w-full rounded-xl border border-slate-200 px-3 text-sm"
            />
          </div>

          <button
            type="submit"
            disabled={settingsBusy}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-indigo-600 px-5 text-sm font-bold text-white hover:bg-indigo-700 disabled:opacity-60"
          >
            {settingsBusy && <Loader2 className="h-4 w-4 animate-spin" />}
            Save Changes & Apply Capacity
          </button>
        </form>
      )}

      <RaceConditionModal
        open={raceOpen}
        onClose={() => setRaceOpen(false)}
        events={[event]}
        defaultEventId={event.id}
        onCompleted={loadDetail}
      />
    </div>
  );
}
