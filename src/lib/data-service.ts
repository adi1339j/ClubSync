import crypto from "crypto";
import type {
  AnnouncementWithAuthor,
  CancelResult,
  CheckInResult,
  EventDetailResponse,
  EventRecord,
  EventStatus,
  EventWithMeta,
  NotificationWithMeta,
  RaceSimulationResult,
  RegisterResult,
  RegistrationRecord,
  TeamLeaveResult,
  TeamMemberView,
  TeamRecord,
  TeamWithMembers,
  User,
  UserGender,
} from "@/types/database";
import { AppError, parseRpcError } from "@/lib/errors";
import {
  deriveStudentProfileFromEmail,
  hashOtp,
  validateCollegeEmail,
  verifyOtpHash,
} from "@/lib/otp";
import { getSupabaseAdmin, isSupabaseConfigured } from "@/lib/supabase";
import { localStore } from "@/lib/local-store";
import { createSeedSnapshot } from "@/lib/seed-data";

async function callRpc<T>(fnName: string, params: Record<string, unknown>): Promise<T> {
  const sb = getSupabaseAdmin();
  const { data, error } = await sb.rpc(fnName, params);
  if (error) {
    throw parseRpcError(error.message);
  }
  return data as T;
}

function buildWaitlistMap(regs: RegistrationRecord[]): Map<string, number> {
  const waiting = regs
    .filter((r) => r.status === "waitlisted")
    .sort((a, b) => a.created_at.localeCompare(b.created_at));
  const map = new Map<string, number>();
  waiting.forEach((r, idx) => map.set(r.id, idx + 1));
  return map;
}

function buildTeamsFromRows(
  teams: TeamRecord[],
  regs: RegistrationRecord[],
  usersById: Map<string, User>
): TeamWithMembers[] {
  return teams.map((team) => {
    const memberRegs = regs
      .filter((r) => r.team_id === team.id && r.status !== "cancelled")
      .sort((a, b) => a.created_at.localeCompare(b.created_at));
    const members: TeamMemberView[] = memberRegs.map((r) => {
      const u = usersById.get(r.user_id);
      return {
        user_id: r.user_id,
        name: u?.name ?? "Unknown Student",
        roll_no: u?.roll_no ?? "-",
        email: u?.email ?? "",
        status: r.status,
        is_leader: r.user_id === team.leader_id,
        joined_at: r.created_at,
      };
    });
    return {
      ...team,
      leader_name: usersById.get(team.leader_id)?.name ?? "Unknown",
      member_count: members.length,
      members,
    };
  });
}

