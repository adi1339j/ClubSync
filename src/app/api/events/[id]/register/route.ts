import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth";
import { dataService } from "@/lib/data-service";
import { errorResponse } from "@/lib/errors";

export async function POST(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireAuth();
    const { id } = await context.params;
    const result = await dataService.registerForEvent(id, user.id);
    return NextResponse.json(result, { status: 201 });
  } catch (err) {
    console.error("[POST /api/events/[id]/register]", err);
    return errorResponse(err);
  }
}
