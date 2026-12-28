export class AppError extends Error {
  public readonly code: string;
  public readonly status: number;

  constructor(code: string, message: string, status = 400) {
    super(message);
    this.name = "AppError";
    this.code = code;
    this.status = status;
  }
}

const CODE_TO_STATUS: Record<string, number> = {
  UNAUTHORIZED: 401,
  FORBIDDEN: 403,
  EVENT_NOT_FOUND: 404,
  USER_NOT_FOUND: 404,
  REGISTRATION_NOT_FOUND: 404,
  INVALID_INVITE_CODE: 404,
  INVALID_CODE: 400,
  INVALID_TEAM_NAME: 400,
  INVALID_CAPACITY: 400,
  INVALID_INPUT: 400,
  INVALID_EMAIL_DOMAIN: 400,
  INVALID_OTP: 400,
  RATE_LIMITED: 429,
  SOLO_EVENT: 400,
  MUST_REGISTER_FIRST: 400,
  NOT_IN_TEAM: 400,
  NOT_WAITLISTED: 400,
  WAITLISTED_CANNOT_CHECK_IN: 400,
  CANCELLED_CANNOT_CHECK_IN: 400,
  CANNOT_CANCEL_CHECKED_IN: 400,
  EVENT_CLOSED: 409,
  DEADLINE_PASSED: 409,
  ALREADY_REGISTERED: 409,
  ALREADY_CANCELLED: 409,
  ALREADY_IN_TEAM: 409,
  TEAM_NAME_TAKEN: 409,
  TEAM_FULL: 409,
  ALREADY_CHECKED_IN: 409,
  CAPACITY_BELOW_CONFIRMED: 409,
  RACE_SIMULATION_NEEDS_USERS: 409,
  UNSUPPORTED_IN_SUPABASE_MODE: 400,
};

export function parseRpcError(rawMessage: string): AppError {
  const match = /^([A-Z0-9_]+):\s*(.*)$/s.exec(rawMessage.trim());
  if (match) {
    const [, code, message] = match;
    return new AppError(code, message || code, CODE_TO_STATUS[code] ?? 400);
  }
  return new AppError("INTERNAL_ERROR", rawMessage || "Unexpected database error", 500);
}

export function errorResponse(err: unknown) {
  if (err instanceof AppError) {
    return Response.json(
      { error: { code: err.code, message: err.message } },
      { status: err.status }
    );
  }
  const message = err instanceof Error ? err.message : "An unexpected error occurred";
  return Response.json(
    { error: { code: "INTERNAL_ERROR", message } },
    { status: 500 }
  );
}
