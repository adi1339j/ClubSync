import crypto from "crypto";
import type {
  AnnouncementRecord,
  AnnouncementWithAuthor,
  CancelResult,
  CheckInResult,
  EventDetailResponse,
  EventRecord,
  EventStatus,
  EventWithMeta,
  NotificationRecord,
  NotificationWithMeta,
  RegisterResult,
  RegistrationRecord,
  RegistrationWithDetails,
  TeamLeaveResult,
  TeamMemberView,
  TeamRecord,
  TeamWithMembers,
  User,
  UserGender,
} from "@/types/database";
import { AppError } from "@/lib/errors";
import {
  deriveStudentProfileFromEmail,
  hashOtp,
  validateCollegeEmail,
  verifyOtpHash,
} from "@/lib/otp";
import { createSeedSnapshot, type SeedSnapshot } from "@/lib/seed-data";

interface LoginOtpRecord {
  id: string;
  email: string;
  otp_hash: string;
  expires_at: string;
  used_at: string | null;
  attempts: number;
  created_at: string;
}

interface LocalStoreState extends SeedSnapshot {
  locks: Map<string, Promise<unknown>>;
  otps: LoginOtpRecord[];
}

declare global {
  // eslint-disable-next-line no-var
  var __clubsyncStore: LocalStoreState | undefined;
}

function getState(): LocalStoreState {
  if (!globalThis.__clubsyncStore) {
    const snap = createSeedSnapshot();
    globalThis.__clubsyncStore = {
      ...snap,
      locks: new Map(),
      otps: [],
    };
  }
  if (!globalThis.__clubsyncStore.otps) {
    globalThis.__clubsyncStore.otps = [];
  }
  return globalThis.__clubsyncStore;
}

/**
 * Per-key async mutex replicating PostgreSQL `SELECT ... FOR UPDATE` row-level locks.
 * Ensures concurrent requests for the same event execute strictly serially.
 */
async function withLock<T>(key: string, fn: () => Promise<T>): Promise<T> {
  const state = getState();
  const prev = state.locks.get(key) ?? Promise.resolve();

  let release!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });

  const next = prev.then(() => gate, () => gate);
  state.locks.set(key, next);

  await prev.catch(() => {});
  try {
    return await fn();
  } finally {
    release();
    if (state.locks.get(key) === next) {
      state.locks.delete(key);
    }
  }
}

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function generateCheckInCode(existing: RegistrationRecord[]): string {
  const used = new Set(existing.map((r) => r.check_in_code));
  for (let i = 0; i < 1000; i++) {
    const code = String(Math.floor(100000 + Math.random() * 900000));
    if (!used.has(code)) return code;
  }
  return String(Math.floor(100000 + (Date.now() % 900000)));
}

function generateInviteCode(existing: TeamRecord[]): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const used = new Set(existing.map((t) => t.invite_code));
  for (let attempt = 0; attempt < 1000; attempt++) {
    let code = "";
    for (let i = 0; i < 6; i++) {
      code += chars[Math.floor(Math.random() * chars.length)];
    }
    if (!used.has(code)) return code;
  }
  return crypto.randomBytes(3).toString("hex").toUpperCase();
}

function pushNotification(
  state: LocalStoreState,
  userId: string,
  eventId: string | null,
  message: string,
  channel: "in_app" | "email_simulated"
): NotificationRecord {
  const notif: NotificationRecord = {
    id: crypto.randomUUID(),
    user_id: userId,
    event_id: eventId,
    message,
    is_read: false,
    channel,
    created_at: new Date().toISOString(),
  };
  state.notifications.unshift(notif);
  if (channel === "email_simulated") {
    console.log(`[ClubSync Email/Webhook Dispatch] ${message}`);
  }
  return notif;
}

function computeWaitlistPositions(regs: RegistrationRecord[], eventId: string): Map<string, number> {
  const waiting = regs
    .filter((r) => r.event_id === eventId && r.status === "waitlisted")
    .sort((a, b) => a.created_at.localeCompare(b.created_at));
  const map = new Map<string, number>();
  waiting.forEach((r, idx) => map.set(r.id, idx + 1));
  return map;
}

function buildTeamViews(state: LocalStoreState, eventId: string): TeamWithMembers[] {
  const eventTeams = state.teams.filter((t) => t.event_id === eventId);
  return eventTeams.map((team) => {
    const memberRegs = state.registrations
      .filter((r) => r.team_id === team.id && r.status !== "cancelled")
      .sort((a, b) => a.created_at.localeCompare(b.created_at));

    const members: TeamMemberView[] = memberRegs.map((r) => {
      const user = state.users.find((u) => u.id === r.user_id);
      return {
        user_id: r.user_id,
        name: user?.name ?? "Unknown Student",
        roll_no: user?.roll_no ?? "-",
        email: user?.email ?? "",
        status: r.status,
        is_leader: r.user_id === team.leader_id,
        joined_at: r.created_at,
      };
    });

    const leader = state.users.find((u) => u.id === team.leader_id);
    return {
      ...team,
      leader_name: leader?.name ?? "Unknown",
      member_count: members.length,
      members,
    };
  });
}