export const dataService = {
  async listUsers(): Promise<User[]> {
    if (!isSupabaseConfigured()) return localStore.listUsers();
    const sb = getSupabaseAdmin();
    const { data, error } = await sb.from("users").select("*").order("role", { ascending: true }).order("name");
    if (error) throw parseRpcError(error.message);
    return (data ?? []) as User[];
  },

  async getUserById(userId: string): Promise<User | null> {
    if (!isSupabaseConfigured()) return localStore.getUserById(userId);
    const sb = getSupabaseAdmin();
    const { data, error } = await sb.from("users").select("*").eq("id", userId).maybeSingle();
    if (error) throw parseRpcError(error.message);
    return (data as User) ?? null;
  },

  async findUserByIdentifier(identifier: string): Promise<User | null> {
    if (!isSupabaseConfigured()) return localStore.findUserByIdentifier(identifier);
    const sb = getSupabaseAdmin();
    const q = identifier.trim();
    const { data, error } = await sb
      .from("users")
      .select("*")
      .or(`email.ilike.${q},roll_no.ilike.${q}`)
      .limit(1)
      .maybeSingle();
    if (error) throw parseRpcError(error.message);
    return (data as User) ?? null;
  },

  async listEvents(currentUserId?: string | null): Promise<EventWithMeta[]> {
    if (!isSupabaseConfigured()) return localStore.listEvents(currentUserId);
    const sb = getSupabaseAdmin();
    const [eventsRes, regsRes, teamsRes, usersRes] = await Promise.all([
      sb.from("events").select("*").order("event_time", { ascending: true }),
      sb.from("registrations").select("*"),
      sb.from("teams").select("*"),
      sb.from("users").select("*"),
    ]);
    if (eventsRes.error) throw parseRpcError(eventsRes.error.message);
    if (regsRes.error) throw parseRpcError(regsRes.error.message);
    if (teamsRes.error) throw parseRpcError(teamsRes.error.message);
    if (usersRes.error) throw parseRpcError(usersRes.error.message);

    const events = (eventsRes.data ?? []) as EventRecord[];
    const regs = (regsRes.data ?? []) as RegistrationRecord[];
    const teams = (teamsRes.data ?? []) as TeamRecord[];
    const usersById = new Map(((usersRes.data ?? []) as User[]).map((u) => [u.id, u]));

    return events.map((ev) => {
      const evRegs = regs.filter((r) => r.event_id === ev.id);
      const evTeams = buildTeamsFromRows(
        teams.filter((t) => t.event_id === ev.id),
        evRegs,
        usersById
      );
      const waitlistMap = buildWaitlistMap(evRegs);
      const found = currentUserId ? evRegs.find((r) => r.user_id === currentUserId) : undefined;
      return {
        ...ev,
        waitlist_count: evRegs.filter((r) => r.status === "waitlisted").length,
        checked_in_count: evRegs.filter((r) => r.status === "checked_in").length,
        team_count: evTeams.length,
        my_registration: found
          ? { ...found, waitlist_position: waitlistMap.get(found.id) ?? null }
          : null,
        my_team:
          found && found.team_id && found.status !== "cancelled"
            ? evTeams.find((t) => t.id === found.team_id) ?? null
            : null,
      };
    });
  },

  async getEventDetail(
    eventId: string,
    currentUserId?: string | null,
    includeAdminRoster = false
  ): Promise<EventDetailResponse> {
    if (!isSupabaseConfigured()) {
      return localStore.getEventDetail(eventId, currentUserId, includeAdminRoster);
    }
    const sb = getSupabaseAdmin();
    const [evRes, regsRes, teamsRes, annRes, usersRes] = await Promise.all([
      sb.from("events").select("*").eq("id", eventId).maybeSingle(),
      sb.from("registrations").select("*").eq("event_id", eventId).order("created_at", { ascending: true }),
      sb.from("teams").select("*").eq("event_id", eventId),
      sb.from("announcements").select("*").eq("event_id", eventId).order("created_at", { ascending: false }),
      sb.from("users").select("*"),
    ]);

    if (evRes.error) throw parseRpcError(evRes.error.message);
    if (!evRes.data) throw new AppError("EVENT_NOT_FOUND", "Event not found.", 404);
    if (regsRes.error) throw parseRpcError(regsRes.error.message);
    if (teamsRes.error) throw parseRpcError(teamsRes.error.message);
    if (annRes.error) throw parseRpcError(annRes.error.message);
    if (usersRes.error) throw parseRpcError(usersRes.error.message);

    const ev = evRes.data as EventRecord;
    const evRegs = (regsRes.data ?? []) as RegistrationRecord[];
    const evTeamRows = (teamsRes.data ?? []) as TeamRecord[];
    const usersById = new Map(((usersRes.data ?? []) as User[]).map((u) => [u.id, u]));
    const teams = buildTeamsFromRows(evTeamRows, evRegs, usersById);
    const waitlistMap = buildWaitlistMap(evRegs);
    const found = currentUserId ? evRegs.find((r) => r.user_id === currentUserId) : undefined;

    const announcements: AnnouncementWithAuthor[] = (annRes.data ?? []).map((a) => ({
      ...a,
      author_name: usersById.get(a.created_by)?.name ?? "Club Admin",
      event_title: ev.title,
    }));

    const registrations = includeAdminRoster
      ? evRegs.map((r) => {
          const u = usersById.get(r.user_id);
          const t = evTeamRows.find((team) => team.id === r.team_id);
          return {
            ...r,
            user_name: u?.name ?? "Unknown",
            user_email: u?.email ?? "",
            user_roll_no: u?.roll_no ?? "-",
            team_name: t?.name ?? null,
            waitlist_position: waitlistMap.get(r.id) ?? null,
          };
        })
      : undefined;

    return {
      event: {
        ...ev,
        waitlist_count: evRegs.filter((r) => r.status === "waitlisted").length,
        checked_in_count: evRegs.filter((r) => r.status === "checked_in").length,
        team_count: teams.length,
        my_registration: found
          ? { ...found, waitlist_position: waitlistMap.get(found.id) ?? null }
          : null,
        my_team:
          found && found.team_id && found.status !== "cancelled"
            ? teams.find((t) => t.id === found.team_id) ?? null
            : null,
      },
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
    if (!isSupabaseConfigured()) return localStore.createEvent(input, createdBy);
    const sb = getSupabaseAdmin();
    const { data, error } = await sb
      .from("events")
      .insert({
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
      })
      .select()
      .single();
    if (error) throw parseRpcError(error.message);
    return data as EventRecord;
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
    if (!isSupabaseConfigured()) return localStore.updateEvent(eventId, patch);
    const sb = getSupabaseAdmin();

    let promotedCount = 0;
    if (patch.max_capacity !== undefined) {
      const capRes = await callRpc<{ event: EventRecord; promoted_count: number }>(
        "admin_update_capacity",
        { p_event_id: eventId, p_new_capacity: patch.max_capacity }
      );
      promotedCount = capRes.promoted_count;
    }

    const metaPatch: Record<string, unknown> = {};
    if (patch.title !== undefined) metaPatch.title = patch.title.trim();
    if (patch.club_name !== undefined) metaPatch.club_name = patch.club_name.trim();
    if (patch.description !== undefined) metaPatch.description = patch.description.trim();
    if (patch.venue !== undefined) metaPatch.venue = patch.venue.trim();
    if (patch.event_time !== undefined) metaPatch.event_time = patch.event_time;
    if (patch.registration_deadline !== undefined)
      metaPatch.registration_deadline = patch.registration_deadline;
    if (patch.team_size_min !== undefined) metaPatch.team_size_min = patch.team_size_min;
    if (patch.team_size_max !== undefined) metaPatch.team_size_max = patch.team_size_max;
    if (patch.status !== undefined) metaPatch.status = patch.status;

    if (Object.keys(metaPatch).length > 0) {
      const { data, error } = await sb
        .from("events")
        .update(metaPatch)
        .eq("id", eventId)
        .select()
        .single();
      if (error) throw parseRpcError(error.message);
      return { event: data as EventRecord, promoted_count: promotedCount };
    }

    const { data, error } = await sb.from("events").select("*").eq("id", eventId).single();
    if (error) throw parseRpcError(error.message);
    return { event: data as EventRecord, promoted_count: promotedCount };
  },

  async registerForEvent(eventId: string, userId: string): Promise<RegisterResult> {
    if (!isSupabaseConfigured()) return localStore.registerForEvent(eventId, userId);

    const sb = getSupabaseAdmin();

    // 1. Explicit pre-check: block duplicate active registration before calling RPC
    const { data: existingActive, error: checkErr } = await sb
      .from("registrations")
      .select("id, status")
      .eq("event_id", eventId)
      .eq("user_id", userId)
      .in("status", ["confirmed", "waitlisted", "checked_in"])
      .limit(1)
      .maybeSingle();

    if (checkErr) {
      console.error("[ClubSync registerForEvent pre-check error]", checkErr);
      throw parseRpcError(checkErr.message);
    }

    if (existingActive) {
      throw new AppError(
        "ALREADY_REGISTERED",
        "You are already registered for this event.",
        409
      );
    }

    // 2. Call atomic PostgreSQL RPC
    const { data, error } = await sb.rpc("register_for_event", {
      p_event_id: eventId,
      p_user_id: userId,
    });

    if (error) {
      console.error("[ClubSync register_for_event RPC error]", error);
      throw parseRpcError(error.message);
    }

    const result = data as RegisterResult | null;
    if (!result?.registration?.id || !result.registration.status) {
      console.error("[ClubSync register_for_event invalid RPC payload]", data);
      throw new AppError(
        "REGISTRATION_FAILED",
        "Registration could not be completed by the database RPC. Ensure the latest supabase/schema.sql has been applied.",
        500
      );
    }

    return result;
  },

  async cancelRegistration(
    eventId: string,
    userId: string,
    isAdmin = false
  ): Promise<CancelResult> {
    if (!isSupabaseConfigured()) return localStore.cancelRegistration(eventId, userId, isAdmin);
    return callRpc<CancelResult>("cancel_registration", {
      p_event_id: eventId,
      p_user_id: userId,
      p_is_admin: isAdmin,
    });
  },

  async createTeam(eventId: string, userId: string, teamName: string) {
    if (!isSupabaseConfigured()) return localStore.createTeam(eventId, userId, teamName);
    return callRpc<{ team: TeamRecord }>("create_team", {
      p_event_id: eventId,
      p_user_id: userId,
      p_team_name: teamName,
    });
  },

  async joinTeamByCode(inviteCode: string, userId: string) {
    if (!isSupabaseConfigured()) return localStore.joinTeamByCode(inviteCode, userId);
    return callRpc<{
      team: TeamRecord;
      event_id: string;
      member_count: number;
      team_size_max: number;
    }>("join_team_by_code", {
      p_invite_code: inviteCode,
      p_user_id: userId,
    });
  },

  async leaveTeam(eventId: string, userId: string): Promise<TeamLeaveResult> {
    if (!isSupabaseConfigured()) return localStore.leaveTeam(eventId, userId);
    return callRpc<TeamLeaveResult>("leave_team", {
      p_event_id: eventId,
      p_user_id: userId,
    });
  },

  async checkInRegistration(
    eventId: string,
    opts: { checkInCode?: string; registrationId?: string }
  ): Promise<CheckInResult> {
    if (!isSupabaseConfigured()) return localStore.checkInRegistration(eventId, opts);
    return callRpc<CheckInResult>("check_in_registration", {
      p_event_id: eventId,
      p_check_in_code: opts.checkInCode ?? null,
      p_registration_id: opts.registrationId ?? null,
    });
  },

  async adminPromoteWaitlisted(registrationId: string) {
    if (!isSupabaseConfigured()) return localStore.adminPromoteWaitlisted(registrationId);
    return callRpc<{
      registration: RegistrationRecord;
      event: EventRecord;
      user_name: string;
    }>("admin_promote_waitlisted", {
      p_registration_id: registrationId,
    });
  },

  async listAnnouncements(eventId: string): Promise<AnnouncementWithAuthor[]> {
    if (!isSupabaseConfigured()) return localStore.listAnnouncements(eventId);
    const detail = await this.getEventDetail(eventId);
    return detail.announcements;
  },

  async postAnnouncement(eventId: string, title: string, message: string, createdBy: string) {
    if (!isSupabaseConfigured()) {
      return localStore.postAnnouncement(eventId, title, message, createdBy);
    }
    return callRpc<{
      announcement: AnnouncementWithAuthor;
      recipients_count: number;
      notifications_created: number;
    }>("post_announcement", {
      p_event_id: eventId,
      p_title: title,
      p_message: message,
      p_created_by: createdBy,
    });
  },

  async listNotificationsForUser(userId: string): Promise<NotificationWithMeta[]> {
    if (!isSupabaseConfigured()) return localStore.listNotificationsForUser(userId);
    const sb = getSupabaseAdmin();
    const [notifRes, eventsRes] = await Promise.all([
      sb
        .from("notifications")
        .select("*")
        .eq("user_id", userId)
        .order("created_at", { ascending: false }),
      sb.from("events").select("id, title"),
    ]);
    if (notifRes.error) throw parseRpcError(notifRes.error.message);
    const evMap = new Map((eventsRes.data ?? []).map((e) => [e.id, e.title]));
    return (notifRes.data ?? []).map((n) => ({
      ...n,
      event_title: n.event_id ? evMap.get(n.event_id) ?? null : null,
    }));
  },

  async listOutboxLogs(): Promise<NotificationWithMeta[]> {
    if (!isSupabaseConfigured()) return localStore.listOutboxLogs();
    const sb = getSupabaseAdmin();
    const [notifRes, eventsRes, usersRes] = await Promise.all([
      sb
        .from("notifications")
        .select("*")
        .eq("channel", "email_simulated")
        .order("created_at", { ascending: false })
        .limit(60),
      sb.from("events").select("id, title"),
      sb.from("users").select("id, name, email"),
    ]);
    if (notifRes.error) throw parseRpcError(notifRes.error.message);
    const evMap = new Map((eventsRes.data ?? []).map((e) => [e.id, e.title]));
    const userMap = new Map((usersRes.data ?? []).map((u) => [u.id, u]));
    return (notifRes.data ?? []).map((n) => ({
      ...n,
      event_title: n.event_id ? evMap.get(n.event_id) ?? null : null,
      user_name: userMap.get(n.user_id)?.name,
      user_email: userMap.get(n.user_id)?.email,
    }));
  },

  async countUnreadNotifications(userId: string): Promise<number> {
    if (!isSupabaseConfigured()) return localStore.countUnreadNotifications(userId);
    const sb = getSupabaseAdmin();
    const { count, error } = await sb
      .from("notifications")
      .select("id", { count: "exact", head: true })
      .eq("user_id", userId)
      .eq("is_read", false)
      .eq("channel", "in_app");
    if (error) return 0;
    return count ?? 0;
  },

  async markNotificationsRead(userId: string, notificationId?: string): Promise<number> {
    if (!isSupabaseConfigured()) return localStore.markNotificationsRead(userId, notificationId);
    const sb = getSupabaseAdmin();
    let query = sb.from("notifications").update({ is_read: true }).eq("user_id", userId);
    if (notificationId) query = query.eq("id", notificationId);
    const { error, data } = await query.select("id");
    if (error) throw parseRpcError(error.message);
    return data?.length ?? 0;
  },

  async simulateRaceCondition(
    eventId: string,
    prepareLastSeat = true
  ): Promise<RaceSimulationResult> {
    // 1. Find 2 unregistered fictional students for this event
    let candidates: User[];
    if (!isSupabaseConfigured()) {
      if (prepareLastSeat) await localStore.prepareLastSeat(eventId);
      candidates = await localStore.findUnregisteredStudents(eventId, 2);
    } else {
      const sb = getSupabaseAdmin();
      if (prepareLastSeat) {
        const { data: ev } = await sb.from("events").select("*").eq("id", eventId).single();
        if (!ev) throw new AppError("EVENT_NOT_FOUND", "Event not found.", 404);
        const deadline =
          new Date(ev.registration_deadline).getTime() <= Date.now()
            ? new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString()
            : ev.registration_deadline;
        await sb
          .from("events")
          .update({
            status: "open",
            registration_deadline: deadline,
            max_capacity: ev.registered_count + 1,
          })
          .eq("id", eventId);
      }
      const [usersRes, regsRes] = await Promise.all([
        sb.from("users").select("*").eq("role", "student"),
        sb.from("registrations").select("user_id, status").eq("event_id", eventId),
      ]);
      const activeIds = new Set(
        (regsRes.data ?? []).filter((r) => r.status !== "cancelled").map((r) => r.user_id)
      );
      candidates = ((usersRes.data ?? []) as User[])
        .filter((u) => !activeIds.has(u.id))
        .slice(0, 2);
    }

    if (candidates.length < 2) {
      throw new AppError(
        "RACE_SIMULATION_NEEDS_USERS",
        "At least 2 unregistered fictional students are needed on this event to run the race test. Remove a registration or reset demo data.",
        409
      );
    }

    const beforeDetail = await this.getEventDetail(eventId);

    // 2. Fire 2 TRULY CONCURRENT registration requests via Promise.all
    const attempts = await Promise.all(
      candidates.map(async (student) => {
        const start = Date.now();
        const startedAt = new Date(start).toISOString();
        try {
          const res = await this.registerForEvent(eventId, student.id);
          const end = Date.now();
          return {
            user_id: student.id,
            user_name: student.name,
            user_roll_no: student.roll_no,
            outcome: res.registration.status as "confirmed" | "waitlisted",
            check_in_code: res.registration.check_in_code,
            waitlist_position: res.waitlist_position,
            started_at: startedAt,
            completed_at: new Date(end).toISOString(),
            latency_ms: end - start,
          };
        } catch (err) {
          const end = Date.now();
          return {
            user_id: student.id,
            user_name: student.name,
            user_roll_no: student.roll_no,
            outcome: "error" as const,
            error_code: err instanceof AppError ? err.code : "ERROR",
            error_message: err instanceof Error ? err.message : "Failed",
            started_at: startedAt,
            completed_at: new Date(end).toISOString(),
            latency_ms: end - start,
          };
        }
      })
    );

    const afterDetail = await this.getEventDetail(eventId);
    const confirmedCount = attempts.filter((a) => a.outcome === "confirmed").length;
    const waitlistedCount = attempts.filter((a) => a.outcome === "waitlisted").length;
    const invariantHeld =
      afterDetail.event.registered_count <= afterDetail.event.max_capacity &&
      !(beforeDetail.event.max_capacity - beforeDetail.event.registered_count === 1 && confirmedCount > 1);

    return {
      event_id: eventId,
      event_title: afterDetail.event.title,
      prepared_last_seat: prepareLastSeat,
      before: {
        registered_count: beforeDetail.event.registered_count,
        max_capacity: beforeDetail.event.max_capacity,
      },
      after: {
        registered_count: afterDetail.event.registered_count,
        max_capacity: afterDetail.event.max_capacity,
        waitlist_count: afterDetail.event.waitlist_count,
      },
      attempts,
      invariant_held: invariantHeld,
      summary:
        confirmedCount === 1 && waitlistedCount === 1
          ? `Lock held! ${attempts.find((a) => a.outcome === "confirmed")?.user_name} claimed the final seat (CONFIRMED) and ${attempts.find((a) => a.outcome === "waitlisted")?.user_name} was atomically placed on WAITLISTED. Seats: ${afterDetail.event.registered_count}/${afterDetail.event.max_capacity}.`
          : `Completed ${confirmedCount} confirmed, ${waitlistedCount} waitlisted. Seats: ${afterDetail.event.registered_count}/${afterDetail.event.max_capacity}.`,
    };
  },

  async resetDemoData() {
    if (!isSupabaseConfigured()) {
      return localStore.resetDemoData();
    }

    const sb = getSupabaseAdmin();
    const snap = createSeedSnapshot();
    const nilUuid = "00000000-0000-0000-0000-000000000000";

    // 1. Clear mutable tables in FK-safe order
    for (const table of [
      "notifications",
      "announcements",
      "registrations",
      "teams",
      "events",
    ] as const) {
      const { error } = await sb.from(table).delete().neq("id", nilUuid);
      if (error) throw parseRpcError(error.message);
    }

    // 2. Ensure baseline fictional users exist with clean names/roll_nos
    const { error: userErr } = await sb
      .from("users")
      .upsert(snap.users, { onConflict: "id" });
    if (userErr) throw parseRpcError(userErr.message);

    // 3. Re-insert baseline demo events, teams, registrations, announcements, notifications
    const { error: evErr } = await sb.from("events").insert(snap.events);
    if (evErr) throw parseRpcError(evErr.message);

    const { error: teamErr } = await sb.from("teams").insert(snap.teams);
    if (teamErr) throw parseRpcError(teamErr.message);

    const { error: regErr } = await sb.from("registrations").insert(snap.registrations);
    if (regErr) throw parseRpcError(regErr.message);

    const { error: annErr } = await sb.from("announcements").insert(snap.announcements);
    if (annErr) throw parseRpcError(annErr.message);

    const { error: notifErr } = await sb.from("notifications").insert(snap.notifications);
    if (notifErr) throw parseRpcError(notifErr.message);

    return {
      reset: true,
      mode: "supabase" as const,
      events_count: snap.events.length,
      users_count: snap.users.length,
      registrations_count: snap.registrations.length,
      summary: `Supabase reset complete: restored ${snap.events.length} events, ${snap.teams.length} teams, ${snap.registrations.length} registrations, and ${snap.announcements.length} announcements.`,
    };
  },

  async sendLoginOtp(rawEmail: string): Promise<{
    email: string;
    expiresInSeconds: number;
    demoOtp: string;
  }> {
    if (!isSupabaseConfigured()) return localStore.sendLoginOtp(rawEmail);

    const email = validateCollegeEmail(rawEmail);
    const sb = getSupabaseAdmin();
    const fifteenMinsAgo = new Date(Date.now() - 15 * 60 * 1000).toISOString();

    const { data: recent, error: fetchErr } = await sb
      .from("login_otps")
      .select("id, used_at, created_at")
      .eq("email", email)
      .gte("created_at", fifteenMinsAgo)
      .order("created_at", { ascending: false });

    if (fetchErr) throw parseRpcError(fetchErr.message);

    if ((recent?.length ?? 0) >= 5) {
      throw new AppError(
        "RATE_LIMITED",
        "Too many OTP requests. Please wait a few minutes and try again.",
        429
      );
    }

    const latest = recent?.[0];
    if (
      latest &&
      !latest.used_at &&
      Date.now() - new Date(latest.created_at).getTime() < 20_000
    ) {
      throw new AppError(
        "RATE_LIMITED",
        "Please wait 20 seconds before requesting another OTP.",
        429
      );
    }

    const code = String(Math.floor(100000 + Math.random() * 900000));
    const expiresAt = new Date(Date.now() + 10 * 60 * 1000).toISOString();

    const { error: insertErr } = await sb.from("login_otps").insert({
      email,
      otp_hash: hashOtp(email, code),
      expires_at: expiresAt,
    });
    if (insertErr) throw parseRpcError(insertErr.message);

    console.log(`[ClubSync OTP Simulated Inbox] To: ${email} | Code: ${code} (valid 10m)`);
    return { email, expiresInSeconds: 600, demoOtp: code };
  },

  async verifyLoginOtp(rawEmail: string, rawOtp: string): Promise<User> {
    if (!isSupabaseConfigured()) return localStore.verifyLoginOtp(rawEmail, rawOtp);

    const email = validateCollegeEmail(rawEmail);
    const otp = rawOtp.trim();
    if (!/^\d{6}$/.test(otp)) {
      throw new AppError("INVALID_OTP", "Enter the 6-digit numeric OTP.", 400);
    }

    const sb = getSupabaseAdmin();
    const nowIso = new Date().toISOString();
    const { data: rows, error: fetchErr } = await sb
      .from("login_otps")
      .select("*")
      .eq("email", email)
      .is("used_at", null)
      .gt("expires_at", nowIso)
      .order("created_at", { ascending: false })
      .limit(1);

    if (fetchErr) throw parseRpcError(fetchErr.message);
    const record = rows?.[0] as
      | { id: string; otp_hash: string; attempts: number }
      | undefined;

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
      await sb
        .from("login_otps")
        .update({ attempts: record.attempts + 1 })
        .eq("id", record.id);
      throw new AppError("INVALID_OTP", "Incorrect 6-digit OTP. Please try again.", 400);
    }

    await sb.from("login_otps").update({ used_at: nowIso }).eq("id", record.id);

    const { data: existingUser } = await sb
      .from("users")
      .select("*")
      .ilike("email", email)
      .maybeSingle();

    if (existingUser) return existingUser as User;

    const profile = deriveStudentProfileFromEmail(email);
    const { data: rollTaken } = await sb
      .from("users")
      .select("id")
      .ilike("roll_no", profile.roll_no)
      .maybeSingle();

    const { data: created, error: createErr } = await sb
      .from("users")
      .insert({
        id: crypto.randomUUID(),
        name: profile.name,
        email,
        roll_no: rollTaken
          ? `${profile.roll_no}-${Math.floor(10 + Math.random() * 90)}`
          : profile.roll_no,
        role: "student",
        gender: null,
        club_affiliation: null,
      })
      .select()
      .single();

    if (createErr) throw parseRpcError(createErr.message);
    return created as User;
  },

  async updateUserProfile(
    userId: string,
    patch: { name: string; gender: UserGender }
  ): Promise<User> {
    if (!isSupabaseConfigured()) return localStore.updateUserProfile(userId, patch);
    const sb = getSupabaseAdmin();
    const { data, error } = await sb
      .from("users")
      .update({ name: patch.name.trim(), gender: patch.gender })
      .eq("id", userId)
      .select()
      .single();
    if (error) throw parseRpcError(error.message);
    return data as User;
  },
};
