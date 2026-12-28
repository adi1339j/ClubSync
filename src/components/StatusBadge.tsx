import type { EventStatus, RegistrationStatus } from "@/types/database";

export function StatusBadge({
  status,
  waitlistPosition,
}: {
  status: RegistrationStatus | EventStatus;
  waitlistPosition?: number | null;
}) {
  const map: Record<string, { label: string; cls: string }> = {
    confirmed: {
      label: "Confirmed",
      cls: "bg-emerald-50 text-emerald-700 ring-emerald-200",
    },
    checked_in: {
      label: "Checked In",
      cls: "bg-teal-50 text-teal-700 ring-teal-200",
    },
    waitlisted: {
      label: waitlistPosition ? `Waitlisted #${waitlistPosition}` : "Waitlisted",
      cls: "bg-amber-50 text-amber-800 ring-amber-200",
    },
    cancelled: {
      label: "Cancelled",
      cls: "bg-rose-50 text-rose-700 ring-rose-200",
    },
    open: {
      label: "Open",
      cls: "bg-emerald-50 text-emerald-700 ring-emerald-200",
    },
    closed: {
      label: "Closed",
      cls: "bg-stone-100 text-stone-600 ring-stone-200",
    },
  };

  const info = map[status] ?? {
    label: status,
    cls: "bg-stone-100 text-stone-700 ring-stone-200",
  };

  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ring-inset ${info.cls}`}
    >
      {info.label}
    </span>
  );
}
