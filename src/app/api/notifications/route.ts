import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth";
import { dataService } from "@/lib/data-service";
import { AppError, errorResponse } from "@/lib/errors";

export async function GET(request: NextRequest) {
  try {
    const user = await requireAuth();
    const scope = request.nextUrl.searchParams.get("scope");

    if (scope === "outbox") {
      if (user.role !== "club_admin") {
        throw new AppError("FORBIDDEN", "Club Admin role is required to view the dispatch outbox.", 403);
      }
      const logs = await dataService.listOutboxLogs();
      return NextResponse.json({ notifications: logs });
    }

    const notifications = await dataService.listNotificationsForUser(user.id);
    const unreadCount = notifications.filter((n) => !n.is_read && n.channel === "in_app").length;
    return NextResponse.json({ notifications, unreadCount });
  } catch (err) {
    return errorResponse(err);
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const user = await requireAuth();
    const body = await request.json().catch(() => ({}));
    const notificationId = body?.notificationId ? String(body.notificationId) : undefined;
    const updated = await dataService.markNotificationsRead(user.id, notificationId);
    const unreadCount = await dataService.countUnreadNotifications(user.id);
    return NextResponse.json({ updated, unreadCount });
  } catch (err) {
    return errorResponse(err);
  }
}
