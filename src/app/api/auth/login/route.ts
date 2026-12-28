import { NextRequest, NextResponse } from "next/server";
import { setSessionCookie } from "@/lib/auth";
import { dataService } from "@/lib/data-service";
import { AppError, errorResponse } from "@/lib/errors";

export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => ({}));
    const { userId, identifier } = body as { userId?: string; identifier?: string };

    let user = null;
    if (userId && typeof userId === "string") {
      user = await dataService.getUserById(userId);
    } else if (identifier && typeof identifier === "string" && identifier.trim()) {
      user = await dataService.findUserByIdentifier(identifier);
    } else {
      throw new AppError("INVALID_INPUT", "Provide a demo user or campus email/roll number.", 400);
    }

    if (!user) {
      throw new AppError(
        "USER_NOT_FOUND",
        "No matching sample account found. Use Demo Login or try aarav.sharma@campus.edu / CS24B104.",
        404
      );
    }

    await setSessionCookie(user.id);
    const unreadCount = await dataService.countUnreadNotifications(user.id);

    return NextResponse.json({ user, unreadCount });
  } catch (err) {
    return errorResponse(err);
  }
}
