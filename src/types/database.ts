export type UserRole = "student" | "club_admin";
export type EventStatus = "open" | "closed";
export type RegistrationStatus = "confirmed" | "waitlisted" | "cancelled" | "checked_in";
export type NotificationChannel = "in_app" | "email_simulated";
export type StorageMode = "supabase" | "local";

export type UserGender = "Male" | "Female" | "Non-binary" | "Prefer not to say";

export interface User {
  id: string;
  name: string;
  email: string;
  roll_no: string;
  role: UserRole;
  gender: UserGender | null;
  club_affiliation: string | null;
  created_at: string;
}

export interface EventRecord {
  id: string;
  title: string;
  club_name: string;
  description: string;
  venue: string;
  event_time: string;
  registration_deadline: string;
  max_capacity: number;
  registered_count: number;
  team_size_min: number;
  team_size_max: number;
  status: EventStatus;
  created_by: string | null;
  created_at: string;
}

export interface TeamRecord {
  id: string;
  event_id: string;
  name: string;
  invite_code: string;
  leader_id: string;
  created_at: string;
}

export interface RegistrationRecord {
  id: string;
  event_id: string;
  user_id: string;
  team_id: string | null;
  status: RegistrationStatus;
  check_in_code: string;
  checked_in_at: string | null;
  created_at: string;
}

export interface AnnouncementRecord {
  id: string;
  event_id: string;
  title: string;
  message: string;
  created_by: string | null;
  created_at: string;
}

export interface NotificationRecord {
  id: string;
  user_id: string;
  event_id: string | null;
  message: string;
  is_read: boolean;
  channel: NotificationChannel;
  created_at: string;
}

export interface TeamMemberView {
  user_id: string;
  name: string;
  roll_no: string;
  email: string;
  status: RegistrationStatus;
  is_leader: boolean;
  joined_at: string;
}

export interface TeamWithMembers extends TeamRecord {
  leader_name: string;
  member_count: number;
  members: TeamMemberView[];
}

export interface RegistrationWithDetails extends RegistrationRecord {
  user_name: string;
  user_email: string;
  user_roll_no: string;
  team_name: string | null;
  waitlist_position: number | null;
}

export interface AnnouncementWithAuthor extends AnnouncementRecord {
  author_name: string;
  event_title?: string;
}

export interface NotificationWithMeta extends NotificationRecord {
  event_title: string | null;
  user_name?: string;
  user_email?: string;
}

export interface EventWithMeta extends EventRecord {
  waitlist_count: number;
  checked_in_count: number;
  team_count: number;
  my_registration: (RegistrationRecord & { waitlist_position: number | null }) | null;
  my_team: TeamWithMembers | null;
}

export interface EventDetailResponse {
  event: EventWithMeta;
  teams: TeamWithMembers[];
  announcements: AnnouncementWithAuthor[];
  registrations?: RegistrationWithDetails[];
}

export interface RegisterResult {
  registration: RegistrationRecord;
  waitlist_position: number | null;
  registered_count: number;
  max_capacity: number;
}

export interface CancelResult {
  cancelled_registration: RegistrationRecord;
  promoted_registration: RegistrationRecord | null;
  promoted_user_name: string | null;
  team_action: {
    action: "left" | "leadership_transferred" | "dissolved";
    team_id: string;
    team_name: string;
    new_leader_id: string | null;
  } | null;
  registered_count: number;
  max_capacity: number;
}

export interface TeamLeaveResult {
  action: "left" | "leadership_transferred" | "dissolved";
  team_id: string;
  team_name: string;
  new_leader_id: string | null;
}

export interface CheckInResult {
  registration: RegistrationRecord;
  user_name: string;
  user_roll_no: string;
}

export interface RaceSimulationResult {
  event_id: string;
  event_title: string;
  prepared_last_seat: boolean;
  before: {
    registered_count: number;
    max_capacity: number;
  };
  after: {
    registered_count: number;
    max_capacity: number;
    waitlist_count: number;
  };
  attempts: Array<{
    user_id: string;
    user_name: string;
    user_roll_no: string;
    outcome: "confirmed" | "waitlisted" | "error";
    check_in_code?: string;
    waitlist_position?: number | null;
    error_code?: string;
    error_message?: string;
    started_at: string;
    completed_at: string;
    latency_ms: number;
  }>;
  invariant_held: boolean;
  summary: string;
}
