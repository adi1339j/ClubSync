import { NextRequest, NextResponse } from "next/server";
import { dataService } from "@/lib/data-service";
import { AppError, errorResponse } from "@/lib/errors";

export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => ({}));
    const email = String(body?.email ?? "").trim();
    if (!email) {
      throw new AppError("INVALID_INPUT", "Please enter your college email address.", 400);
    }

    const result = await dataService.sendLoginOtp(email);
    return NextResponse.json({
      ok: true,
      email: result.email,
      expiresInSeconds: result.expiresInSeconds,
      // Returned for hackathon demo so judges can test without SMTP
      demoOtp: result.demoOtp,
    });
  } catch (err) {
    return errorResponse(err);
  }
}
