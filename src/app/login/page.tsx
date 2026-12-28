"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  ChevronDown,
  ChevronUp,
  Loader2,
  ShieldCheck,
  Sparkles,
  User as UserIcon,
  Users,
} from "lucide-react";
import { useAuth } from "@/components/AuthProvider";
import { useToast } from "@/components/ToastProvider";
import { DEMO_ADMIN_ID, DEMO_STUDENT_ID } from "@/lib/seed-data";

export default function LoginPage() {
  const router = useRouter();
  const { demoUsers, storageMode, loginWithUserId, loginWithIdentifier } = useAuth();
  const { showToast } = useToast();

  const [identifier, setIdentifier] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [loadingId, setLoadingId] = useState<string | null>(null);
  const [showAllAccounts, setShowAllAccounts] = useState(false);

  const handleDemoLogin = async (userId: string, destination: string, label: string) => {
    setLoadingId(userId);
    try {
      await loginWithUserId(userId);
      showToast(`Welcome, ${label}!`, "success");
      router.push(destination);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Could not sign in.", "error");
    } finally {
      setLoadingId(null);
    }
  };

  const handleIdentifierLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!identifier.trim()) return;
    setSubmitting(true);
    try {
      const signedIn = await loginWithIdentifier(identifier);
      showToast(`Signed in as ${signedIn.name}`, "success");
      router.push(signedIn.role === "club_admin" ? "/admin" : "/");
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Sign in failed.", "error");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-3xl space-y-6 py-4">
      <div className="text-center">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-indigo-50 px-3 py-1 text-xs font-semibold text-indigo-700 ring-1 ring-inset ring-indigo-200">
          <Sparkles className="h-3.5 w-3.5" />
          One-Click Demo Access ({storageMode === "supabase" ? "Supabase Live" : "Local Demo Fallback"})
        </span>
        <h1 className="mt-3 text-3xl font-extrabold tracking-tight text-slate-900">
          Sign in to ClubSync
        </h1>
        <p className="mt-1.5 text-sm text-slate-600">
          Test both Student and Club Admin workflows immediately using fictional sample accounts.
          No real personal data or signup required.
        </p>
      </div>

      {/* Primary Two Demo Login Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <button
          type="button"
          disabled={!!loadingId}
          onClick={() => handleDemoLogin(DEMO_STUDENT_ID, "/", "Aarav Sharma (Student)")}
          className="group flex flex-col justify-between rounded-2xl border-2 border-slate-200 bg-white p-6 text-left shadow-sm transition hover:border-indigo-500 hover:shadow-md disabled:opacity-60"
        >
          <div>
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-slate-900 text-white">
              <Users className="h-6 w-6" />
            </div>
            <h2 className="mt-4 text-lg font-bold text-slate-900">Student Demo</h2>
            <p className="text-xs font-semibold text-indigo-600">Aarav Sharma · CS24B104</p>
            <p className="mt-2 text-xs leading-relaxed text-slate-600">
              Browse events, register solo or join teams with invite codes, view your 6-digit QR ticket,
              check waitlist position, and read targeted announcements.
            </p>
          </div>
          <div className="mt-5 inline-flex items-center gap-1.5 text-sm font-bold text-indigo-600 group-hover:translate-x-0.5">
            {loadingId === DEMO_STUDENT_ID ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Signing in...
              </>
            ) : (
              <>
                Enter as Student
                <ArrowRight className="h-4 w-4" />
              </>
            )}
          </div>
        </button>

        <button
          type="button"
          disabled={!!loadingId}
          onClick={() => handleDemoLogin(DEMO_ADMIN_ID, "/admin", "Ananya Rao (Club Admin)")}
          className="group flex flex-col justify-between rounded-2xl border-2 border-indigo-200 bg-indigo-50/40 p-6 text-left shadow-sm transition hover:border-indigo-600 hover:bg-indigo-50/70 hover:shadow-md disabled:opacity-60"
        >
          <div>
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-indigo-600 text-white">
              <ShieldCheck className="h-6 w-6" />
            </div>
            <h2 className="mt-4 text-lg font-bold text-slate-900">Club Admin Demo</h2>
            <p className="text-xs font-semibold text-indigo-700">
              Ananya Rao · Lambda Tech Club
            </p>
            <p className="mt-2 text-xs leading-relaxed text-slate-600">
              Create & close events, check in 6-digit codes, manually promote waitlisted students,
              increase capacity, post dual-channel announcements, and run the Race Condition Simulator.
            </p>
          </div>
          <div className="mt-5 inline-flex items-center gap-1.5 text-sm font-bold text-indigo-700 group-hover:translate-x-0.5">
            {loadingId === DEMO_ADMIN_ID ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Signing in...
              </>
            ) : (
              <>
                Enter as Club Admin
                <ArrowRight className="h-4 w-4" />
              </>
            )}
          </div>
        </button>
      </div>

      {/* Expandable List of All Fictional Demo Users */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <button
          type="button"
          onClick={() => setShowAllAccounts((s) => !s)}
          className="flex w-full items-center justify-between px-5 py-3.5 text-left text-sm font-semibold text-slate-800 hover:bg-slate-50"
        >
          <span className="flex items-center gap-2">
            <UserIcon className="h-4 w-4 text-slate-500" />
            Switch to any of the {demoUsers.length} fictional sample accounts
          </span>
          {showAllAccounts ? (
            <ChevronUp className="h-4 w-4 text-slate-400" />
          ) : (
            <ChevronDown className="h-4 w-4 text-slate-400" />
          )}
        </button>

        {showAllAccounts && (
          <div className="grid grid-cols-1 gap-2 border-t border-slate-100 p-4 sm:grid-cols-2">
            {demoUsers.map((u) => (
              <button
                key={u.id}
                type="button"
                disabled={!!loadingId}
                onClick={() =>
                  handleDemoLogin(
                    u.id,
                    u.role === "club_admin" ? "/admin" : "/",
                    `${u.name} (${u.role === "club_admin" ? "Admin" : "Student"})`
                  )
                }
                className="flex items-center justify-between rounded-xl border border-slate-200 px-3.5 py-2.5 text-left transition hover:border-indigo-400 hover:bg-indigo-50/40"
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-slate-900">{u.name}</p>
                  <p className="truncate text-xs text-slate-500">
                    {u.roll_no} · {u.email}
                  </p>
                </div>
                <span
                  className={`ml-2 shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                    u.role === "club_admin"
                      ? "bg-indigo-100 text-indigo-700"
                      : "bg-slate-100 text-slate-600"
                  }`}
                >
                  {u.role === "club_admin" ? "Admin" : "Student"}
                </span>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Campus Email / Roll Number Sign-In */}
      <form
        onSubmit={handleIdentifierLogin}
        className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
      >
        <h3 className="text-sm font-bold text-slate-900">Sign in with Campus Email or Roll No</h3>
        <p className="mt-0.5 text-xs text-slate-500">
          Try <code className="font-mono">priya.nair@campus.edu</code>,{" "}
          <code className="font-mono">CS24B118</code>, or{" "}
          <code className="font-mono">ananya.rao@campus.edu</code>.
        </p>
        <div className="mt-3 flex flex-col gap-2 sm:flex-row">
          <input
            type="text"
            value={identifier}
            onChange={(e) => setIdentifier(e.target.value)}
            placeholder="e.g. aarav.sharma@campus.edu or CS24B104"
            className="min-h-[44px] flex-1 rounded-xl border border-slate-200 px-3.5 text-sm text-slate-900 placeholder:text-slate-400"
          />
          <button
            type="submit"
            disabled={submitting || !identifier.trim()}
            className="inline-flex min-h-[44px] items-center justify-center rounded-xl bg-slate-900 px-5 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
          >
            {submitting ? "Checking..." : "Sign In"}
          </button>
        </div>
      </form>
    </div>
  );
}
