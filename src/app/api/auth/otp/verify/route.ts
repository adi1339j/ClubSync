import { NextRequest, NextResponse } from "next/server";
import { setSessionCookie } from "@/lib/auth";
import { dataService } from "@/lib/data-service";
import { AppError, errorResponse } from "@/lib/errors";

export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => ({}));
    const email = String(body?.email ?? "").trim();
    const otp = String(body?.otp ?? "").trim();

    if (!email || !otp) {
      throw new AppError("INVALID_INPUT", "College email and 6-digit OTP are required.", 400);
    }

    const user = await dataService.verifyLoginOtp(email, otp);
    await setSessionCookie(user.id);
    const unreadCount = await dataService.countUnreadNotifications(user.id);

    return NextResponse.json({
      user,
      unreadCount,
      needsOnboarding: !user.gender,
    });
  } catch (err) {
    return errorResponse(err);
  }
}
