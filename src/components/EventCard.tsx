import Link from "next/link";
import { CalendarDays, MapPin, Users, ArrowRight, Clock } from "lucide-react";
import type { EventWithMeta } from "@/types/database";
import { formatDateTime } from "@/lib/format";
import { StatusBadge } from "@/components/StatusBadge";

export function EventCard({ event }: { event: EventWithMeta }) {
  const fillPct = Math.min(100, Math.round((event.registered_count / event.max_capacity) * 100));
  const seatsLeft = Math.max(0, event.max_capacity - event.registered_count);
  const isFull = seatsLeft === 0;
  const isLastSeat = seatsLeft === 1 && event.status === "open";
  const isTeamEvent = event.team_size_max > 1;

  return (
    <Link
      href={`/events/${event.id}`}
      className="group flex flex-col justify-between rounded-2xl border border-stone-200/90 bg-white p-5 shadow-sm transition hover:-translate-y-0.5 hover:border-teal-300 hover:shadow-md dark:border-stone-800 dark:bg-stone-900 dark:hover:border-teal-600"
    >
      <div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="inline-flex items-center rounded-full bg-stone-100 px-2.5 py-0.5 text-xs font-semibold text-stone-700 dark:bg-stone-800 dark:text-stone-300">
            {event.club_name}
          </span>
          <div className="flex items-center gap-1.5">
            {event.my_registration && event.my_registration.status !== "cancelled" ? (
              <StatusBadge
                status={event.my_registration.status}
                waitlistPosition={event.my_registration.waitlist_position}
              />
            ) : event.status === "closed" ? (
              <StatusBadge status="closed" />
            ) : isLastSeat ? (
              <span className="inline-flex items-center rounded-full bg-rose-50 px-2.5 py-0.5 text-xs font-semibold text-rose-700 ring-1 ring-inset ring-rose-200">
                1 Seat Left!
              </span>
            ) : isFull ? (
              <span className="inline-flex items-center rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-semibold text-amber-800 ring-1 ring-inset ring-amber-200">
                Waitlist Open
              </span>
            ) : (
              <StatusBadge status="open" />
            )}
          </div>
        </div>

        <h3 className="mt-3 text-lg font-bold leading-snug text-stone-900 group-hover:text-teal-700 dark:text-stone-100 dark:group-hover:text-teal-400">
          {event.title}
        </h3>
        <p className="mt-1.5 line-clamp-2 text-sm leading-relaxed text-stone-600 dark:text-stone-400">
          {event.description}
        </p>

        <div className="mt-4 space-y-1.5 text-xs text-stone-500 dark:text-stone-400">
          <div className="flex items-center gap-2">
            <CalendarDays className="h-3.5 w-3.5 text-teal-600/80" />
            <span>{formatDateTime(event.event_time)}</span>
          </div>
          <div className="flex items-center gap-2">
            <MapPin className="h-3.5 w-3.5 text-teal-600/80" />
            <span className="truncate">{event.venue}</span>
          </div>
          <div className="flex items-center gap-2">
            <Users className="h-3.5 w-3.5 text-teal-600/80" />
            <span>
              {isTeamEvent
                ? `Teams of ${event.team_size_min}–${event.team_size_max}`
                : "Solo entry (1 person)"}
            </span>
          </div>
        </div>
      </div>

      <div className="mt-5 border-t border-stone-100 pt-4 dark:border-stone-800">
        <div className="flex items-center justify-between text-xs font-semibold">
          <span className="text-stone-700 dark:text-stone-300">
            {event.registered_count} / {event.max_capacity} seats filled
          </span>
          {event.waitlist_count > 0 ? (
            <span className="inline-flex items-center gap-1 text-amber-700 dark:text-amber-400">
              <Clock className="h-3 w-3" />
              {event.waitlist_count} waitlisted
            </span>
          ) : (
            <span className="text-stone-400">
              {event.status === "closed" ? "Closed" : `${seatsLeft} left`}
            </span>
          )}
        </div>
        <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-stone-100 dark:bg-stone-800">
          <div
            className={`h-full rounded-full transition-all ${
              isFull ? "bg-amber-500" : isLastSeat ? "bg-rose-500" : "bg-teal-600"
            }`}
            style={{ width: `${fillPct}%` }}
          />
        </div>

        <div className="mt-3 flex items-center justify-between text-xs font-semibold text-teal-700">
          <span>
            {event.my_registration && event.my_registration.status !== "cancelled"
              ? "View Ticket & Details"
              : "Register Now"}
          </span>
          <ArrowRight className="h-3.5 w-3.5 transition group-hover:translate-x-0.5" />
        </div>
      </div>
    </Link>
  );
}