function enrichEvent(
  state: LocalStoreState,
  event: EventRecord,
  currentUserId?: string | null
): EventWithMeta {
  const eventRegs = state.registrations.filter((r) => r.event_id === event.id);
  const waitlistPositions = computeWaitlistPositions(state.registrations, event.id);
  const waitlistCount = eventRegs.filter((r) => r.status === "waitlisted").length;
  const checkedInCount = eventRegs.filter((r) => r.status === "checked_in").length;
  const teams = buildTeamViews(state, event.id);

  let myReg: EventWithMeta["my_registration"] = null;
  let myTeam: TeamWithMembers | null = null;
  if (currentUserId) {
    const found = eventRegs.find((r) => r.user_id === currentUserId);
    if (found) {
      myReg = {
        ...found,
        waitlist_position: waitlistPositions.get(found.id) ?? null,
      };
      if (found.team_id && found.status !== "cancelled") {
        myTeam = teams.find((t) => t.id === found.team_id) ?? null;
      }
    }
  }

  return {
    ...event,
    waitlist_count: waitlistCount,
    checked_in_count: checkedInCount,
    team_count: teams.length,
    my_registration: myReg,
    my_team: myTeam,
  };
}

function leaveTeamUnsafe(state: LocalStoreState, eventId: string, userId: string): TeamLeaveResult {
  const reg = state.registrations.find((r) => r.event_id === eventId && r.user_id === userId);
  if (!reg || !reg.team_id) {
    throw new AppError("NOT_IN_TEAM", "You are not part of a team for this event.", 400);
  }

  const teamIdx = state.teams.findIndex((t) => t.id === reg.team_id);
  if (teamIdx === -1) {
    reg.team_id = null;
    throw new AppError("NOT_IN_TEAM", "Team no longer exists.", 404);
  }

  const team = state.teams[teamIdx];
  reg.team_id = null;

  const remaining = state.registrations
    .filter((r) => r.team_id === team.id && r.status !== "cancelled")
    .sort((a, b) => a.created_at.localeCompare(b.created_at));

  if (remaining.length === 0) {
    state.teams.splice(teamIdx, 1);
    return {
      action: "dissolved",
      team_id: team.id,
      team_name: team.name,
      new_leader_id: null,
    };
  }

  if (team.leader_id === userId) {
    const nextLeader = remaining[0];
    team.leader_id = nextLeader.user_id;
    pushNotification(
      state,
      nextLeader.user_id,
      eventId,
      `The previous leader left team "${team.name}". You are now the team leader.`,
      "in_app"
    );
    return {
      action: "leadership_transferred",
      team_id: team.id,
      team_name: team.name,
      new_leader_id: nextLeader.user_id,
    };
  }

  return {
    action: "left",
    team_id: team.id,
    team_name: team.name,
    new_leader_id: team.leader_id,
  };
}

