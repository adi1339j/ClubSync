"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  KeyRound,
  Loader2,
  Mail,
  ShieldCheck,
  User as UserIcon,
  Users,
} from "lucide-react";
import { useAuth } from "@/components/AuthProvider";
import { useToast } from "@/components/ToastProvider";
import { DEMO_ADMIN_ID, DEMO_STUDENT_ID } from "@/lib/seed-data";
import type { UserGender } from "@/types/database";

const GENDER_OPTIONS: UserGender[] = [
  "Male",
  "Female",
  "Non-binary",
  "Prefer not to say",
];

export default function LoginPage() {
  const router = useRouter();
  const {
    demoUsers,
    storageMode,
    allowedEmailDomains,
    loginWithUserId,
    sendOtp,
    verifyOtp,
    completeProfile,
  } = useAuth();
  const { showToast } = useToast();

  // 2-step College Email OTP + First-Time Profile Step
  const [step, setStep] = useState<"email" | "otp" | "profile">("email");
  const [emailInput, setEmailInput] = useState("");
  const [otpInput, setOtpInput] = useState("");
  const [demoOtpBanner, setDemoOtpBanner] = useState<string | null>(null);
  const [otpError, setOtpError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // First-time sign-up profile state
  const [fullName, setFullName] = useState("");
  const [gender, setGender] = useState<UserGender>("Prefer not to say");
  const [rollPreview, setRollPreview] = useState("");

  // Demo account switcher state
  const [loadingId, setLoadingId] = useState<string | null>(null);
  const [showAllAccounts, setShowAllAccounts] = useState(false);

  const primaryDomain = allowedEmailDomains[0] || "iith.ac.in";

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

  const handleSendOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setOtpError(null);
    setSubmitting(true);
    try {
      const res = await sendOtp(emailInput);
      setEmailInput(res.email);
      setDemoOtpBanner(res.demoOtp);
      setStep("otp");
      showToast(`6-digit OTP sent to ${res.email}`, "success");
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Could not send OTP.";
      setOtpError(msg);
      showToast(msg, "error");
    } finally {
      setSubmitting(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setOtpError(null);
    setSubmitting(true);
    try {
      const { user: signedIn, needsOnboarding } = await verifyOtp(emailInput, otpInput);
      if (needsOnboarding) {
        setFullName(signedIn.name || "");
        setRollPreview(signedIn.roll_no);
        setStep("profile");
        showToast("Email verified! Complete your profile to finish signing up.", "info");
        return;
      }
      showToast(`Welcome back, ${signedIn.name}!`, "success");
      router.push(signedIn.role === "club_admin" ? "/admin" : "/");
    } catch (err) {
      const msg = err instanceof Error ? err.message : "OTP verification failed.";
      setOtpError(msg);
      showToast(msg, "error");
    } finally {
      setSubmitting(false);
    }
  };

  const handleCompleteProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setOtpError(null);
    setSubmitting(true);
    try {
      const updated = await completeProfile(fullName, gender);
      showToast(`Welcome to ClubSync, ${updated.name}!`, "success");
      router.push(updated.role === "club_admin" ? "/admin" : "/");
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Could not save profile.";
      setOtpError(msg);
      showToast(msg, "error");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-3xl space-y-6 py-4">
      <div className="text-center">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-teal-50 px-3 py-1 text-xs font-semibold text-teal-800 ring-1 ring-inset ring-teal-200/80 dark:bg-teal-950/60 dark:text-teal-300 dark:ring-teal-800">
          {storageMode === "supabase" ? "Supabase Live" : "Local Demo Mode"}
        </span>
        <h1 className="mt-3 text-3xl font-extrabold tracking-tight text-stone-900 dark:text-stone-100">
          Sign in to ClubSync
        </h1>
        <p className="mt-1.5 text-sm text-stone-600 dark:text-stone-400">
          Use your <span className="font-semibold text-stone-800 dark:text-stone-200">@{primaryDomain}</span> college email with a one-time code, or jump straight in with Demo Login.
        </p>
      </div>

      {/* 2-Step College Email + OTP Verification + First-Time Profile Card */}
      <section className="rounded-3xl border border-stone-200/90 bg-white p-6 shadow-sm sm:p-7 dark:border-stone-800 dark:bg-stone-900">
        <div className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-teal-50 text-teal-700 dark:bg-teal-950/70 dark:text-teal-300">
            <Mail className="h-4.5 w-4.5" />
          </span>
          <div>
            <h2 className="text-base font-bold text-stone-900 dark:text-stone-100">
              {step === "profile" ? "Complete Your Student Profile" : "College Email Sign-In (OTP)"}
            </h2>
            <p className="text-xs text-stone-500 dark:text-stone-400">
              {step === "profile" ? (
                <>
                  First-time sign-up for <strong>{emailInput}</strong> (Roll No:{" "}
                  <code className="font-mono">{rollPreview}</code>)
                </>
              ) : (
                <>
                  Restricted to verified{" "}
                  <code className="rounded bg-stone-100 px-1.5 py-0.5 font-mono text-stone-700 dark:bg-stone-800 dark:text-stone-300">
                    @{allowedEmailDomains.join(", @")}
                  </code>{" "}
                  addresses
                </>
              )}
            </p>
          </div>
        </div>

        {step === "email" && (
          <form onSubmit={handleSendOtp} className="mt-5 space-y-3">
            <div>
              <label
                htmlFor="college-email"
                className="block text-xs font-semibold text-stone-700 dark:text-stone-300"
              >
                College Email Address
              </label>
              <div className="mt-1.5 flex flex-col gap-2.5 sm:flex-row">
                <input
                  id="college-email"
                  type="email"
                  required
                  value={emailInput}
                  onChange={(e) => {
                    setEmailInput(e.target.value);
                    if (otpError) setOtpError(null);
                  }}
                  placeholder={`e.g. your.roll@${primaryDomain}`}
                  className="min-h-[46px] flex-1 rounded-xl border border-stone-200 bg-[#FAF8F5] px-3.5 text-sm text-stone-900 placeholder:text-stone-400 dark:border-stone-700 dark:bg-stone-800 dark:text-stone-100 dark:placeholder:text-stone-500"
                />
                <button
                  type="submit"
                  disabled={submitting || !emailInput.trim()}
                  className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-xl bg-teal-600 px-6 text-sm font-bold text-white shadow-sm transition hover:bg-teal-700 disabled:opacity-50"
                >
                  {submitting ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Sending...
                    </>
                  ) : (
                    <>
                      Send OTP
                      <ArrowRight className="h-4 w-4" />
                    </>
                  )}
                </button>
              </div>
            </div>

            {otpError && (
              <p className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-800 dark:border-rose-900 dark:bg-rose-950/50 dark:text-rose-300">
                {otpError}
              </p>
            )}
          </form>
        )}

        {step === "otp" && (
          <div className="mt-5 space-y-4">
            {/* Simulated Inbox / Demo OTP Banner */}
            {demoOtpBanner && (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-200 bg-amber-50/80 p-4 dark:border-amber-800/70 dark:bg-amber-950/40">
                <div className="space-y-0.5">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-amber-800 dark:text-amber-300">
                    Simulated Inbox · Demo OTP
                  </p>
                  <p className="text-xs text-amber-900 dark:text-amber-200">
                    Email to <strong>{emailInput}</strong> (valid for 10 min):
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setOtpInput(demoOtpBanner)}
                  className="inline-flex items-center gap-2 rounded-xl border border-amber-300 bg-white px-3.5 py-2 font-mono text-lg font-extrabold tracking-[0.2em] text-stone-900 shadow-sm hover:bg-amber-50 dark:border-amber-700 dark:bg-stone-900 dark:text-stone-100 dark:hover:bg-stone-800"
                  title="Click to autofill OTP"
                >
                  {demoOtpBanner}
                  <span className="font-sans text-[11px] font-semibold tracking-normal text-teal-700 dark:text-teal-400">
                    Tap to fill
                  </span>
                </button>
              </div>
            )}

            <form onSubmit={handleVerifyOtp} className="space-y-3">
              <div>
                <label
                  htmlFor="otp-code"
                  className="block text-xs font-semibold text-stone-700 dark:text-stone-300"
                >
                  Enter 6-Digit OTP sent to {emailInput}
                </label>
                <div className="mt-1.5 flex flex-col gap-2.5 sm:flex-row">
                  <div className="relative flex-1">
                    <KeyRound className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-400" />
                    <input
                      id="otp-code"
                      type="text"
                      inputMode="numeric"
                      maxLength={6}
                      required
                      value={otpInput}
                      onChange={(e) => {
                        setOtpInput(e.target.value.replace(/\D/g, ""));
                        if (otpError) setOtpError(null);
                      }}
                      placeholder="6-digit code"
                      className="min-h-[46px] w-full rounded-xl border border-stone-200 bg-[#FAF8F5] pl-10 pr-4 font-mono text-base tracking-[0.25em] text-stone-900 dark:border-stone-700 dark:bg-stone-800 dark:text-stone-100"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={submitting || otpInput.length !== 6}
                    className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-xl bg-teal-600 px-6 text-sm font-bold text-white shadow-sm transition hover:bg-teal-700 disabled:opacity-50"
                  >
                    {submitting ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        Verifying...
                      </>
                    ) : (
                      <>
                        <CheckCircle2 className="h-4 w-4" />
                        Verify & Sign In
                      </>
                    )}
                  </button>
                </div>
              </div>

              {otpError && (
                <p className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-800 dark:border-rose-900 dark:bg-rose-950/50 dark:text-rose-300">
                  {otpError}
                </p>
              )}

              <div className="flex items-center justify-between pt-1 text-xs">
                <button
                  type="button"
                  onClick={() => {
                    setStep("email");
                    setOtpInput("");
                    setOtpError(null);
                    setDemoOtpBanner(null);
                  }}
                  className="inline-flex items-center gap-1 font-medium text-stone-500 hover:text-stone-800 dark:text-stone-400 dark:hover:text-stone-200"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  Use a different email
                </button>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={handleSendOtp}
                  className="font-semibold text-teal-700 hover:underline disabled:opacity-50 dark:text-teal-400"
                >
                  Resend OTP
                </button>
              </div>
            </form>
          </div>
        )}

        {step === "profile" && (
          <form onSubmit={handleCompleteProfile} className="mt-5 space-y-4">
            <div>
              <label
                htmlFor="full-name"
                className="block text-xs font-semibold text-stone-700 dark:text-stone-300"
              >
                Full Name <span className="text-rose-500">*</span>
              </label>
              <input
                id="full-name"
                type="text"
                required
                minLength={2}
                maxLength={60}
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Enter your full name"
                className="mt-1.5 min-h-[46px] w-full rounded-xl border border-stone-200 bg-[#FAF8F5] px-3.5 text-sm text-stone-900 dark:border-stone-700 dark:bg-stone-800 dark:text-stone-100"
              />
            </div>

            <div>
              <span className="block text-xs font-semibold text-stone-700 dark:text-stone-300">
                Gender <span className="text-rose-500">*</span>
              </span>
              <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
                {GENDER_OPTIONS.map((opt) => (
                  <label
                    key={opt}
                    className={`flex min-h-[42px] cursor-pointer items-center justify-center rounded-xl border px-3 text-xs font-semibold transition ${
                      gender === opt
                        ? "border-teal-600 bg-teal-50 text-teal-800 dark:border-teal-500 dark:bg-teal-950/60 dark:text-teal-300"
                        : "border-stone-200 bg-[#FAF8F5] text-stone-700 hover:border-teal-300 dark:border-stone-700 dark:bg-stone-800 dark:text-stone-300"
                    }`}
                  >
                    <input
                      type="radio"
                      name="gender"
                      value={opt}
                      checked={gender === opt}
                      onChange={() => setGender(opt)}
                      className="sr-only"
                    />
                    {opt}
                  </label>
                ))}
              </div>
            </div>

            {otpError && (
              <p className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-800 dark:border-rose-900 dark:bg-rose-950/50 dark:text-rose-300">
                {otpError}
              </p>
            )}

            <button
              type="submit"
              disabled={submitting || fullName.trim().length < 2}
              className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-teal-600 px-6 text-sm font-bold text-white shadow-sm transition hover:bg-teal-700 disabled:opacity-50"
            >
              {submitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Saving Profile...
                </>
              ) : (
                <>
                  <CheckCircle2 className="h-4 w-4" />
                  Save & Continue to ClubSync
                </>
              )}
            </button>
          </form>
        )}
      </section>

      {/* One-Click Demo Login Cards for Judges */}
      <div className="space-y-3">
        <p className="text-center text-xs font-bold uppercase tracking-wider text-stone-400">
          Or jump right in with One-Click Demo Access
        </p>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <button
            type="button"
            disabled={!!loadingId}
            onClick={() => handleDemoLogin(DEMO_STUDENT_ID, "/", "Aarav Sharma (Student)")}
            className="group flex flex-col justify-between rounded-2xl border border-stone-200 bg-white p-5 text-left shadow-sm transition hover:border-teal-400 hover:shadow-md disabled:opacity-60 dark:border-stone-800 dark:bg-stone-900 dark:hover:border-teal-600"
          >
            <div>
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-stone-800 text-white dark:bg-stone-700">
                <Users className="h-5 w-5" />
              </div>
              <h2 className="mt-3.5 text-base font-bold text-stone-900 dark:text-stone-100">
                Demo Student
              </h2>
              <p className="text-xs font-semibold text-teal-700 dark:text-teal-400">
                Aarav Sharma · CS24B104
              </p>
              <p className="mt-1.5 text-xs leading-relaxed text-stone-600 dark:text-stone-400">
                Browse events & calendar, join teams, view QR tickets, and track waitlist position.
              </p>
            </div>
            <div className="mt-4 inline-flex items-center gap-1.5 text-xs font-bold text-teal-700 group-hover:translate-x-0.5 dark:text-teal-400">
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
            className="group flex flex-col justify-between rounded-2xl border border-teal-200 bg-teal-50/40 p-5 text-left shadow-sm transition hover:border-teal-500 hover:bg-teal-50/70 hover:shadow-md disabled:opacity-60 dark:border-teal-900 dark:bg-teal-950/30 dark:hover:border-teal-600"
          >
            <div>
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-teal-600 text-white">
                <ShieldCheck className="h-5 w-5" />
              </div>
              <h2 className="mt-3.5 text-base font-bold text-stone-900 dark:text-stone-100">
                Demo Club Admin
              </h2>
              <p className="text-xs font-semibold text-teal-700 dark:text-teal-400">
                Ananya Rao · Lambda Tech Club
              </p>
              <p className="mt-1.5 text-xs leading-relaxed text-stone-600 dark:text-stone-400">
                Create events, check in 6-digit codes, manage waitlists, and test race-condition locks.
              </p>
            </div>
            <div className="mt-4 inline-flex items-center gap-1.5 text-xs font-bold text-teal-700 group-hover:translate-x-0.5 dark:text-teal-400">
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
      </div>

      {/* Expandable List of All Fictional Demo Users */}
      <div className="overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-sm dark:border-stone-800 dark:bg-stone-900">
        <button
          type="button"
          onClick={() => setShowAllAccounts((s) => !s)}
          className="flex w-full items-center justify-between px-5 py-3.5 text-left text-sm font-semibold text-stone-800 hover:bg-stone-50 dark:text-stone-200 dark:hover:bg-stone-800"
        >
          <span className="flex items-center gap-2">
            <UserIcon className="h-4 w-4 text-stone-500 dark:text-stone-400" />
            Switch to any of the {demoUsers.length} fictional sample accounts
          </span>
          {showAllAccounts ? (
            <ChevronUp className="h-4 w-4 text-stone-400" />
          ) : (
            <ChevronDown className="h-4 w-4 text-stone-400" />
          )}
        </button>

        {showAllAccounts && (
          <div className="grid grid-cols-1 gap-2 border-t border-stone-100 p-4 sm:grid-cols-2 dark:border-stone-800">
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
                className="flex items-center justify-between rounded-xl border border-stone-200 px-3.5 py-2.5 text-left transition hover:border-teal-400 hover:bg-teal-50/40 dark:border-stone-700 dark:hover:border-teal-600 dark:hover:bg-stone-800"
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-stone-900 dark:text-stone-100">
                    {u.name}
                  </p>
                  <p className="truncate text-xs text-stone-500 dark:text-stone-400">
                    {u.roll_no} · {u.email}
                  </p>
                </div>
                <span
                  className={`ml-2 shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                    u.role === "club_admin"
                      ? "bg-teal-100 text-teal-800 dark:bg-teal-950 dark:text-teal-300"
                      : "bg-stone-100 text-stone-600 dark:bg-stone-800 dark:text-stone-400"
                  }`}
                >
                  {u.role === "club_admin" ? "Admin" : "Student"}
                </span>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
