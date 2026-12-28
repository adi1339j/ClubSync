import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { dataService } from "@/lib/data-service";
import { getStorageMode } from "@/lib/supabase";
import { getAllowedEmailDomains } from "@/lib/otp";
import { errorResponse } from "@/lib/errors";

export async function GET() {
  try {
    const [user, demoUsers] = await Promise.all([
      getSessionUser(),
      dataService.listUsers(),
    ]);
    const unreadCount = user ? await dataService.countUnreadNotifications(user.id) : 0;

    return NextResponse.json({
      user,
      demoUsers,
      storageMode: getStorageMode(),
      allowedEmailDomains: getAllowedEmailDomains(),
      unreadCount,
    });
  } catch (err) {
    return errorResponse(err);
  }
}
