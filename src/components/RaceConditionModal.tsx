"use client";

import React, { useState } from "react";
import { AlertTriangle, CheckCircle2, Clock, Loader2, ShieldAlert, X, Zap } from "lucide-react";
import type { EventWithMeta, RaceSimulationResult } from "@/types/database";

interface RaceConditionModalProps {
  open: boolean;
  onClose: () => void;
  events: EventWithMeta[];
  defaultEventId?: string;
  onCompleted?: () => void;
}

export function RaceConditionModal({
  open,
  onClose,
  events,
  defaultEventId,
  onCompleted,
}: RaceConditionModalProps) {
  const [selectedEventId, setSelectedEventId] = useState(
    defaultEventId ||
      events.find((e) => e.max_capacity - e.registered_count === 1)?.id ||
      events[0]?.id ||
      ""
  );
  const [prepareLastSeat, setPrepareLastSeat] = useState(true);
  const [running, setRunning] = useState(false);
  const [result, setResult] = useState<RaceSimulationResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  const runSimulation = async () => {
    if (!selectedEventId) return;
    setRunning(true);
    setError(null);
    setResult(null);
    try {
      const res = await fetch(`/api/events/${selectedEventId}/simulate-race`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prepareLastSeat }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data?.error?.message ?? "Simulation failed.");
      } else {
        setResult(data as RaceSimulationResult);
        onCompleted?.();
      }
    } catch {
      setError("Network error while running concurrency test.");
    } finally {
      setRunning(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/60 p-0 backdrop-blur-sm sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Simulate Last-Seat Race Condition"
    >
      <div className="max-h-[92vh] w-full max-w-xl overflow-y-auto rounded-t-3xl bg-white shadow-2xl sm:rounded-3xl">
        <div className="flex items-start justify-between border-b border-slate-100 px-6 py-4">
          <div>
            <div className="inline-flex items-center gap-1.5 rounded-full bg-indigo-50 px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wide text-indigo-700">
              <Zap className="h-3 w-3" /> Concurrency Lab
            </div>
            <h3 className="mt-1.5 text-lg font-bold text-slate-900">
              Simulate Last-Seat Race Condition
            </h3>
            <p className="mt-0.5 text-xs text-slate-500">
              Fires 2 concurrent <code className="font-mono">Promise.all</code> requests for 1 final seat to verify{" "}
              <code className="font-mono">SELECT ... FOR UPDATE</code> locking.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            aria-label="Close"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-4 p-6">
          <div>
            <label className="block text-xs font-semibold text-slate-700">Target Event</label>
            <select
              value={selectedEventId}
              onChange={(e) => setSelectedEventId(e.target.value)}
              className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-900"
            >
              {events.map((ev) => (
                <option key={ev.id} value={ev.id}>
                  {ev.title} ({ev.registered_count}/{ev.max_capacity} seats, {ev.status})
                </option>
              ))}
            </select>
          </div>

          <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs text-slate-700">
            <input
              type="checkbox"
              checked={prepareLastSeat}
              onChange={(e) => setPrepareLastSeat(e.target.checked)}
              className="mt-0.5 h-4 w-4 rounded border-slate-300 text-indigo-600"
            />
            <span>
              <strong>Auto-prepare 1 remaining seat:</strong> Sets event status to{" "}
              <code className="font-mono">open</code> and{" "}
              <code className="font-mono">max_capacity = registered_count + 1</code> right before firing the two simultaneous requests.
            </span>
          </label>

          <button
            type="button"
            onClick={runSimulation}
            disabled={running || !selectedEventId}
            className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-700 disabled:opacity-60"
          >
            {running ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Firing 2 Concurrent Requests...
              </>
            ) : (
              <>
                <Zap className="h-4 w-4" />
                Fire 2 Simultaneous Registrations
              </>
            )}
          </button>

          {error && (
            <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <p>{error}</p>
            </div>
          )}

          {result && (
            <div className="space-y-3 rounded-2xl border border-slate-200 bg-slate-50 p-4">
              <div
                className={`flex items-start gap-2.5 rounded-xl p-3 text-xs font-medium ${
                  result.invariant_held
                    ? "bg-emerald-50 text-emerald-900 ring-1 ring-emerald-200"
                    : "bg-rose-50 text-rose-900 ring-1 ring-rose-200"
                }`}
              >
                {result.invariant_held ? (
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                ) : (
                  <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
                )}
                <div>
                  <p className="font-bold">
                    {result.invariant_held
                      ? "Invariant Held — Zero Overbooking!"
                      : "Invariant Violation Detected"}
                  </p>
                  <p className="mt-0.5">{result.summary}</p>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {result.attempts.map((attempt) => {
                  const confirmed = attempt.outcome === "confirmed";
                  const waitlisted = attempt.outcome === "waitlisted";
                  return (
                    <div
                      key={attempt.user_id}
                      className={`rounded-xl border bg-white p-3.5 ${
                        confirmed
                          ? "border-emerald-300"
                          : waitlisted
                          ? "border-amber-300"
                          : "border-rose-300"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-sm font-bold text-slate-900">{attempt.user_name}</p>
                        <span
                          className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                            confirmed
                              ? "bg-emerald-100 text-emerald-800"
                              : waitlisted
                              ? "bg-amber-100 text-amber-800"
                              : "bg-rose-100 text-rose-800"
                          }`}
                        >
                          {waitlisted && <Clock className="h-2.5 w-2.5" />}
                          {attempt.outcome}
                        </span>
                      </div>
                      <p className="text-xs text-slate-500">{attempt.user_roll_no}</p>
                      <div className="mt-2.5 space-y-1 border-t border-slate-100 pt-2 font-mono text-[11px] text-slate-600">
                        {attempt.check_in_code && (
                          <p>Code: {attempt.check_in_code}</p>
                        )}
                        {attempt.waitlist_position ? (
                          <p>Waitlist pos: #{attempt.waitlist_position}</p>
                        ) : null}
                        {attempt.error_message && (
                          <p className="text-rose-700">{attempt.error_message}</p>
                        )}
                        <p className="text-slate-400">Latency: {attempt.latency_ms}ms</p>
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="flex items-center justify-between rounded-xl bg-white px-3.5 py-2.5 text-xs font-mono text-slate-600">
                <span>
                  Before: {result.before.registered_count}/{result.before.max_capacity}
                </span>
                <span className="font-bold text-slate-900">
                  After: {result.after.registered_count}/{result.after.max_capacity} (Waitlist:{" "}
                  {result.after.waitlist_count})
                </span>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
