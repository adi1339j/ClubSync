import crypto from "crypto";
import { AppError } from "@/lib/errors";

export function getAllowedEmailDomains(): string[] {
  const raw = process.env.ALLOWED_EMAIL_DOMAIN || "iith.ac.in";
  const domains = raw
    .split(",")
    .map((d) => d.trim().toLowerCase().replace(/^@/, ""))
    .filter(Boolean);
  return domains.length > 0 ? domains : ["iith.ac.in"];
}

export function validateCollegeEmail(rawEmail: string): string {
  const email = rawEmail.trim().toLowerCase();
  const basicRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  if (!basicRegex.test(email)) {
    throw new AppError("INVALID_INPUT", "Please enter a valid college email address.", 400);
  }

  const domain = email.split("@")[1];
  const allowed = getAllowedEmailDomains();
  if (!allowed.includes(domain)) {
    const expected = allowed.map((d) => `@${d}`).join(" or ");
    throw new AppError(
      "INVALID_EMAIL_DOMAIN",
      `Only college email addresses (${expected}) are allowed to sign in.`,
      400
    );
  }
  return email;
}

export function hashOtp(email: string, otp: string): string {
  const secret = process.env.SESSION_SECRET || "clubsync-demo-secret-change-in-production";
  return crypto
    .createHmac("sha256", secret)
    .update(`${email.toLowerCase()}:${otp}`)
    .digest("hex");
}

export function verifyOtpHash(email: string, otp: string, expectedHash: string): boolean {
  const actual = hashOtp(email, otp);
  const a = Buffer.from(actual, "utf8");
  const b = Buffer.from(expectedHash, "utf8");
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export function deriveStudentProfileFromEmail(email: string): {
  name: string;
  roll_no: string;
} {
  const localPart = email.split("@")[0] || "student";
  const name = localPart
    .split(/[._-]+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ")
    .slice(0, 48);

  const cleanRoll = localPart.replace(/[^a-zA-Z0-9]/g, "").toUpperCase();
  const roll_no =
    cleanRoll.length >= 4
      ? cleanRoll.slice(0, 14)
      : `IITH-${Math.floor(1000 + Math.random() * 9000)}`;

  return {
    name: name || "Campus Student",
    roll_no,
  };
}
