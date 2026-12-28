"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Bell, CheckCheck, Mail, Smartphone } from "lucide-react";
import type { NotificationWithMeta } from "@/types/database";
import { useAuth } from "@/components/AuthProvider";
import { useToast } from "@/components/ToastProvider";
import { formatRelativeTime } from "@/lib/format";

type TabFilter = "all" | "unread" | "in_app" | "email_simulated";

export default function NotificationsPage() {
  const { user, loading: authLoading, setUnreadCount } = useAuth();
  const { showToast } = useToast();
  const [items, setItems] = useState<NotificationWithMeta[]>([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<TabFilter>("all");

  const loadNotifications = useCallback(async () => {
    if (!user) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const res = await fetch("/api/notifications", { cache: "no-store" });
      if (!res.ok) return;
      const data = await res.json();
      setItems(data.notifications ?? []);
      setUnreadCount(data.unreadCount ?? 0);
    } finally {
      setLoading(false);
    }
  }, [user, setUnreadCount]);

  useEffect(() => {
    if (!authLoading) loadNotifications();
  }, [authLoading, loadNotifications]);

  const markRead = async (notificationId?: string) => {
    try {
      const res = await fetch("/api/notifications", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ notificationId }),
      });
      if (!res.ok) return;
      const data = await res.json();
      setItems((prev) =>
        prev.map((n) =>
          !notificationId || n.id === notificationId ? { ...n, is_read: true } : n
        )
      );
      setUnreadCount(data.unreadCount ?? 0);
      if (!notificationId) showToast("All notifications marked as read.", "success");
    } catch {
      showToast("Failed to update notifications.", "error");
    }
  };

  if (!authLoading && !user) {
    return (
      <div className="mx-auto max-w-md rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm">
        <Bell className="mx-auto h-10 w-10 text-indigo-500" />
        <h1 className="mt-3 text-xl font-bold text-slate-900">Alerts & Announcements</h1>
        <p className="mt-1.5 text-sm text-slate-600">
          Sign in with Demo Login to view waitlist promotions, team updates, and simulated email alerts.
        </p>
        <Link
          href="/login"
          className="mt-5 inline-flex min-h-[44px] items-center rounded-xl bg-indigo-600 px-5 text-sm font-semibold text-white hover:bg-indigo-700"
        >
          Go to Demo Login
        </Link>
      </div>
    );
  }

  const filtered = items.filter((n) => {
    if (tab === "unread") return !n.is_read;
    if (tab === "in_app") return n.channel === "in_app";
    if (tab === "email_simulated") return n.channel === "email_simulated";
    return true;
  });

  const tabs: Array<{ key: TabFilter; label: string }> = [
    { key: "all", label: `All (${items.length})` },
    { key: "unread", label: `Unread (${items.filter((i) => !i.is_read).length})` },
    { key: "in_app", label: "In-App" },
    { key: "email_simulated", label: "Email Alerts" },
  ];

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">
            Alerts & Notifications
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Critical waitlist promotions and announcements are sent both in-app and via simulated email so nobody misses updates.
          </p>
        </div>
        <button
          type="button"
          onClick={() => markRead()}
          disabled={items.every((i) => i.is_read)}
          className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
        >
          <CheckCheck className="h-4 w-4 text-indigo-600" />
          Mark all read
        </button>
      </div>

      <div className="flex gap-2 overflow-x-auto pb-1">
        {tabs.map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => setTab(t.key)}
            className={`min-h-[38px] shrink-0 rounded-full px-3.5 text-xs font-semibold transition ${
              tab === t.key
                ? "bg-indigo-600 text-white shadow-sm"
                : "border border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-20 animate-pulse rounded-2xl bg-white" />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-500">
          No notifications in this view.
        </div>
      ) : (
        <div className="space-y-2.5">
          {filtered.map((n) => {
            const isEmail = n.channel === "email_simulated";
            return (
              <div
                key={n.id}
                onClick={() => !n.is_read && markRead(n.id)}
                className={`cursor-pointer rounded-2xl border p-4 transition ${
                  n.is_read
                    ? "border-slate-200 bg-white"
                    : "border-indigo-200 bg-indigo-50/40 shadow-sm"
                }`}
              >
                <div className="flex items-start gap-3">
                  <div
                    className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
                      isEmail
                        ? "bg-emerald-50 text-emerald-700"
                        : "bg-indigo-100 text-indigo-700"
                    }`}
                  >
                    {isEmail ? (
                      <Mail className="h-4 w-4" />
                    ) : (
                      <Smartphone className="h-4 w-4" />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide ${
                          isEmail
                            ? "bg-emerald-100 text-emerald-800"
                            : "bg-indigo-100 text-indigo-700"
                        }`}
                      >
                        {isEmail ? "Simulated Email" : "In-App Alert"}
                      </span>
                      <span className="text-[11px] text-slate-400">
                        {formatRelativeTime(n.created_at)}
                      </span>
                    </div>
                    <p className="mt-1.5 text-sm leading-snug text-slate-800">{n.message}</p>
                    {n.event_id && n.event_title && (
                      <Link
                        href={`/events/${n.event_id}`}
                        onClick={(e) => e.stopPropagation()}
                        className="mt-2 inline-block text-xs font-semibold text-indigo-600 hover:underline"
                      >
                        Open {n.event_title} →
                      </Link>
                    )}
                  </div>
                  {!n.is_read && (
                    <span className="mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full bg-indigo-600" />
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
