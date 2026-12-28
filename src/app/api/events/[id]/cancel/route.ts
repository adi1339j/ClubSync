import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth";
import { dataService } from "@/lib/data-service";
import { AppError, errorResponse } from "@/lib/errors";

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireAuth();
    const { id } = await context.params;
    const body = await request.json().catch(() => ({}));
    const requestedUserId = body?.userId as string | undefined;

    let targetUserId = user.id;
    let isAdminOverride = false;

    if (requestedUserId && requestedUserId !== user.id) {
      if (user.role !== "club_admin") {
        throw new AppError(
          "FORBIDDEN",
          "Only club admins can remove another student's registration.",
          403
        );
      }
      targetUserId = requestedUserId;
      isAdminOverride = true;
    }

    const result = await dataService.cancelRegistration(id, targetUserId, isAdminOverride);
    return NextResponse.json(result);
  } catch (err) {
    return errorResponse(err);
  }
}
