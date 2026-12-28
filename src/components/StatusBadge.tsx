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
      cls: "bg-indigo-50 text-indigo-700 ring-indigo-200",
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
      cls: "bg-slate-100 text-slate-600 ring-slate-200",
    },
  };

  const info = map[status] ?? {
    label: status,
    cls: "bg-slate-100 text-slate-700 ring-slate-200",
  };

  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ring-inset ${info.cls}`}
    >
      {info.label}
    </span>
  );
}
