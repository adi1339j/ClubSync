import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { dataService } from "@/lib/data-service";
import { extractCheckInCode } from "@/lib/format";
import { errorResponse } from "@/lib/errors";

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    await requireAdmin();
    const { id } = await context.params;
    const body = await request.json().catch(() => ({}));
    const rawCode = body?.checkInCode ? String(body.checkInCode) : undefined;
    const registrationId = body?.registrationId ? String(body.registrationId) : undefined;

    const result = await dataService.checkInRegistration(id, {
      checkInCode: rawCode ? extractCheckInCode(rawCode) : undefined,
      registrationId,
    });
    return NextResponse.json(result);
  } catch (err) {
    return errorResponse(err);
  }
}
