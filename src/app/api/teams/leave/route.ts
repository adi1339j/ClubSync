import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth";
import { dataService } from "@/lib/data-service";
import { AppError, errorResponse } from "@/lib/errors";

export async function POST(request: NextRequest) {
  try {
    const user = await requireAuth();
    const body = await request.json().catch(() => ({}));
    const eventId = String(body?.eventId ?? "").trim();

    if (!eventId) {
      throw new AppError("INVALID_INPUT", "eventId is required.", 400);
    }

    const result = await dataService.leaveTeam(eventId, user.id);
    return NextResponse.json(result);
  } catch (err) {
    return errorResponse(err);
  }
}
