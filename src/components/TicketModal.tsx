"use client";

import React, { useEffect, useState } from "react";
import QRCode from "qrcode";
import {
  CalendarDays,
  CalendarPlus,
  Check,
  Copy,
  ExternalLink,
  MapPin,
  ShieldCheck,
  X,
} from "lucide-react";
import { formatDateTime } from "@/lib/format";
import { buildGoogleCalendarUrl, downloadEventIcs } from "@/lib/calendar-export";
import { StatusBadge } from "@/components/StatusBadge";
import type { RegistrationStatus } from "@/types/database";

interface TicketModalProps {
  open: boolean;
  onClose: () => void;
  eventId: string;
  eventTitle: string;
  clubName: string;
  venue: string;
  eventTime: string;
  studentName: string;
  rollNo: string;
  checkInCode: string;
  status: RegistrationStatus;
}

export function TicketModal({
  open,
  onClose,
  eventId,
  eventTitle,
  clubName,
  venue,
  eventTime,
  studentName,
  rollNo,
  checkInCode,
  status,
}: TicketModalProps) {
  const [qrUrl, setQrUrl] = useState<string>("");
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!open) return;
    const payload = `CLUBSYNC:${eventId}:${checkInCode}`;
    QRCode.toDataURL(payload, {
      width: 240,
      margin: 2,
      color: { dark: "#134e4a", light: "#ffffff" },
    })
      .then((url) => setQrUrl(url))
      .catch(() => setQrUrl(""));
  }, [open, eventId, checkInCode]);

  if (!open) return null;

  const copyCode = async () => {
    await navigator.clipboard.writeText(checkInCode).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const calInput = {
    id: eventId,
    title: eventTitle,
    clubName,
    venue,
    eventTime,
    checkInCode,
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-stone-900/50 p-0 backdrop-blur-sm sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Digital Event Ticket"
    >
      <div className="w-full max-w-sm overflow-hidden rounded-t-3xl bg-white shadow-2xl sm:rounded-3xl dark:bg-stone-900">
        <div className="flex items-start justify-between bg-teal-600 px-5 pb-5 pt-4 text-white">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-teal-100">
              {clubName}
            </p>
            <h3 className="mt-1 text-lg font-bold leading-snug">{eventTitle}</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full bg-white/15 p-1.5 text-white hover:bg-white/25"
            aria-label="Close ticket"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-4 p-5">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs font-medium text-stone-500 dark:text-stone-400">Attendee</p>
              <p className="text-sm font-bold text-stone-900 dark:text-stone-100">{studentName}</p>
              <p className="text-xs text-stone-500 dark:text-stone-400">{rollNo}</p>
            </div>
            <StatusBadge status={status} />
          </div>

          <div className="grid grid-cols-1 gap-2 rounded-xl bg-[#FAF8F5] p-3 text-xs text-stone-600 dark:bg-stone-800/70 dark:text-stone-300">
            <div className="flex items-center gap-2">
              <CalendarDays className="h-3.5 w-3.5 text-teal-600" />
              <span>{formatDateTime(eventTime)}</span>
            </div>
            <div className="flex items-center gap-2">
              <MapPin className="h-3.5 w-3.5 text-teal-600" />
              <span>{venue}</span>
            </div>
          </div>

          <div className="flex flex-col items-center rounded-2xl border-2 border-dashed border-stone-200 bg-white p-4 dark:border-stone-700 dark:bg-stone-950">
            {qrUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={qrUrl} alt={`QR code for ${checkInCode}`} className="h-40 w-40" />
            ) : (
              <div className="flex h-40 w-40 items-center justify-center rounded-xl bg-stone-100 text-xs text-stone-400">
                Generating QR...
              </div>
            )}

            <p className="mt-2 text-[11px] font-semibold uppercase tracking-wider text-stone-400">
              6-Digit Check-In Code
            </p>
            <div className="mt-1 flex items-center gap-2">
              <span className="font-mono text-3xl font-extrabold tracking-[0.2em] text-stone-900 dark:text-stone-100">
                {checkInCode}
              </span>
              <button
                type="button"
                onClick={copyCode}
                className="rounded-lg border border-stone-200 p-2 text-stone-600 hover:bg-stone-50"
                title="Copy check-in code"
              >
                {copied ? (
                  <Check className="h-4 w-4 text-emerald-600" />
                ) : (
                  <Copy className="h-4 w-4" />
                )}
              </button>
            </div>
          </div>

          {/* Add to Calendar Actions */}
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => downloadEventIcs(calInput)}
              className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl border border-stone-200 bg-[#FAF8F5] px-3 text-xs font-semibold text-stone-700 hover:border-teal-300 hover:bg-teal-50/50"
            >
              <CalendarPlus className="h-3.5 w-3.5 text-teal-600" />
              Save .ics
            </button>
            <a
              href={buildGoogleCalendarUrl(calInput)}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl border border-stone-200 bg-[#FAF8F5] px-3 text-xs font-semibold text-stone-700 hover:border-teal-300 hover:bg-teal-50/50"
            >
              <ExternalLink className="h-3.5 w-3.5 text-teal-600" />
              Google Cal
            </a>
          </div>

          <p className="flex items-center justify-center gap-1.5 text-[11px] text-stone-500">
            <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
            One-time check-in enforced by backend transaction lock
          </p>
        </div>
      </div>
    </div>
  );
}
