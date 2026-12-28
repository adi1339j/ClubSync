import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { dataService } from "@/lib/data-service";
import { AppError, errorResponse } from "@/lib/errors";

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const announcements = await dataService.listAnnouncements(id);
    return NextResponse.json({ announcements });
  } catch (err) {
    return errorResponse(err);
  }
}

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const admin = await requireAdmin();
    const { id } = await context.params;
    const body = await request.json().catch(() => ({}));
    const title = String(body?.title ?? "").trim();
    const message = String(body?.message ?? "").trim();

    if (title.length < 3 || message.length < 5) {
      throw new AppError(
        "INVALID_INPUT",
        "Announcement title (min 3 chars) and message (min 5 chars) are required.",
        400
      );
    }

    const result = await dataService.postAnnouncement(id, title, message, admin.id);
    return NextResponse.json(result, { status: 201 });
  } catch (err) {
    return errorResponse(err);
  }
}
