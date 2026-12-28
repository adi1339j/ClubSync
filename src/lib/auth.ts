import crypto from "crypto";
import { cookies } from "next/headers";
import type { User } from "@/types/database";
import { AppError } from "@/lib/errors";
import { dataService } from "@/lib/data-service";

const COOKIE_NAME = "clubsync_session";
const DEFAULT_SECRET = "clubsync-demo-secret-change-in-production";

function getSecret(): string {
  return process.env.SESSION_SECRET || DEFAULT_SECRET;
}

export function signUserId(userId: string): string {
  const signature = crypto
    .createHmac("sha256", getSecret())
    .update(userId)
    .digest("hex");
  return `${userId}.${signature}`;
}

export function verifySessionToken(token: string | undefined): string | null {
  if (!token) return null;
  const dotIdx = token.lastIndexOf(".");
  if (dotIdx <= 0) return null;

  const userId = token.slice(0, dotIdx);
  const sig = token.slice(dotIdx + 1);
  if (!userId || !sig) return null;

  const expected = crypto
    .createHmac("sha256", getSecret())
    .update(userId)
    .digest("hex");

  const sigBuf = Buffer.from(sig, "utf8");
  const expectedBuf = Buffer.from(expected, "utf8");
  if (sigBuf.length !== expectedBuf.length) return null;
  if (!crypto.timingSafeEqual(sigBuf, expectedBuf)) return null;

  return userId;
}

export async function getSessionUser(): Promise<User | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(COOKIE_NAME)?.value;
  const userId = verifySessionToken(token);
  if (!userId) return null;
  try {
    return await dataService.getUserById(userId);
  } catch {
    return null;
  }
}

export async function setSessionCookie(userId: string): Promise<void> {
  const cookieStore = await cookies();
  const signed = signUserId(userId);
  cookieStore.set(COOKIE_NAME, signed, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    secure: process.env.NODE_ENV === "production",
    maxAge: 60 * 60 * 24 * 7, // 7 days
  });
}

export async function clearSessionCookie(): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.set(COOKIE_NAME, "", {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 0,
  });
}

export async function requireAuth(): Promise<User> {
  const user = await getSessionUser();
  if (!user) {
    throw new AppError("UNAUTHORIZED", "Please sign in with Demo Login to continue.", 401);
  }
  return user;
}

export async function requireAdmin(): Promise<User> {
  const user = await requireAuth();
  if (user.role !== "club_admin") {
    throw new AppError("FORBIDDEN", "Club Admin role is required for this action.", 403);
  }
  return user;
}
