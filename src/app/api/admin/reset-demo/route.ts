import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { dataService } from "@/lib/data-service";
import { errorResponse } from "@/lib/errors";

export async function POST() {
  try {
    await requireAdmin();
    const result = await dataService.resetDemoData();
    return NextResponse.json(result);
  } catch (err) {
    return errorResponse(err);
  }
}
