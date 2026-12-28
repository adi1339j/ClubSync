import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { dataService } from "@/lib/data-service";
import { errorResponse } from "@/lib/errors";

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    await requireAdmin();
    const { id } = await context.params;
    const body = await request.json().catch(() => ({}));
    const prepareLastSeat = body?.prepareLastSeat !== false;
    const result = await dataService.simulateRaceCondition(id, prepareLastSeat);
    return NextResponse.json(result);
  } catch (err) {
    return errorResponse(err);
  }
}
