import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth";
import { dataService } from "@/lib/data-service";
import { AppError, errorResponse } from "@/lib/errors";
import type { UserGender } from "@/types/database";

const VALID_GENDERS: UserGender[] = ["Male", "Female", "Non-binary", "Prefer not to say"];

export async function POST(request: NextRequest) {
  try {
    const user = await requireAuth();
    const body = await request.json().catch(() => ({}));
    const name = String(body?.name ?? "").trim();
    const gender = String(body?.gender ?? "").trim() as UserGender;

    if (name.length < 2 || name.length > 60) {
      throw new AppError("INVALID_INPUT", "Please enter your full name (2–60 characters).", 400);
    }
    if (!VALID_GENDERS.includes(gender)) {
      throw new AppError("INVALID_INPUT", "Please select a valid gender option.", 400);
    }

    const updated = await dataService.updateUserProfile(user.id, { name, gender });
    return NextResponse.json({ user: updated });
  } catch (err) {
    return errorResponse(err);
  }
}
