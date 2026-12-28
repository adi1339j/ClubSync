import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { dataService } from "@/lib/data-service";
import { errorResponse } from "@/lib/errors";

export async function POST(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    await requireAdmin();
    const { id } = await context.params;
    const result = await dataService.adminPromoteWaitlisted(id);
    return NextResponse.json(result);
  } catch (err) {
    return errorResponse(err);
  }
}
