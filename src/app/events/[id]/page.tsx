"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import {
  ArrowLeft,
  CalendarDays,
  CalendarPlus,
  Check,
  Clock,
  Copy,
  Crown,
  Loader2,
  LogOut,
  MapPin,
  Megaphone,
  QrCode,
  ShieldCheck,
  UserPlus,
  Users,
  XCircle,
} from "lucide-react";
import type { EventDetailResponse } from "@/types/database";
import { useAuth } from "@/components/AuthProvider";
import { useToast } from "@/components/ToastProvider";
import { StatusBadge } from "@/components/StatusBadge";
import { TicketModal } from "@/components/TicketModal";
import { formatDateTime, formatRelativeTime } from "@/lib/format";
import { downloadEventIcs } from "@/lib/calendar-export";

export default function EventDetailPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const eventId = params.id;
  const { user, refreshAuth } = useAuth();
  const { showToast } = useToast();

  const [detail, setDetail] = useState<EventDetailResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);

  const [actionBusy, setActionBusy] = useState(false);
  const [ticketOpen, setTicketOpen] = useState(false);

  // Team forms
  const [teamName, setTeamName] = useState("");
  const [inviteInput, setInviteInput] = useState("");
  const [teamBusy, setTeamBusy] = useState(false);
  const [copiedInvite, setCopiedInvite] = useState(false);

  const loadDetail = useCallback(async () => {
    try {
      const res = await fetch(`/api/events/${eventId}`, { cache: "no-store" });
      if (res.status === 404) {
        setNotFound(true);
        return;
      }
      if (!res.ok) throw new Error("Failed to fetch event");
      const data = (await res.json()) as EventDetailResponse;
      setDetail(data);
    } catch {
      showToast("Could not load event details.", "error");
    } finally {
      setLoading(false);
    }
  }, [eventId, showToast]);

  useEffect(() => {
    loadDetail();
  }, [loadDetail, user?.id]);

  const requireLoginRedirect = () => {
    showToast("Sign in with one-click Demo Login first.", "info");
    router.push("/login");
  };

  const handleRegister = async () => {
    if (!user) return requireLoginRedirect();
    if (actionBusy || isRegistered) return;
    setActionBusy(true);
    try {
      const res = await fetch(`/api/events/${eventId}/register`, { method: "POST" });
      const data = await res.json();
      if (!res.ok) {
        showToast(data?.error?.message ?? "Registration failed.", "error");
        if (data?.error?.code === "ALREADY_REGISTERED") {
          await loadDetail();
        }
        return;
      }

      if (data?.registration?.status === "confirmed") {
        // Immediately update local state so Register Now is replaced without waiting
        setDetail((prev) =>
          prev
            ? {
                ...prev,
                event: {
                  ...prev.event,
                  registered_count:
                    data.registered_count ?? prev.event.registered_count + 1,
                  my_registration: {
                    ...data.registration,
                    waitlist_position: null,
                  },
                },
              }
            : prev
        );
        showToast(
          `Registered! Seat confirmed. Check-in code: ${data.registration.check_in_code}`,
          "success"
        );
      } else if (
        data?.registration?.status === "waitlisted" &&
        data.waitlist_position != null
      ) {
        setDetail((prev) =>
          prev
            ? {
                ...prev,
                event: {
                  ...prev.event,
                  waitlist_count: prev.event.waitlist_count + 1,
                  my_registration: {
                    ...data.registration,
                    waitlist_position: data.waitlist_position,
                  },
                },
              }
            : prev
        );
        showToast(
          `Event full — you are #${data.waitlist_position} on the waitlist.`,
          "info"
        );
      } else {
        showToast(
          data?.error?.message ?? "Registration failed — invalid server response.",
          "error"
        );
        return;
      }

      await Promise.all([loadDetail(), refreshAuth()]);
    } finally {
      setActionBusy(false);
    }
  };

  const handleCancel = async () => {
    if (!user) return requireLoginRedirect();
    if (!window.confirm("Cancel your registration for this event? If you hold a seat, the next waitlisted student will be promoted automatically.")) {
      return;
    }
    setActionBusy(true);
    try {
      const res = await fetch(`/api/events/${eventId}/cancel`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data?.error?.message ?? "Cancellation failed.", "error");
        return;
      }
      if (data.promoted_user_name) {
        showToast(
          `Registration cancelled. ${data.promoted_user_name} was auto-promoted from the waitlist!`,
          "success"
        );
      } else {
        showToast("Registration cancelled.", "info");
      }
      await Promise.all([loadDetail(), refreshAuth()]);
    } finally {
      setActionBusy(false);
    }
  };

  const handleCreateTeam = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return requireLoginRedirect();
    if (!teamName.trim()) return;
    setTeamBusy(true);
    try {
      const res = await fetch("/api/teams/create", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ eventId, name: teamName }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data?.error?.message ?? "Could not create team.", "error");
        return;
      }
      setTeamName("");
      showToast(
        `Team "${data.team.name}" created! Invite code: ${data.team.invite_code}`,
        "success"
      );
      await Promise.all([loadDetail(), refreshAuth()]);
    } finally {
      setTeamBusy(false);
    }
  };

  const handleJoinTeam = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return requireLoginRedirect();
    if (!inviteInput.trim()) return;
    setTeamBusy(true);
    try {
      const res = await fetch("/api/teams/join", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ inviteCode: inviteInput }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data?.error?.message ?? "Could not join team.", "error");
        return;
      }
      setInviteInput("");
      showToast(`Joined team "${data.team.name}"!`, "success");
      await Promise.all([loadDetail(), refreshAuth()]);
    } finally {
      setTeamBusy(false);
    }
  };

  const handleLeaveTeam = async () => {
    if (!user) return;
    const isLeader = detail?.event.my_team?.leader_id === user.id;
    const msg = isLeader
      ? "Leave this team? Leadership will automatically transfer to the next oldest teammate (or dissolve the team if you are the last member)."
      : "Leave this team?";
    if (!window.confirm(msg)) return;
    setTeamBusy(true);
    try {
      const res = await fetch("/api/teams/leave", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ eventId }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data?.error?.message ?? "Could not leave team.", "error");
        return;
      }
      if (data.action === "dissolved") {
        showToast(`Left team "${data.team_name}" — team was empty and dissolved.`, "info");
      } else if (data.action === "leadership_transferred") {
        showToast(`Left team "${data.team_name}". Leadership transferred automatically!`, "info");
      } else {
        showToast(`Left team "${data.team_name}".`, "info");
      }
      await Promise.all([loadDetail(), refreshAuth()]);
    } finally {
      setTeamBusy(false);
    }
  };

  const copyInviteCode = async (code: string) => {
    await navigator.clipboard.writeText(code).catch(() => {});
    setCopiedInvite(true);
    showToast(`Copied invite code ${code}`, "success");
    setTimeout(() => setCopiedInvite(false), 2000);
  };

  if (loading) {
    return (
      <div className="space-y-4">
        <div className="h-8 w-32 animate-pulse rounded bg-slate-200" />
        <div className="h-64 animate-pulse rounded-3xl bg-white" />
      </div>
    );
  }

  if (notFound || !detail) {
    return (
      <div className="mx-auto max-w-md rounded-2xl border border-slate-200 bg-white p-8 text-center">
        <h1 className="text-xl font-bold text-slate-900">Event not found</h1>
        <Link
          href="/"
          className="mt-4 inline-flex min-h-[40px] items-center rounded-xl bg-indigo-600 px-4 text-xs font-semibold text-white"
        >
          Back to Events
        </Link>
      </div>
    );
  }

  const { event, teams, announcements } = detail;
  const myReg = event.my_registration;
  const isRegistered = !!myReg && myReg.status !== "cancelled";
  const isTeamEvent = event.team_size_max > 1;
  const seatsLeft = Math.max(0, event.max_capacity - event.registered_count);
  const fillPct = Math.min(100, Math.round((event.registered_count / event.max_capacity) * 100));
  const deadlinePassed = new Date(event.registration_deadline).getTime() < Date.now();

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Events
        </Link>

        {user?.role === "club_admin" && (
          <Link
            href={`/admin/events/${event.id}`}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-teal-50 px-3.5 text-xs font-bold text-teal-800 ring-1 ring-inset ring-teal-200 hover:bg-teal-100"
          >
            <ShieldCheck className="h-4 w-4" />
            Manage Event & Check-In
          </Link>
        )}
      </div>

      {/* Main Event Header */}
      <section className="rounded-3xl border border-stone-200 bg-white p-6 shadow-sm sm:p-8 dark:border-stone-800 dark:bg-stone-900">
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-full bg-stone-100 px-3 py-1 text-xs font-semibold text-stone-700 dark:bg-stone-800 dark:text-stone-200">
            {event.club_name}
          </span>
          <StatusBadge status={event.status} />
          <span className="rounded-full bg-teal-50 px-3 py-1 text-xs font-semibold text-teal-800 dark:bg-teal-950/60 dark:text-teal-300">
            {isTeamEvent
              ? `Teams: ${event.team_size_min}–${event.team_size_max} members`
              : "Solo Event"}
          </span>
        </div>

        <h1 className="mt-3 text-2xl font-extrabold tracking-tight text-stone-900 sm:text-3xl dark:text-stone-100">
          {event.title}
        </h1>
        <p className="mt-2.5 max-w-3xl text-sm leading-relaxed text-stone-600 sm:text-base dark:text-stone-300">
          {event.description}
        </p>

        <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="flex items-start gap-2.5 rounded-2xl bg-[#FAF8F5] p-3.5 dark:bg-stone-800/70">
            <CalendarDays className="mt-0.5 h-4 w-4 text-teal-600 dark:text-teal-400" />
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wide text-stone-400 dark:text-stone-400">
                Event Time
              </p>
              <p className="text-sm font-semibold text-stone-900 dark:text-stone-100">
                {formatDateTime(event.event_time)}
              </p>
            </div>
          </div>
          <div className="flex items-start gap-2.5 rounded-2xl bg-[#FAF8F5] p-3.5 dark:bg-stone-800/70">
            <MapPin className="mt-0.5 h-4 w-4 text-teal-600 dark:text-teal-400" />
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wide text-stone-400 dark:text-stone-400">
                Venue
              </p>
              <p className="text-sm font-semibold text-stone-900 dark:text-stone-100">
                {event.venue}
              </p>
            </div>
          </div>
          <div className="flex items-start gap-2.5 rounded-2xl bg-[#FAF8F5] p-3.5 dark:bg-stone-800/70">
            <Clock className="mt-0.5 h-4 w-4 text-teal-600 dark:text-teal-400" />
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wide text-stone-400 dark:text-stone-400">
                Deadline
              </p>
              <p
                className={`text-sm font-semibold ${
                  deadlinePassed
                    ? "text-rose-600 dark:text-rose-400"
                    : "text-stone-900 dark:text-stone-100"
                }`}
              >
                {formatDateTime(event.registration_deadline)}
              </p>
            </div>
          </div>
        </div>

        {/* Live Seat Bar & Action Area */}
        <div className="mt-6 flex flex-col gap-5 rounded-2xl border border-stone-200 bg-[#FAF8F5] p-5 md:flex-row md:items-center md:justify-between dark:border-stone-700 dark:bg-stone-800/70">
          <div className="flex-1">
            <div className="flex flex-wrap items-center justify-between gap-2 text-sm font-bold text-stone-900 dark:text-stone-100">
              <span>
                {event.registered_count} / {event.max_capacity} confirmed seats
              </span>
              {event.waitlist_count > 0 ? (
                <span className="text-xs font-semibold text-amber-700 dark:text-amber-400">
                  {event.waitlist_count} waiting in FIFO queue
                </span>
              ) : (
                <span className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                  {seatsLeft} {seatsLeft === 1 ? "seat" : "seats"} available
                </span>
              )}
            </div>
            <div className="mt-2 h-2.5 w-full overflow-hidden rounded-full bg-stone-200 dark:bg-stone-700">
              <div
                className={`h-full rounded-full transition-all ${
                  seatsLeft === 0
                    ? "bg-amber-500"
                    : seatsLeft === 1
                    ? "bg-rose-500"
                    : "bg-teal-600"
                }`}
                style={{ width: `${fillPct}%` }}
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {!isRegistered ? (
              <button
                type="button"
                disabled={actionBusy || event.status === "closed" || deadlinePassed}
                onClick={handleRegister}
                className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-xl bg-teal-600 px-6 text-sm font-bold text-white shadow-sm transition hover:bg-teal-700 disabled:cursor-not-allowed disabled:bg-stone-300 dark:disabled:bg-stone-700 dark:disabled:text-stone-400"
              >
                {actionBusy && <Loader2 className="h-4 w-4 animate-spin" />}
                {event.status === "closed"
                  ? "Registrations Closed"
                  : deadlinePassed
                  ? "Deadline Passed"
                  : seatsLeft === 0
                  ? "Join Waitlist"
                  : "Register Now"}
              </button>
            ) : (
              <>
                <span className="inline-flex min-h-[46px] items-center rounded-xl border border-stone-200 bg-white px-4 text-xs font-bold text-stone-600 dark:border-stone-700 dark:bg-stone-900 dark:text-stone-300">
                  Already Registered
                </span>
                {(myReg.status === "confirmed" || myReg.status === "checked_in") && (
                  <>
                    <button
                      type="button"
                      onClick={() => setTicketOpen(true)}
                      className="inline-flex min-h-[46px] items-center gap-2 rounded-xl bg-teal-600 px-5 text-sm font-bold text-white shadow-sm hover:bg-teal-700"
                    >
                      <QrCode className="h-4 w-4" />
                      View Ticket ({myReg.check_in_code})
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        downloadEventIcs({
                          id: event.id,
                          title: event.title,
                          clubName: event.club_name,
                          venue: event.venue,
                          eventTime: event.event_time,
                          checkInCode: myReg.check_in_code,
                        })
                      }
                      className="inline-flex min-h-[46px] items-center gap-1.5 rounded-xl border border-stone-200 bg-white px-4 text-xs font-semibold text-stone-700 hover:bg-stone-50 dark:border-stone-700 dark:bg-stone-900 dark:text-stone-200 dark:hover:bg-stone-800"
                      title="Download .ics calendar invite"
                    >
                      <CalendarPlus className="h-4 w-4 text-teal-600 dark:text-teal-400" />
                      Add to Calendar
                    </button>
                  </>
                )}
                {myReg.status !== "checked_in" && (
                  <button
                    type="button"
                    disabled={actionBusy}
                    onClick={handleCancel}
                    className="inline-flex min-h-[46px] items-center gap-1.5 rounded-xl border border-rose-200 bg-white px-4 text-sm font-semibold text-rose-600 hover:bg-rose-50 disabled:opacity-60 dark:border-rose-900 dark:bg-stone-900 dark:text-rose-400 dark:hover:bg-rose-950/40"
                  >
                    <XCircle className="h-4 w-4" />
                    Cancel
                  </button>
                )}
              </>
            )}
          </div>
        </div>

        {/* Registration Status Banner */}
        {myReg && myReg.status !== "cancelled" && (
          <div
            className={`mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border p-4 ${
              myReg.status === "waitlisted"
                ? "border-amber-200 bg-amber-50 text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200"
                : myReg.status === "checked_in"
                ? "border-teal-200 bg-teal-50 text-teal-900 dark:border-teal-800 dark:bg-teal-950/40 dark:text-teal-200"
                : "border-emerald-200 bg-emerald-50 text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200"
            }`}
          >
            <div className="space-y-0.5">
              <div className="flex items-center gap-2">
                <StatusBadge
                  status={myReg.status}
                  waitlistPosition={myReg.waitlist_position}
                />
                <span className="text-xs font-semibold">
                  {myReg.status === "waitlisted"
                    ? "You will be auto-promoted and alerted via in-app + email if a seat opens."
                    : myReg.status === "checked_in"
                    ? "Attendance verified at the desk."
                    : "Your seat is locked and guaranteed."}
                </span>
              </div>
              {(myReg.status === "confirmed" || myReg.status === "checked_in") && (
                <p className="font-mono text-xs opacity-80">
                  Check-in Code: <strong>{myReg.check_in_code}</strong>
                </p>
              )}
            </div>
          </div>
        )}
      </section>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Left 2 cols: Team Formation (if enabled) */}
        <div className="space-y-6 lg:col-span-2">
          {isTeamEvent ? (
            <section className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="flex items-center gap-2 text-lg font-bold text-slate-900">
                    <Users className="h-5 w-5 text-indigo-600" />
                    Team Formation
                  </h2>
                  <p className="text-xs text-slate-500">
                    Teams must be between {event.team_size_min} and {event.team_size_max} members.
                    One team per student per event.
                  </p>
                </div>
                <span className="rounded-full bg-stone-100 px-2.5 py-1 text-xs font-semibold text-stone-600 dark:bg-stone-800 dark:text-stone-300">
                  {teams.length} {teams.length === 1 ? "team" : "teams"} formed
                </span>
              </div>

              {!isRegistered ? (
                <div className="mt-4 rounded-2xl border border-dashed border-stone-300 bg-[#FAF8F5] p-5 text-center text-xs text-stone-600 dark:border-stone-700 dark:bg-stone-800/60 dark:text-stone-300">
                  Register for this event first to create a team or join one with a 6-character invite code.
                </div>
              ) : event.my_team ? (
                <div className="mt-4 rounded-2xl border border-teal-200 bg-teal-50/40 p-5 dark:border-teal-800 dark:bg-teal-950/30">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <p className="text-[11px] font-bold uppercase tracking-wider text-teal-700 dark:text-teal-400">
                        Your Team
                      </p>
                      <h3 className="mt-0.5 text-xl font-extrabold text-slate-900">
                        {event.my_team.name}
                      </h3>
                      <p className="text-xs text-slate-600">
                        {event.my_team.member_count} / {event.team_size_max} members
                        {event.my_team.member_count < event.team_size_min && (
                          <span className="ml-2 font-semibold text-amber-700">
                            (Need {event.team_size_min - event.my_team.member_count} more)
                          </span>
                        )}
                      </p>
                    </div>

                    <div className="flex items-center gap-2 rounded-xl border border-indigo-200 bg-white px-3.5 py-2 shadow-sm">
                      <div>
                        <p className="text-[10px] font-bold uppercase text-slate-400">
                          Invite Code
                        </p>
                        <p className="font-mono text-lg font-extrabold tracking-widest text-indigo-700">
                          {event.my_team.invite_code}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => copyInviteCode(event.my_team!.invite_code)}
                        className="rounded-lg bg-indigo-50 p-2 text-indigo-700 hover:bg-indigo-100"
                        title="Copy invite code"
                      >
                        {copiedInvite ? (
                          <Check className="h-4 w-4 text-emerald-600" />
                        ) : (
                          <Copy className="h-4 w-4" />
                        )}
                      </button>
                    </div>
                  </div>

                  <div className="mt-4 divide-y divide-slate-200/70 rounded-xl border border-slate-200 bg-white">
                    {event.my_team.members.map((m) => (
                      <div
                        key={m.user_id}
                        className="flex items-center justify-between gap-2 px-4 py-2.5 text-sm"
                      >
                        <div className="min-w-0">
                          <p className="flex items-center gap-1.5 font-semibold text-slate-900">
                            {m.name}
                            {m.is_leader && (
                              <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800">
                                <Crown className="h-2.5 w-2.5" /> Leader
                              </span>
                            )}
                          </p>
                          <p className="text-xs text-slate-500">{m.roll_no}</p>
                        </div>
                        <StatusBadge status={m.status} />
                      </div>
                    ))}
                  </div>

                  <div className="mt-4 flex justify-end">
                    <button
                      type="button"
                      disabled={teamBusy}
                      onClick={handleLeaveTeam}
                      className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-rose-200 bg-white px-3.5 text-xs font-semibold text-rose-600 hover:bg-rose-50 disabled:opacity-50"
                    >
                      <LogOut className="h-3.5 w-3.5" />
                      Leave Team
                    </button>
                  </div>
                </div>
              ) : (
                <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <form
                    onSubmit={handleCreateTeam}
                    className="space-y-3 rounded-2xl border border-slate-200 bg-slate-50 p-4"
                  >
                    <h3 className="text-sm font-bold text-slate-900">Create a New Team</h3>
                    <input
                      type="text"
                      value={teamName}
                      onChange={(e) => setTeamName(e.target.value)}
                      placeholder="e.g. StackOverflowed"
                      maxLength={40}
                      className="min-h-[42px] w-full rounded-xl border border-slate-200 bg-white px-3 text-sm"
                    />
                    <button
                      type="submit"
                      disabled={teamBusy || !teamName.trim()}
                      className="inline-flex min-h-[42px] w-full items-center justify-center gap-1.5 rounded-xl bg-indigo-600 text-xs font-bold text-white hover:bg-indigo-700 disabled:opacity-50"
                    >
                      <Users className="h-3.5 w-3.5" />
                      Create & Get Invite Code
                    </button>
                  </form>

                  <form
                    onSubmit={handleJoinTeam}
                    className="space-y-3 rounded-2xl border border-slate-200 bg-slate-50 p-4"
                  >
                    <h3 className="text-sm font-bold text-slate-900">Join via Invite Code</h3>
                    <input
                      type="text"
                      value={inviteInput}
                      onChange={(e) => setInviteInput(e.target.value.toUpperCase())}
                      placeholder="e.g. PIX88K"
                      maxLength={8}
                      className="min-h-[42px] w-full rounded-xl border border-slate-200 bg-white px-3 font-mono text-sm uppercase tracking-widest"
                    />
                    <button
                      type="submit"
                      disabled={teamBusy || !inviteInput.trim()}
                      className="inline-flex min-h-[42px] w-full items-center justify-center gap-1.5 rounded-xl bg-slate-900 text-xs font-bold text-white hover:bg-slate-800 disabled:opacity-50"
                    >
                      <UserPlus className="h-3.5 w-3.5" />
                      Join Team
                    </button>
                  </form>
                </div>
              )}

              {/* Active Teams Directory */}
              {teams.length > 0 && (
                <div className="mt-6 border-t border-slate-100 pt-5">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400">
                    Open & Active Teams
                  </h3>
                  <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
                    {teams.map((t) => {
                      const full = t.member_count >= event.team_size_max;
                      return (
                        <div
                          key={t.id}
                          className="rounded-xl border border-slate-200 bg-white p-3.5"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <p className="font-bold text-slate-900">{t.name}</p>
                            <span
                              className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                                full
                                  ? "bg-rose-50 text-rose-700"
                                  : "bg-emerald-50 text-emerald-700"
                              }`}
                            >
                              {t.member_count}/{event.team_size_max}
                            </span>
                          </div>
                          <p className="mt-0.5 text-xs text-slate-500">
                            Leader: {t.leader_name} · Code:{" "}
                            <span className="font-mono font-bold text-slate-700">
                              {t.invite_code}
                            </span>
                          </p>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </section>
          ) : (
            <section className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
              <h2 className="text-lg font-bold text-slate-900">Solo Entry Event</h2>
              <p className="mt-1 text-sm text-slate-600">
                Each student registers individually with one guaranteed seat locked by PostgreSQL row-level locking (<code className="font-mono text-xs">SELECT ... FOR UPDATE</code>).
                Team formation is disabled for this event.
              </p>
            </section>
          )}
        </div>

        {/* Right col: Pinned Event Announcements */}
        <aside className="space-y-4">
          <section className="rounded-3xl border border-stone-200 bg-white p-5 shadow-sm dark:border-stone-800 dark:bg-stone-900">
            <h2 className="flex items-center gap-2 text-base font-bold text-stone-900 dark:text-stone-100">
              <Megaphone className="h-4 w-4 text-teal-600 dark:text-teal-400" />
              Announcements Feed
            </h2>
            <p className="mt-0.5 text-xs text-stone-500 dark:text-stone-400">
              No buried WhatsApp messages — every update hits all registered attendees.
            </p>

            {announcements.length === 0 ? (
              <div className="mt-4 rounded-xl bg-[#FAF8F5] p-5 text-center text-xs text-stone-500 dark:bg-stone-800/70 dark:text-stone-400">
                No announcements posted yet.
              </div>
            ) : (
              <div className="mt-4 space-y-3">
                {announcements.map((a) => (
                  <article
                    key={a.id}
                    className="rounded-2xl border border-stone-200/80 bg-[#FAF8F5] p-3.5 dark:border-stone-700 dark:bg-stone-800/70"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="text-sm font-bold text-stone-900 dark:text-stone-100">
                        {a.title}
                      </h3>
                    </div>
                    <p className="mt-1 text-xs leading-relaxed text-stone-600 dark:text-stone-300">
                      {a.message}
                    </p>
                    <p className="mt-2 text-[11px] font-medium text-stone-400 dark:text-stone-400">
                      {a.author_name} · {formatRelativeTime(a.created_at)}
                    </p>
                  </article>
                ))}
              </div>
            )}
          </section>
        </aside>
      </div>

      {user && myReg && (
        <TicketModal
          open={ticketOpen}
          onClose={() => setTicketOpen(false)}
          eventId={event.id}
          eventTitle={event.title}
          clubName={event.club_name}
          venue={event.venue}
          eventTime={event.event_time}
          studentName={user.name}
          rollNo={user.roll_no}
          checkInCode={myReg.check_in_code}
          status={myReg.status}
        />
      )}
    </div>
  );
}
