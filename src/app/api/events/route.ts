import { NextRequest, NextResponse } from "next/server";
import { getSessionUser, requireAdmin } from "@/lib/auth";
import { dataService } from "@/lib/data-service";
import { AppError, errorResponse } from "@/lib/errors";

export async function GET() {
  try {
    const user = await getSessionUser();
    const events = await dataService.listEvents(user?.id ?? null);
    return NextResponse.json({ events });
  } catch (err) {
    return errorResponse(err);
  }
}

export async function POST(request: NextRequest) {
  try {
    const admin = await requireAdmin();
    const body = await request.json().catch(() => ({}));

    const title = String(body.title ?? "").trim();
    const clubName = String(body.club_name ?? "").trim();
    const description = String(body.description ?? "").trim();
    const venue = String(body.venue ?? "").trim();
    const eventTime = String(body.event_time ?? "");
    const registrationDeadline = String(body.registration_deadline ?? "");
    const maxCapacity = Number(body.max_capacity);
    const teamSizeMin = Number(body.team_size_min ?? 1);
    const teamSizeMax = Number(body.team_size_max ?? 1);
    const status = body.status === "closed" ? "closed" : "open";

    if (!title || !clubName || !description || !venue || !eventTime || !registrationDeadline) {
      throw new AppError("INVALID_INPUT", "All event fields are required.", 400);
    }
    if (!Number.isInteger(maxCapacity) || maxCapacity <= 0) {
      throw new AppError("INVALID_CAPACITY", "Max capacity must be a positive whole number.", 400);
    }
    if (
      !Number.isInteger(teamSizeMin) ||
      !Number.isInteger(teamSizeMax) ||
      teamSizeMin < 1 ||
      teamSizeMax < teamSizeMin
    ) {
      throw new AppError(
        "INVALID_INPUT",
        "Team size rules must satisfy 1 <= min <= max.",
        400
      );
    }
    if (Number.isNaN(Date.parse(eventTime)) || Number.isNaN(Date.parse(registrationDeadline))) {
      throw new AppError("INVALID_INPUT", "Event time and deadline must be valid dates.", 400);
    }

    const event = await dataService.createEvent(
      {
        title,
        club_name: clubName,
        description,
        venue,
        event_time: new Date(eventTime).toISOString(),
        registration_deadline: new Date(registrationDeadline).toISOString(),
        max_capacity: maxCapacity,
        team_size_min: teamSizeMin,
        team_size_max: teamSizeMax,
        status,
      },
      admin.id
    );

    return NextResponse.json({ event }, { status: 201 });
  } catch (err) {
    return errorResponse(err);
  }
}
