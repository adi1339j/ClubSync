import { NextRequest, NextResponse } from "next/server";
import { getSessionUser, requireAdmin } from "@/lib/auth";
import { dataService } from "@/lib/data-service";
import { AppError, errorResponse } from "@/lib/errors";
import type { EventStatus } from "@/types/database";

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const user = await getSessionUser();
    const isAdmin = user?.role === "club_admin";
    const detail = await dataService.getEventDetail(id, user?.id ?? null, isAdmin);
    return NextResponse.json(detail);
  } catch (err) {
    return errorResponse(err);
  }
}

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    await requireAdmin();
    const { id } = await context.params;
    const body = await request.json().catch(() => ({}));

    const patch: {
      title?: string;
      club_name?: string;
      description?: string;
      venue?: string;
      event_time?: string;
      registration_deadline?: string;
      max_capacity?: number;
      team_size_min?: number;
      team_size_max?: number;
      status?: EventStatus;
    } = {};

    if (body.title !== undefined) patch.title = String(body.title);
    if (body.club_name !== undefined) patch.club_name = String(body.club_name);
    if (body.description !== undefined) patch.description = String(body.description);
    if (body.venue !== undefined) patch.venue = String(body.venue);
    if (body.event_time !== undefined) {
      if (Number.isNaN(Date.parse(String(body.event_time)))) {
        throw new AppError("INVALID_INPUT", "Invalid event_time date.", 400);
      }
      patch.event_time = new Date(String(body.event_time)).toISOString();
    }
    if (body.registration_deadline !== undefined) {
      if (Number.isNaN(Date.parse(String(body.registration_deadline)))) {
        throw new AppError("INVALID_INPUT", "Invalid registration_deadline date.", 400);
      }
      patch.registration_deadline = new Date(String(body.registration_deadline)).toISOString();
    }
    if (body.max_capacity !== undefined) {
      const cap = Number(body.max_capacity);
      if (!Number.isInteger(cap) || cap <= 0) {
        throw new AppError("INVALID_CAPACITY", "Capacity must be a positive integer.", 400);
      }
      patch.max_capacity = cap;
    }
    if (body.team_size_min !== undefined) patch.team_size_min = Number(body.team_size_min);
    if (body.team_size_max !== undefined) patch.team_size_max = Number(body.team_size_max);
    if (body.status === "open" || body.status === "closed") patch.status = body.status;

    if (
      patch.team_size_min !== undefined &&
      patch.team_size_max !== undefined &&
      (patch.team_size_min < 1 || patch.team_size_max < patch.team_size_min)
    ) {
      throw new AppError("INVALID_INPUT", "Team size rules must satisfy 1 <= min <= max.", 400);
    }

    const result = await dataService.updateEvent(id, patch);
    return NextResponse.json(result);
  } catch (err) {
    return errorResponse(err);
  }
}