export const localStore = {
  resetDemoData() {
    const snap = createSeedSnapshot();
    globalThis.__clubsyncStore = {
      ...snap,
      locks: new Map(),
      otps: [],
    };
    return {
      reset: true,
      mode: "local" as const,
      events_count: snap.events.length,
      users_count: snap.users.length,
      registrations_count: snap.registrations.length,
      summary: `Reset complete: restored ${snap.events.length} events, ${snap.teams.length} teams, ${snap.registrations.length} registrations, and ${snap.announcements.length} announcements.`,
    };
  },

  async listUsers(): Promise<User[]> {
    return [...getState().users].sort((a, b) => {
      if (a.role !== b.role) return a.role === "club_admin" ? -1 : 1;
      return a.name.localeCompare(b.name);
    });
  },

  async getUserById(userId: string): Promise<User | null> {
    return getState().users.find((u) => u.id === userId) ?? null;
  },

  async findUserByIdentifier(identifier: string): Promise<User | null> {
    const q = identifier.trim().toLowerCase();
    return (
      getState().users.find(
        (u) => u.email.toLowerCase() === q || u.roll_no.toLowerCase() === q
      ) ?? null
    );
  },

  async listEvents(currentUserId?: string | null): Promise<EventWithMeta[]> {
    const state = getState();
    return [...state.events]
      .sort((a, b) => a.event_time.localeCompare(b.event_time))
      .map((ev) => enrichEvent(state, ev, currentUserId));
  },

  async getEventDetail(
    eventId: string,
    currentUserId?: string | null,
    includeAdminRoster = false
  ): Promise<EventDetailResponse> {
    const state = getState();
    const ev = state.events.find((e) => e.id === eventId);
    if (!ev) {
      throw new AppError("EVENT_NOT_FOUND", "Event not found.", 404);
    }
    const teams = buildTeamViews(state, eventId);
    const announcements: AnnouncementWithAuthor[] = state.announcements
      .filter((a) => a.event_id === eventId)
      .sort((a, b) => b.created_at.localeCompare(a.created_at))
      .map((a) => ({
        ...a,
        author_name: state.users.find((u) => u.id === a.created_by)?.name ?? "Club Admin",
        event_title: ev.title,
      }));

    let registrations: RegistrationWithDetails[] | undefined;
    if (includeAdminRoster) {
      const waitlistPos = computeWaitlistPositions(state.registrations, eventId);
      registrations = state.registrations
        .filter((r) => r.event_id === eventId)
        .sort((a, b) => a.created_at.localeCompare(b.created_at))
        .map((r) => {
          const u = state.users.find((user) => user.id === r.user_id);
          const t = state.teams.find((team) => team.id === r.team_id);
          return {
            ...r,
            user_name: u?.name ?? "Unknown",
            user_email: u?.email ?? "",
            user_roll_no: u?.roll_no ?? "-",
            team_name: t?.name ?? null,
            waitlist_position: waitlistPos.get(r.id) ?? null,
          };
        });
    }

    return {
      event: enrichEvent(state, ev, currentUserId),
      teams,
      announcements,
      registrations,
    };
  },

  async createEvent(
    input: {
      title: string;
      club_name: string;
      description: string;
      venue: string;
      event_time: string;
      registration_deadline: string;
      max_capacity: number;
      team_size_min: number;
      team_size_max: number;
      status?: EventStatus;
    },
    createdBy: string
  ): Promise<EventRecord> {
    const state = getState();
    const record: EventRecord = {
      id: crypto.randomUUID(),
      title: input.title.trim(),
      club_name: input.club_name.trim(),
      description: input.description.trim(),
      venue: input.venue.trim(),
      event_time: input.event_time,
      registration_deadline: input.registration_deadline,
      max_capacity: input.max_capacity,
      registered_count: 0,
      team_size_min: input.team_size_min,
      team_size_max: input.team_size_max,
      status: input.status ?? "open",
      created_by: createdBy,
      created_at: new Date().toISOString(),
    };
    state.events.push(record);
    return { ...record };
  },

  async updateEvent(
    eventId: string,
    patch: Partial<{
      title: string;
      club_name: string;
      description: string;
      venue: string;
      event_time: string;
      registration_deadline: string;
      max_capacity: number;
      team_size_min: number;
      team_size_max: number;
      status: EventStatus;
    }>
  ): Promise<{ event: EventRecord; promoted_count: number }> {
    return withLock(`event:${eventId}`, async () => {
      const state = getState();
      const ev = state.events.find((e) => e.id === eventId);
      if (!ev) throw new AppError("EVENT_NOT_FOUND", "Event not found.", 404);

      let promotedCount = 0;
      if (patch.max_capacity !== undefined && patch.max_capacity !== ev.max_capacity) {
        if (patch.max_capacity <= 0) {
          throw new AppError("INVALID_CAPACITY", "Capacity must be greater than zero.", 400);
        }
        if (patch.max_capacity < ev.registered_count) {
          throw new AppError(
            "CAPACITY_BELOW_CONFIRMED",
            `Cannot reduce capacity below current confirmed seats (${ev.registered_count}).`,
            409
          );
        }
        ev.max_capacity = patch.max_capacity;
        const slots = ev.max_capacity - ev.registered_count;
        if (slots > 0) {
          const waitlisted = state.registrations
            .filter((r) => r.event_id === eventId && r.status === "waitlisted")
            .sort((a, b) => a.created_at.localeCompare(b.created_at))
            .slice(0, slots);

          for (const reg of waitlisted) {
            reg.status = "confirmed";
            ev.registered_count += 1;
            promotedCount += 1;
            const user = state.users.find((u) => u.id === reg.user_id);
            pushNotification(
              state,
              reg.user_id,
              eventId,
              `Capacity increased for "${ev.title}"! You have been auto-promoted from the waitlist to CONFIRMED (code: ${reg.check_in_code}).`,
              "in_app"
            );
            pushNotification(
              state,
              reg.user_id,
              eventId,
              `[EMAIL -> ${user?.email ?? "student@campus.edu"}] Seat Confirmed: "${ev.title}" expanded capacity and promoted you from the waitlist. Code: ${reg.check_in_code}.`,
              "email_simulated"
            );
          }
        }
      }

      if (patch.title !== undefined) ev.title = patch.title.trim();
      if (patch.club_name !== undefined) ev.club_name = patch.club_name.trim();
      if (patch.description !== undefined) ev.description = patch.description.trim();
      if (patch.venue !== undefined) ev.venue = patch.venue.trim();
      if (patch.event_time !== undefined) ev.event_time = patch.event_time;
      if (patch.registration_deadline !== undefined)
        ev.registration_deadline = patch.registration_deadline;
      if (patch.team_size_min !== undefined) ev.team_size_min = patch.team_size_min;
      if (patch.team_size_max !== undefined) ev.team_size_max = patch.team_size_max;
      if (patch.status !== undefined) ev.status = patch.status;

      return { event: { ...ev }, promoted_count: promotedCount };
    });
  },

  async registerForEvent(eventId: string, userId: string): Promise<RegisterResult> {
    return withLock(`event:${eventId}`, async () => {
      const state = getState();
      const ev = state.events.find((e) => e.id === eventId);
      if (!ev) throw new AppError("EVENT_NOT_FOUND", "Event does not exist.", 404);
      if (ev.status !== "open") {
        throw new AppError("EVENT_CLOSED", "Registrations for this event are closed.", 409);
      }
      if (Date.now() > new Date(ev.registration_deadline).getTime()) {
        throw new AppError("DEADLINE_PASSED", "The registration deadline has passed.", 409);
      }
      if (!state.users.some((u) => u.id === userId)) {
        throw new AppError("USER_NOT_FOUND", "User account not found.", 404);
      }

      // Yield briefly inside the locked critical section so concurrent requests
      // visibly contend on the mutex and prove atomic serialization.
      await sleep(15);

      const existing = state.registrations.find(
        (r) => r.event_id === eventId && r.user_id === userId
      );
      if (existing && existing.status !== "cancelled") {
        throw new AppError(
          "ALREADY_REGISTERED",
          `You are already registered for this event (status: ${existing.status}).`,
          409
        );
      }

      let newStatus: "confirmed" | "waitlisted";
      if (ev.registered_count < ev.max_capacity) {
        newStatus = "confirmed";
        ev.registered_count += 1;
      } else {
        newStatus = "waitlisted";
      }

      let reg: RegistrationRecord;
      const nowIso = new Date().toISOString();
      if (existing) {
        existing.status = newStatus;
        existing.team_id = null;
        existing.checked_in_at = null;
        existing.created_at = nowIso;
        reg = { ...existing };
      } else {
        reg = {
          id: crypto.randomUUID(),
          event_id: eventId,
          user_id: userId,
          team_id: null,
          status: newStatus,
          check_in_code: generateCheckInCode(state.registrations),
          checked_in_at: null,
          created_at: nowIso,
        };
        state.registrations.push(reg);
      }

      let waitlistPosition: number | null = null;
      if (newStatus === "confirmed") {
        pushNotification(
          state,
          userId,
          eventId,
          `Seat confirmed for "${ev.title}"! Your check-in code is ${reg.check_in_code}.`,
          "in_app"
        );
      } else {
        const positions = computeWaitlistPositions(state.registrations, eventId);
        waitlistPosition = positions.get(reg.id) ?? null;
        pushNotification(
          state,
          userId,
          eventId,
          `You are #${waitlistPosition} on the waitlist for "${ev.title}". We will auto-promote and notify you if a seat opens.`,
          "in_app"
        );
      }

      return {
        registration: { ...reg },
        waitlist_position: waitlistPosition,
        registered_count: ev.registered_count,
        max_capacity: ev.max_capacity,
      };
    });
  },

  async cancelRegistration(
    eventId: string,
    userId: string,
    isAdmin = false
  ): Promise<CancelResult> {
    return withLock(`event:${eventId}`, async () => {
      const state = getState();
      const ev = state.events.find((e) => e.id === eventId);
      if (!ev) throw new AppError("EVENT_NOT_FOUND", "Event does not exist.", 404);

      const reg = state.registrations.find(
        (r) => r.event_id === eventId && r.user_id === userId
      );
      if (!reg) {
        throw new AppError("REGISTRATION_NOT_FOUND", "Registration not found.", 404);
      }
      if (reg.status === "cancelled") {
        throw new AppError("ALREADY_CANCELLED", "This registration is already cancelled.", 409);
      }
      if (reg.status === "checked_in" && !isAdmin) {
        throw new AppError(
          "CANNOT_CANCEL_CHECKED_IN",
          "Checked-in registrations can only be removed by a club admin.",
          400
        );
      }

      let teamAction: TeamLeaveResult | null = null;
      if (reg.team_id) {
        teamAction = leaveTeamUnsafe(state, eventId, userId);
      }

      const wasSeatHolder = reg.status === "confirmed" || reg.status === "checked_in";
      reg.status = "cancelled";
      reg.team_id = null;
      reg.checked_in_at = null;

      let promotedReg: RegistrationRecord | null = null;
      let promotedName: string | null = null;

      if (wasSeatHolder) {
        const nextWaitlisted = state.registrations
          .filter((r) => r.event_id === eventId && r.status === "waitlisted")
          .sort((a, b) => a.created_at.localeCompare(b.created_at))[0];

        if (nextWaitlisted) {
          nextWaitlisted.status = "confirmed";
          promotedReg = { ...nextWaitlisted };
          const promotedUser = state.users.find((u) => u.id === nextWaitlisted.user_id);
          promotedName = promotedUser?.name ?? "Waitlisted Student";

          pushNotification(
            state,
            nextWaitlisted.user_id,
            eventId,
            `Good news! A seat opened up and you have been auto-promoted from the waitlist to CONFIRMED for "${ev.title}". Your check-in code is ${nextWaitlisted.check_in_code}.`,
            "in_app"
          );
          pushNotification(
            state,
            nextWaitlisted.user_id,
            eventId,
            `[EMAIL -> ${promotedUser?.email ?? "student@campus.edu"}] Waitlist Promotion: Your seat for "${ev.title}" is now CONFIRMED. Check-in code: ${nextWaitlisted.check_in_code}.`,
            "email_simulated"
          );
        } else {
          ev.registered_count = Math.max(0, ev.registered_count - 1);
        }
      }

      return {
        cancelled_registration: { ...reg },
        promoted_registration: promotedReg,
        promoted_user_name: promotedName,
        team_action: teamAction,
        registered_count: ev.registered_count,
        max_capacity: ev.max_capacity,
      };
    });
  },

  async createTeam(eventId: string, userId: string, teamName: string): Promise<{ team: TeamRecord }> {
    return withLock(`event:${eventId}`, async () => {
      const state = getState();
      const trimmed = teamName.trim();
      if (trimmed.length < 2 || trimmed.length > 40) {
        throw new AppError(
          "INVALID_TEAM_NAME",
          "Team name must be between 2 and 40 characters.",
          400
        );
      }

      const ev = state.events.find((e) => e.id === eventId);
      if (!ev) throw new AppError("EVENT_NOT_FOUND", "Event does not exist.", 404);
      if (ev.team_size_max <= 1) {
        throw new AppError("SOLO_EVENT", "Teams are not enabled for this solo event.", 400);
      }

      const reg = state.registrations.find(
        (r) => r.event_id === eventId && r.user_id === userId
      );
      if (!reg || reg.status === "cancelled") {
        throw new AppError(
          "MUST_REGISTER_FIRST",
          "Register for this event before creating a team.",
          400
        );
      }
      if (reg.team_id) {
        throw new AppError(
          "ALREADY_IN_TEAM",
          "You already belong to a team in this event. Leave it first.",
          409
        );
      }
      if (
        state.teams.some(
          (t) => t.event_id === eventId && t.name.toLowerCase() === trimmed.toLowerCase()
        )
      ) {
        throw new AppError(
          "TEAM_NAME_TAKEN",
          "A team with that name already exists for this event.",
          409
        );
      }

      const team: TeamRecord = {
        id: crypto.randomUUID(),
        event_id: eventId,
        name: trimmed,
        invite_code: generateInviteCode(state.teams),
        leader_id: userId,
        created_at: new Date().toISOString(),
      };
      state.teams.push(team);
      reg.team_id = team.id;

      pushNotification(
        state,
        userId,
        eventId,
        `Team "${team.name}" created for "${ev.title}". Share invite code ${team.invite_code} with your teammates.`,
        "in_app"
      );

      return { team: { ...team } };
    });
  },

  async joinTeamByCode(inviteCode: string, userId: string) {
    const pre = getState().teams.find(
      (t) => t.invite_code.toUpperCase() === inviteCode.trim().toUpperCase()
    );
    if (!pre) {
      throw new AppError(
        "INVALID_INVITE_CODE",
        `No team found with invite code "${inviteCode.trim().toUpperCase()}".`,
        404
      );
    }

    return withLock(`event:${pre.event_id}`, async () => {
      const state = getState();
      const code = inviteCode.trim().toUpperCase();
      const team = state.teams.find((t) => t.invite_code === code);
      if (!team) {
        throw new AppError("INVALID_INVITE_CODE", `No team found with invite code "${code}".`, 404);
      }

      const ev = state.events.find((e) => e.id === team.event_id);
      if (!ev) throw new AppError("EVENT_NOT_FOUND", "Event does not exist.", 404);

      const reg = state.registrations.find(
        (r) => r.event_id === team.event_id && r.user_id === userId
      );
      if (!reg || reg.status === "cancelled") {
        throw new AppError(
          "MUST_REGISTER_FIRST",
          `Register for "${ev.title}" before joining team "${team.name}".`,
          400
        );
      }
      if (reg.team_id === team.id) {
        throw new AppError(
          "ALREADY_IN_TEAM",
          `You are already a member of team "${team.name}".`,
          409
        );
      }
      if (reg.team_id) {
        throw new AppError(
          "ALREADY_IN_TEAM",
          "You already belong to another team in this event. Leave it first.",
          409
        );
      }

      const memberCount = state.registrations.filter(
        (r) => r.team_id === team.id && r.status !== "cancelled"
      ).length;
      if (memberCount >= ev.team_size_max) {
        throw new AppError(
          "TEAM_FULL",
          `Team "${team.name}" is already at max size (${memberCount} / ${ev.team_size_max}).`,
          409
        );
      }

      reg.team_id = team.id;
      const user = state.users.find((u) => u.id === userId);
      pushNotification(
        state,
        team.leader_id,
        team.event_id,
        `${user?.name ?? "A student"} (${user?.roll_no ?? "-"}) joined your team "${team.name}".`,
        "in_app"
      );

      return {
        team: { ...team },
        event_id: team.event_id,
        member_count: memberCount + 1,
        team_size_max: ev.team_size_max,
      };
    });
  },

  async leaveTeam(eventId: string, userId: string): Promise<TeamLeaveResult> {
    return withLock(`event:${eventId}`, async () => {
      return leaveTeamUnsafe(getState(), eventId, userId);
    });
  },

  async checkInRegistration(
    eventId: string,
    opts: { checkInCode?: string; registrationId?: string }
  ): Promise<CheckInResult> {
    return withLock(`event:${eventId}`, async () => {
      const state = getState();
      const ev = state.events.find((e) => e.id === eventId);
      if (!ev) throw new AppError("EVENT_NOT_FOUND", "Event does not exist.", 404);

      let reg: RegistrationRecord | undefined;
      if (opts.registrationId) {
        reg = state.registrations.find(
          (r) => r.id === opts.registrationId && r.event_id === eventId
        );
      } else if (opts.checkInCode) {
        const cleaned = opts.checkInCode.trim();
        reg = state.registrations.find(
          (r) => r.check_in_code === cleaned && r.event_id === eventId
        );
      } else {
        throw new AppError("INVALID_CODE", "Provide a 6-digit check-in code or registration ID.", 400);
      }

      if (!reg) {
        throw new AppError(
          "INVALID_CODE",
          "No registration matches that check-in code for this event.",
          400
        );
      }
      if (reg.status === "checked_in") {
        const ts = reg.checked_in_at
          ? new Date(reg.checked_in_at).toLocaleTimeString("en-IN", {
              hour: "2-digit",
              minute: "2-digit",
            })
          : "earlier";
        throw new AppError("ALREADY_CHECKED_IN", `Already checked in at ${ts}.`, 409);
      }
      if (reg.status === "waitlisted") {
        throw new AppError(
          "WAITLISTED_CANNOT_CHECK_IN",
          "This student is still waitlisted and does not hold a confirmed seat.",
          400
        );
      }
      if (reg.status === "cancelled") {
        throw new AppError(
          "CANCELLED_CANNOT_CHECK_IN",
          "This registration was cancelled and cannot be checked in.",
          400
        );
      }

      reg.status = "checked_in";
      reg.checked_in_at = new Date().toISOString();
      const user = state.users.find((u) => u.id === reg!.user_id);

      pushNotification(
        state,
        reg.user_id,
        eventId,
        `You are checked in for "${ev.title}"! Enjoy the event.`,
        "in_app"
      );

      return {
        registration: { ...reg },
        user_name: user?.name ?? "Student",
        user_roll_no: user?.roll_no ?? "-",
      };
    });
  },

  async adminPromoteWaitlisted(registrationId: string) {
    const pre = getState().registrations.find((r) => r.id === registrationId);
    if (!pre) {
      throw new AppError("REGISTRATION_NOT_FOUND", "Registration not found.", 404);
    }

    return withLock(`event:${pre.event_id}`, async () => {
      const state = getState();
      const reg = state.registrations.find((r) => r.id === registrationId);
      if (!reg) throw new AppError("REGISTRATION_NOT_FOUND", "Registration not found.", 404);

      const ev = state.events.find((e) => e.id === reg.event_id);
      if (!ev) throw new AppError("EVENT_NOT_FOUND", "Event not found.", 404);

      if (reg.status !== "waitlisted") {
        throw new AppError(
          "NOT_WAITLISTED",
          `Only waitlisted registrations can be promoted (current: ${reg.status}).`,
          400
        );
      }

      if (ev.registered_count >= ev.max_capacity) {
        ev.max_capacity += 1;
      }
      ev.registered_count += 1;
      reg.status = "confirmed";

      const user = state.users.find((u) => u.id === reg.user_id);
      pushNotification(
        state,
        reg.user_id,
        ev.id,
        `An admin manually promoted you from the waitlist to CONFIRMED for "${ev.title}"! Check-in code: ${reg.check_in_code}.`,
        "in_app"
      );
      pushNotification(
        state,
        reg.user_id,
        ev.id,
        `[EMAIL -> ${user?.email ?? "student@campus.edu"}] Admin Override Promotion: You are now CONFIRMED for "${ev.title}". Check-in code: ${reg.check_in_code}.`,
        "email_simulated"
      );

      return {
        registration: { ...reg },
        event: { ...ev },
        user_name: user?.name ?? "Student",
      };
    });
  },

  async listAnnouncements(eventId: string): Promise<AnnouncementWithAuthor[]> {
    const state = getState();
    const ev = state.events.find((e) => e.id === eventId);
    return state.announcements
      .filter((a) => a.event_id === eventId)
      .sort((a, b) => b.created_at.localeCompare(a.created_at))
      .map((a) => ({
        ...a,
        author_name: state.users.find((u) => u.id === a.created_by)?.name ?? "Club Admin",
        event_title: ev?.title,
      }));
  },

  async postAnnouncement(eventId: string, title: string, message: string, createdBy: string) {
    const state = getState();
    const ev = state.events.find((e) => e.id === eventId);
    if (!ev) throw new AppError("EVENT_NOT_FOUND", "Event does not exist.", 404);

    const announcement: AnnouncementRecord = {
      id: crypto.randomUUID(),
      event_id: eventId,
      title: title.trim(),
      message: message.trim(),
      created_by: createdBy,
      created_at: new Date().toISOString(),
    };
    state.announcements.unshift(announcement);

    const activeUserIds = Array.from(
      new Set(
        state.registrations
          .filter(
            (r) =>
              r.event_id === eventId &&
              (r.status === "confirmed" || r.status === "waitlisted" || r.status === "checked_in")
          )
          .map((r) => r.user_id)
      )
    );

    for (const uid of activeUserIds) {
      const user = state.users.find((u) => u.id === uid);
      pushNotification(
        state,
        uid,
        eventId,
        `[${ev.title}] ${announcement.title}: ${announcement.message}`,
        "in_app"
      );
      pushNotification(
        state,
        uid,
        eventId,
        `[EMAIL -> ${user?.email ?? "student@campus.edu"}] [${ev.title}] ${announcement.title}: ${announcement.message}`,
        "email_simulated"
      );
    }

    return {
      announcement,
      recipients_count: activeUserIds.length,
      notifications_created: activeUserIds.length * 2,
    };
  },

  async listNotificationsForUser(userId: string): Promise<NotificationWithMeta[]> {
    const state = getState();
    return state.notifications
      .filter((n) => n.user_id === userId)
      .sort((a, b) => b.created_at.localeCompare(a.created_at))
      .map((n) => ({
        ...n,
        event_title: state.events.find((e) => e.id === n.event_id)?.title ?? null,
      }));
  },

  async listOutboxLogs(): Promise<NotificationWithMeta[]> {
    const state = getState();
    return state.notifications
      .filter((n) => n.channel === "email_simulated")
      .sort((a, b) => b.created_at.localeCompare(a.created_at))
      .slice(0, 60)
      .map((n) => {
        const u = state.users.find((usr) => usr.id === n.user_id);
        return {
          ...n,
          event_title: state.events.find((e) => e.id === n.event_id)?.title ?? null,
          user_name: u?.name,
          user_email: u?.email,
        };
      });
  },

  async countUnreadNotifications(userId: string): Promise<number> {
    return getState().notifications.filter(
      (n) => n.user_id === userId && !n.is_read && n.channel === "in_app"
    ).length;
  },

  async markNotificationsRead(userId: string, notificationId?: string): Promise<number> {
    const state = getState();
    let count = 0;
    for (const n of state.notifications) {
      if (n.user_id !== userId || n.is_read) continue;
      if (!notificationId || n.id === notificationId) {
        n.is_read = true;
        count += 1;
      }
    }
    return count;
  },

  async findUnregisteredStudents(eventId: string, limit = 2): Promise<User[]> {
    const state = getState();
    const activeIds = new Set(
      state.registrations
        .filter((r) => r.event_id === eventId && r.status !== "cancelled")
        .map((r) => r.user_id)
    );
    return state.users.filter((u) => u.role === "student" && !activeIds.has(u.id)).slice(0, limit);
  },

  async prepareLastSeat(eventId: string): Promise<EventRecord> {
    return withLock(`event:${eventId}`, async () => {
      const state = getState();
      const ev = state.events.find((e) => e.id === eventId);
      if (!ev) throw new AppError("EVENT_NOT_FOUND", "Event does not exist.", 404);
      ev.status = "open";
      if (new Date(ev.registration_deadline).getTime() <= Date.now()) {
        ev.registration_deadline = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
      }
      ev.max_capacity = ev.registered_count + 1;
      return { ...ev };
    });
  },

  async sendLoginOtp(rawEmail: string): Promise<{
    email: string;
    expiresInSeconds: number;
    demoOtp: string;
  }> {
    const email = validateCollegeEmail(rawEmail);
    return withLock(`otp:${email}`, async () => {
      const state = getState();
      const now = Date.now();
      const fifteenMinsAgo = now - 15 * 60 * 1000;
      const recent = state.otps
        .filter((o) => o.email === email && new Date(o.created_at).getTime() >= fifteenMinsAgo)
        .sort((a, b) => b.created_at.localeCompare(a.created_at));

      if (recent.length >= 5) {
        throw new AppError(
          "RATE_LIMITED",
          "Too many OTP requests. Please wait a few minutes and try again.",
          429
        );
      }

      const latest = recent[0];
      if (latest && !latest.used_at && now - new Date(latest.created_at).getTime() < 20_000) {
        throw new AppError(
          "RATE_LIMITED",
          "Please wait 20 seconds before requesting another OTP.",
          429
        );
      }

      const code = String(Math.floor(100000 + Math.random() * 900000));
      state.otps.push({
        id: crypto.randomUUID(),
        email,
        otp_hash: hashOtp(email, code),
        expires_at: new Date(now + 10 * 60 * 1000).toISOString(),
        used_at: null,
        attempts: 0,
        created_at: new Date(now).toISOString(),
      });

      console.log(`[ClubSync OTP Simulated Inbox] To: ${email} | Code: ${code} (valid 10m)`);
      return { email, expiresInSeconds: 600, demoOtp: code };
    });
  },

  async verifyLoginOtp(rawEmail: string, rawOtp: string): Promise<User> {
    const email = validateCollegeEmail(rawEmail);
    const otp = rawOtp.trim();
    if (!/^\d{6}$/.test(otp)) {
      throw new AppError("INVALID_OTP", "Enter the 6-digit numeric OTP.", 400);
    }

    return withLock(`otp:${email}`, async () => {
      const state = getState();
      const now = Date.now();
      const record = state.otps
        .filter(
          (o) =>
            o.email === email &&
            !o.used_at &&
            new Date(o.expires_at).getTime() > now
        )
        .sort((a, b) => b.created_at.localeCompare(a.created_at))[0];

      if (!record) {
        throw new AppError(
          "INVALID_OTP",
          "No active OTP found or it has expired. Request a new code.",
          400
        );
      }

      if (record.attempts >= 5) {
        throw new AppError(
          "RATE_LIMITED",
          "Too many incorrect OTP attempts. Request a new code.",
          429
        );
      }

      if (!verifyOtpHash(email, otp, record.otp_hash)) {
        record.attempts += 1;
        throw new AppError("INVALID_OTP", "Incorrect 6-digit OTP. Please try again.", 400);
      }

      record.used_at = new Date(now).toISOString();

      let user = state.users.find((u) => u.email.toLowerCase() === email);
      if (!user) {
        const profile = deriveStudentProfileFromEmail(email);
        const rollConflict = state.users.some(
          (u) => u.roll_no.toLowerCase() === profile.roll_no.toLowerCase()
        );
        user = {
          id: crypto.randomUUID(),
          name: profile.name,
          email,
          roll_no: rollConflict
            ? `${profile.roll_no}-${Math.floor(10 + Math.random() * 90)}`
            : profile.roll_no,
          role: "student",
          gender: null,
          club_affiliation: null,
          created_at: new Date(now).toISOString(),
        };
        state.users.push(user);
      }
      return { ...user };
    });
  },

  async updateUserProfile(
    userId: string,
    patch: { name: string; gender: UserGender }
  ): Promise<User> {
    const state = getState();
    const user = state.users.find((u) => u.id === userId);
    if (!user) throw new AppError("USER_NOT_FOUND", "User account not found.", 404);
    user.name = patch.name.trim();
    user.gender = patch.gender;
    return { ...user };
  },
};
