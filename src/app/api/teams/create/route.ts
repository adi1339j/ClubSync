import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth";
import { dataService } from "@/lib/data-service";
import { AppError, errorResponse } from "@/lib/errors";

export async function POST(request: NextRequest) {
  try {
    const user = await requireAuth();
    const body = await request.json().catch(() => ({}));
    const eventId = String(body?.eventId ?? "").trim();
    const name = String(body?.name ?? "").trim();

    if (!eventId || !name) {
      throw new AppError("INVALID_INPUT", "eventId and team name are required.", 400);
    }

    const result = await dataService.createTeam(eventId, user.id, name);
    return NextResponse.json(result, { status: 201 });
  } catch (err) {
    return errorResponse(err);
  }
}
