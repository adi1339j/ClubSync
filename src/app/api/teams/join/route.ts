import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth";
import { dataService } from "@/lib/data-service";
import { AppError, errorResponse } from "@/lib/errors";

export async function POST(request: NextRequest) {
  try {
    const user = await requireAuth();
    const body = await request.json().catch(() => ({}));
    const inviteCode = String(body?.inviteCode ?? "").trim();

    if (!inviteCode) {
      throw new AppError("INVALID_INVITE_CODE", "Enter a 6-character team invite code.", 400);
    }

    const result = await dataService.joinTeamByCode(inviteCode, user.id);
    return NextResponse.json(result);
  } catch (err) {
    return errorResponse(err);
  }
}
