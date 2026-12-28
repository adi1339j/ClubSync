"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, CalendarDays, CalendarPlus, MapPin, QrCode, Ticket, Users } from "lucide-react";
import type { EventWithMeta } from "@/types/database";
import { useAuth } from "@/components/AuthProvider";
import { StatusBadge } from "@/components/StatusBadge";
import { TicketModal } from "@/components/TicketModal";
import { formatDateTime } from "@/lib/format";
import { downloadEventIcs } from "@/lib/calendar-export";

export default function MyEventsPage() {
  const { user, loading: authLoading } = useAuth();
  const [events, setEvents] = useState<EventWithMeta[]>([]);
  const [loading, setLoading] = useState(true);
  const [ticketEvent, setTicketEvent] = useState<EventWithMeta | null>(null);

  const loadMyEvents = useCallback(async () => {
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
    if (!authLoading) loadMyEvents();
  }, [authLoading, user?.id, loadMyEvents]);

  if (!authLoading && !user) {
    return (
      <div className="mx-auto max-w-md rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm">
        <Ticket className="mx-auto h-10 w-10 text-indigo-500" />
        <h1 className="mt-3 text-xl font-bold text-slate-900">Your Event Tickets</h1>
        <p className="mt-1.5 text-sm text-slate-600">
          Sign in with one-click Demo Login to view your confirmed QR passes, waitlist positions, and teams.
        </p>
        <Link
          href="/login"
          className="mt-5 inline-flex min-h-[44px] items-center justify-center rounded-xl bg-indigo-600 px-5 text-sm font-semibold text-white hover:bg-indigo-700"
        >
          Go to Demo Login
        </Link>
      </div>
    );
  }

  const registered = events.filter((e) => e.my_registration);
  const confirmed = registered.filter(
    (e) =>
      e.my_registration?.status === "confirmed" || e.my_registration?.status === "checked_in"
  );
  const waitlisted = registered.filter((e) => e.my_registration?.status === "waitlisted");
  const cancelled = registered.filter((e) => e.my_registration?.status === "cancelled");

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">
            My Tickets & Teams
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Quick access to your 6-digit QR passes, team invite codes, and live waitlist queue.
          </p>
        </div>
        <Link
          href="/"
          className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
        >
          Browse All Events
          <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      </div>

      {loading ? (
        <div className="space-y-3">
          {[1, 2].map((i) => (
            <div key={i} className="h-32 animate-pulse rounded-2xl bg-white p-5" />
          ))}
        </div>
      ) : registered.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center">
          <Ticket className="mx-auto h-9 w-9 text-slate-400" />
          <p className="mt-3 text-sm font-semibold text-slate-800">No registrations yet</p>
          <p className="mt-1 text-xs text-slate-500">
            Pick an upcoming club event to claim a seat or join the waitlist.
          </p>
          <Link
            href="/"
            className="mt-4 inline-flex min-h-[42px] items-center rounded-xl bg-indigo-600 px-4 text-xs font-semibold text-white hover:bg-indigo-700"
          >
            Explore Campus Events
          </Link>
        </div>
      ) : (
        <div className="space-y-6">
          {confirmed.length > 0 && (
            <section className="space-y-3">
              <h2 className="text-sm font-bold uppercase tracking-wider text-slate-500">
                Confirmed & Checked-In Passes ({confirmed.length})
              </h2>
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                {confirmed.map((ev) => {
                  const reg = ev.my_registration!;
                  return (
                    <div
                      key={ev.id}
                      className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
                    >
                      <div>
                        <div className="flex items-start justify-between gap-2">
                          <span className="text-xs font-semibold text-indigo-600">
                            {ev.club_name}
                          </span>
                          <StatusBadge status={reg.status} />
                        </div>
                        <Link
                          href={`/events/${ev.id}`}
                          className="mt-1.5 block text-lg font-bold text-slate-900 hover:text-indigo-700"
                        >
                          {ev.title}
                        </Link>
                        <div className="mt-2.5 space-y-1 text-xs text-slate-500">
                          <p className="flex items-center gap-1.5">
                            <CalendarDays className="h-3.5 w-3.5" />
                            {formatDateTime(ev.event_time)}
                          </p>
                          <p className="flex items-center gap-1.5">
                            <MapPin className="h-3.5 w-3.5" />
                            {ev.venue}
                          </p>
                          {ev.my_team && (
                            <p className="flex items-center gap-1.5 font-medium text-slate-700">
                              <Users className="h-3.5 w-3.5 text-indigo-500" />
                              Team {ev.my_team.name} · Code:{" "}
                              <span className="font-mono font-bold text-indigo-700">
                                {ev.my_team.invite_code}
                              </span>
                            </p>
                          )}
                        </div>
                      </div>

                      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
                        <div>
                          <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                            Check-in Code
                          </p>
                          <p className="font-mono text-xl font-extrabold tracking-widest text-indigo-950">
                            {reg.check_in_code}
                          </p>
                        </div>
                        <div className="flex flex-wrap gap-2">
                          <button
                            type="button"
                            onClick={() => setTicketEvent(ev)}
                            className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-teal-600 px-3.5 text-xs font-semibold text-white hover:bg-teal-700"
                          >
                            <QrCode className="h-4 w-4" />
                            View Ticket
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              downloadEventIcs({
                                id: ev.id,
                                title: ev.title,
                                clubName: ev.club_name,
                                venue: ev.venue,
                                eventTime: ev.event_time,
                                checkInCode: reg.check_in_code,
                              })
                            }
                            className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-stone-200 bg-[#FAF8F5] px-3 text-xs font-semibold text-stone-700 hover:bg-stone-100"
                            title="Add to calendar (.ics)"
                          >
                            <CalendarPlus className="h-4 w-4 text-teal-600" />
                            .ics
                          </button>
                          <Link
                            href={`/events/${ev.id}`}
                            className="inline-flex min-h-[42px] items-center rounded-xl border border-stone-200 px-3 text-xs font-semibold text-stone-700 hover:bg-stone-50"
                          >
                            Manage
                          </Link>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {waitlisted.length > 0 && (
            <section className="space-y-3">
              <h2 className="text-sm font-bold uppercase tracking-wider text-amber-700">
                Waitlist Queue ({waitlisted.length})
              </h2>
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                {waitlisted.map((ev) => (
                  <Link
                    key={ev.id}
                    href={`/events/${ev.id}`}
                    className="flex items-center justify-between gap-3 rounded-2xl border border-amber-200 bg-amber-50/50 p-4 transition hover:border-amber-400"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-amber-800">{ev.club_name}</p>
                      <p className="mt-0.5 truncate text-base font-bold text-slate-900">
                        {ev.title}
                      </p>
                      <p className="mt-1 text-xs text-slate-600">
                        Auto-promotes automatically if a confirmed seat cancels.
                      </p>
                    </div>
                    <StatusBadge
                      status="waitlisted"
                      waitlistPosition={ev.my_registration?.waitlist_position}
                    />
                  </Link>
                ))}
              </div>
            </section>
          )}

          {cancelled.length > 0 && (
            <section className="space-y-2.5">
              <h2 className="text-sm font-bold uppercase tracking-wider text-slate-400">
                Cancelled ({cancelled.length})
              </h2>
              <div className="space-y-2">
                {cancelled.map((ev) => (
                  <Link
                    key={ev.id}
                    href={`/events/${ev.id}`}
                    className="flex items-center justify-between rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm hover:bg-slate-50"
                  >
                    <span className="font-medium text-slate-700">{ev.title}</span>
                    <StatusBadge status="cancelled" />
                  </Link>
                ))}
              </div>
            </section>
          )}
        </div>
      )}

      {ticketEvent && ticketEvent.my_registration && user && (
        <TicketModal
          open={true}
          onClose={() => setTicketEvent(null)}
          eventId={ticketEvent.id}
          eventTitle={ticketEvent.title}
          clubName={ticketEvent.club_name}
          venue={ticketEvent.venue}
          eventTime={ticketEvent.event_time}
          studentName={user.name}
          rollNo={user.roll_no}
          checkInCode={ticketEvent.my_registration.check_in_code}
          status={ticketEvent.my_registration.status}
        />
      )}
    </div>
  );
}
