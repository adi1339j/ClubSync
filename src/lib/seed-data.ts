import type {
  AnnouncementRecord,
  EventRecord,
  NotificationRecord,
  RegistrationRecord,
  TeamRecord,
  User,
} from "@/types/database";

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;

function offsetIso(msOffset: number): string {
  return new Date(Date.now() + msOffset).toISOString();
}

export interface SeedSnapshot {
  users: User[];
  events: EventRecord[];
  teams: TeamRecord[];
  registrations: RegistrationRecord[];
  announcements: AnnouncementRecord[];
  notifications: NotificationRecord[];
}

export const DEMO_ADMIN_ID = "11111111-1111-4111-8111-111111111101";
export const DEMO_STUDENT_ID = "11111111-1111-4111-8111-111111111103";
export const RACE_DEMO_EVENT_ID = "22222222-2222-4222-8222-222222222203";

export function createSeedSnapshot(): SeedSnapshot {
  const users: User[] = [
    {
      id: "11111111-1111-4111-8111-111111111101",
      name: "Club Organizer",
      email: "organizer@campus.edu",
      roll_no: "DEMO-A01",
      role: "club_admin",
      gender: "Prefer not to say",
      club_affiliation: "Lambda Tech Club",
      created_at: offsetIso(-30 * DAY),
    },
    {
      id: "11111111-1111-4111-8111-111111111102",
      name: "Robotics Lead",
      email: "robotics.lead@campus.edu",
      roll_no: "DEMO-A02",
      role: "club_admin",
      gender: "Prefer not to say",
      club_affiliation: "Robotics & Aero Society",
      created_at: offsetIso(-29 * DAY),
    },
    {
      id: "11111111-1111-4111-8111-111111111103",
      name: "Demo Student",
      email: "demo.student@campus.edu",
      roll_no: "DEMO-S01",
      role: "student",
      gender: "Prefer not to say",
      club_affiliation: null,
      created_at: offsetIso(-20 * DAY),
    },
    {
      id: "11111111-1111-4111-8111-111111111104",
      name: "Kairo Vega",
      email: "kairo.vega@campus.edu",
      roll_no: "DEMO-S02",
      role: "student",
      gender: "Non-binary",
      club_affiliation: null,
      created_at: offsetIso(-19 * DAY),
    },
    {
      id: "11111111-1111-4111-8111-111111111105",
      name: "Niva Solis",
      email: "niva.solis@campus.edu",
      roll_no: "DEMO-S03",
      role: "student",
      gender: "Female",
      club_affiliation: null,
      created_at: offsetIso(-18 * DAY),
    },
    {
      id: "11111111-1111-4111-8111-111111111106",
      name: "Taro Vance",
      email: "taro.vance@campus.edu",
      roll_no: "DEMO-S04",
      role: "student",
      gender: "Male",
      club_affiliation: null,
      created_at: offsetIso(-17 * DAY),
    },
    {
      id: "11111111-1111-4111-8111-111111111107",
      name: "Sample Member 1",
      email: "member1@campus.edu",
      roll_no: "DEMO-S05",
      role: "student",
      gender: "Male",
      club_affiliation: null,
      created_at: offsetIso(-16 * DAY),
    },
    {
      id: "11111111-1111-4111-8111-111111111108",
      name: "Sample Member 2",
      email: "member2@campus.edu",
      roll_no: "DEMO-S06",
      role: "student",
      gender: "Female",
      club_affiliation: null,
      created_at: offsetIso(-15 * DAY),
    },
  ];

  const events: EventRecord[] = [
    {
      id: "22222222-2222-4222-8222-222222222201",
      title: "Lambda Overnight Buildathon",
      club_name: "Lambda Tech Club",
      description:
        "A 24-hour product sprint replacing messy campus workflows with real deployed apps. Mentors, midnight chai, and live demos included.",
      venue: "Academic Block C, Auditorium",
      event_time: offsetIso(5 * DAY),
      registration_deadline: offsetIso(4 * DAY),
      max_capacity: 40,
      registered_count: 3,
      team_size_min: 2,
      team_size_max: 4,
      status: "open",
      created_by: "11111111-1111-4111-8111-111111111101",
      created_at: offsetIso(-4 * DAY),
    },
    {
      id: "22222222-2222-4222-8222-222222222202",
      title: "Autonomous Drone Calibration Lab",
      club_name: "Robotics & Aero Society",
      description:
        "Hands-on PID tuning and flight-controller calibration using quadcopter rigs. Strictly capped due to lab hardware stations. Full waitlist demo event!",
      venue: "Maker Space, Wing B-204",
      event_time: offsetIso(3 * DAY),
      registration_deadline: offsetIso(2 * DAY),
      max_capacity: 3,
      registered_count: 3,
      team_size_min: 1,
      team_size_max: 2,
      status: "open",
      created_by: "11111111-1111-4111-8111-111111111102",
      created_at: offsetIso(-5 * DAY),
    },
    {
      id: "22222222-2222-4222-8222-222222222203",
      title: "Systems Design Fireside & Pizza",
      club_name: "Lambda Tech Club",
      description:
        "Small-group deep dive into PostgreSQL locks, queues, and scaling campus apps 10x. Currently has 1 LAST SEAT OPEN — ideal for testing the Race Condition Simulator.",
      venue: "Lecture Hall 102",
      event_time: offsetIso(2 * DAY),
      registration_deadline: offsetIso(1 * DAY),
      max_capacity: 3,
      registered_count: 2,
      team_size_min: 1,
      team_size_max: 1,
      status: "open",
      created_by: "11111111-1111-4111-8111-111111111101",
      created_at: offsetIso(-3 * DAY),
    },
    {
      id: "22222222-2222-4222-8222-222222222204",
      title: "Campus Design Jam: Redesigning Hostel Life",
      club_name: "Pixel & Craft Design Club",
      description:
        "Collaborate in teams of 2-3 to prototype mobile-first fixes for hostel notice boards, laundry queues, and mess feedback.",
      venue: "Design Studio, Block A-110",
      event_time: offsetIso(7 * DAY),
      registration_deadline: offsetIso(6 * DAY),
      max_capacity: 24,
      registered_count: 2,
      team_size_min: 2,
      team_size_max: 3,
      status: "open",
      created_by: "11111111-1111-4111-8111-111111111101",
      created_at: offsetIso(-2 * DAY),
    },
    {
      id: "22222222-2222-4222-8222-222222222205",
      title: "Acoustic Open Mic Night",
      club_name: "Encore Music Society",
      description:
        "An unplugged evening under the amphitheater lights. Registrations are closed for this edition; check announcements for lineup timings.",
      venue: "Open Air Amphitheater",
      event_time: offsetIso(1 * DAY),
      registration_deadline: offsetIso(-1 * DAY),
      max_capacity: 50,
      registered_count: 1,
      team_size_min: 1,
      team_size_max: 1,
      status: "closed",
      created_by: "11111111-1111-4111-8111-111111111102",
      created_at: offsetIso(-7 * DAY),
    },
  ];

  const teams: TeamRecord[] = [
    {
      id: "33333333-3333-4333-8333-333333333301",
      event_id: "22222222-2222-4222-8222-222222222201",
      name: "ByteBuilders",
      invite_code: "LAMB42",
      leader_id: "11111111-1111-4111-8111-111111111103",
      created_at: offsetIso(-6 * HOUR),
    },
    {
      id: "33333333-3333-4333-8333-333333333302",
      event_id: "22222222-2222-4222-8222-222222222204",
      name: "DesignNinjas",
      invite_code: "PIX88K",
      leader_id: "11111111-1111-4111-8111-111111111104",
      created_at: offsetIso(-5 * HOUR),
    },
  ];

  const registrations: RegistrationRecord[] = [
    // Event 1: Buildathon
    {
      id: "44444444-4444-4444-8444-444444444401",
      event_id: "22222222-2222-4222-8222-222222222201",
      user_id: "11111111-1111-4111-8111-111111111103",
      team_id: "33333333-3333-4333-8333-333333333301",
      status: "confirmed",
      check_in_code: "482910",
      checked_in_at: null,
      created_at: offsetIso(-6 * HOUR),
    },
    {
      id: "44444444-4444-4444-8444-444444444402",
      event_id: "22222222-2222-4222-8222-222222222201",
      user_id: "11111111-1111-4111-8111-111111111104",
      team_id: "33333333-3333-4333-8333-333333333301",
      status: "confirmed",
      check_in_code: "719304",
      checked_in_at: null,
      created_at: offsetIso(-5 * HOUR),
    },
    {
      id: "44444444-4444-4444-8444-444444444403",
      event_id: "22222222-2222-4222-8222-222222222201",
      user_id: "11111111-1111-4111-8111-111111111105",
      team_id: null,
      status: "confirmed",
      check_in_code: "551822",
      checked_in_at: null,
      created_at: offsetIso(-4 * HOUR),
    },
    // Event 2: Drone Lab (FULL 3/3 + 2 waitlisted)
    {
      id: "44444444-4444-4444-8444-444444444404",
      event_id: "22222222-2222-4222-8222-222222222202",
      user_id: "11111111-1111-4111-8111-111111111105",
      team_id: null,
      status: "confirmed",
      check_in_code: "309412",
      checked_in_at: null,
      created_at: offsetIso(-10 * HOUR),
    },
    {
      id: "44444444-4444-4444-8444-444444444405",
      event_id: "22222222-2222-4222-8222-222222222202",
      user_id: "11111111-1111-4111-8111-111111111107",
      team_id: null,
      status: "confirmed",
      check_in_code: "618204",
      checked_in_at: null,
      created_at: offsetIso(-9 * HOUR),
    },
    {
      id: "44444444-4444-4444-8444-444444444406",
      event_id: "22222222-2222-4222-8222-222222222202",
      user_id: "11111111-1111-4111-8111-111111111108",
      team_id: null,
      status: "checked_in",
      check_in_code: "884120",
      checked_in_at: offsetIso(-1 * HOUR),
      created_at: offsetIso(-8 * HOUR),
    },
    {
      id: "44444444-4444-4444-8444-444444444407",
      event_id: "22222222-2222-4222-8222-222222222202",
      user_id: "11111111-1111-4111-8111-111111111106",
      team_id: null,
      status: "waitlisted",
      check_in_code: "224901",
      checked_in_at: null,
      created_at: offsetIso(-7 * HOUR),
    },
    {
      id: "44444444-4444-4444-8444-444444444408",
      event_id: "22222222-2222-4222-8222-222222222202",
      user_id: "11111111-1111-4111-8111-111111111103",
      team_id: null,
      status: "waitlisted",
      check_in_code: "947315",
      checked_in_at: null,
      created_at: offsetIso(-6 * HOUR),
    },
    // Event 3: Fireside (2/3 confirmed — 1 last seat left)
    {
      id: "44444444-4444-4444-8444-444444444409",
      event_id: "22222222-2222-4222-8222-222222222203",
      user_id: "11111111-1111-4111-8111-111111111103",
      team_id: null,
      status: "confirmed",
      check_in_code: "103948",
      checked_in_at: null,
      created_at: offsetIso(-3 * HOUR),
    },
    {
      id: "44444444-4444-4444-8444-444444444410",
      event_id: "22222222-2222-4222-8222-222222222203",
      user_id: "11111111-1111-4111-8111-111111111105",
      team_id: null,
      status: "confirmed",
      check_in_code: "774209",
      checked_in_at: null,
      created_at: offsetIso(-2 * HOUR),
    },
    // Event 4: Design Jam
    {
      id: "44444444-4444-4444-8444-444444444411",
      event_id: "22222222-2222-4222-8222-222222222204",
      user_id: "11111111-1111-4111-8111-111111111104",
      team_id: "33333333-3333-4333-8333-333333333302",
      status: "confirmed",
      check_in_code: "662184",
      checked_in_at: null,
      created_at: offsetIso(-5 * HOUR),
    },
    {
      id: "44444444-4444-4444-8444-444444444412",
      event_id: "22222222-2222-4222-8222-222222222204",
      user_id: "11111111-1111-4111-8111-111111111106",
      team_id: "33333333-3333-4333-8333-333333333302",
      status: "confirmed",
      check_in_code: "319847",
      checked_in_at: null,
      created_at: offsetIso(-4 * HOUR),
    },
    // Event 5: Open Mic (Closed)
    {
      id: "44444444-4444-4444-8444-444444444413",
      event_id: "22222222-2222-4222-8222-222222222205",
      user_id: "11111111-1111-4111-8111-111111111108",
      team_id: null,
      status: "confirmed",
      check_in_code: "502841",
      checked_in_at: null,
      created_at: offsetIso(-2 * DAY),
    },
  ];

  const announcements: AnnouncementRecord[] = [
    {
      id: "55555555-5555-4555-8555-555555555501",
      event_id: "22222222-2222-4222-8222-222222222201",
      title: "Check-in Desk Opens at 5:30 PM",
      message:
        "Bring your laptop charger and your 6-digit ClubSync QR ticket. Doors at Academic Block C Auditorium close at 6:15 PM sharp.",
      created_by: "11111111-1111-4111-8111-111111111101",
      created_at: offsetIso(-3 * HOUR),
    },
    {
      id: "55555555-5555-4555-8555-555555555502",
      event_id: "22222222-2222-4222-8222-222222222202",
      title: "Waitlist Notice: Hardware Lab Capped at 3 Rigs",
      message:
        "If your plans change, please cancel early so waitlisted students get promoted automatically before the safety briefing.",
      created_by: "11111111-1111-4111-8111-111111111102",
      created_at: offsetIso(-2 * HOUR),
    },
    {
      id: "55555555-5555-4555-8555-555555555503",
      event_id: "22222222-2222-4222-8222-222222222205",
      title: "Lineup Order Posted",
      message:
        "Doors open at 6:45 PM at the Open Air Amphitheater. Bring a jacket — it gets chilly after 8 PM!",
      created_by: "11111111-1111-4111-8111-111111111102",
      created_at: offsetIso(-1 * HOUR),
    },
  ];

  const notifications: NotificationRecord[] = [
    {
      id: "66666666-6666-4666-8666-666666666601",
      user_id: "11111111-1111-4111-8111-111111111103",
      event_id: "22222222-2222-4222-8222-222222222201",
      message:
        "[Lambda Overnight Buildathon] Check-in Desk Opens at 5:30 PM: Bring your laptop charger and your 6-digit ClubSync QR ticket.",
      is_read: false,
      channel: "in_app",
      created_at: offsetIso(-3 * HOUR),
    },
    {
      id: "66666666-6666-4666-8666-666666666602",
      user_id: "11111111-1111-4111-8111-111111111103",
      event_id: "22222222-2222-4222-8222-222222222202",
      message:
        'You are #2 on the waitlist for "Autonomous Drone Calibration Lab". We will auto-promote you if a seat opens.',
      is_read: false,
      channel: "in_app",
      created_at: offsetIso(-6 * HOUR),
    },
    {
      id: "66666666-6666-4666-8666-666666666603",
      user_id: "11111111-1111-4111-8111-111111111103",
      event_id: "22222222-2222-4222-8222-222222222201",
      message:
        "[EMAIL -> demo.student@campus.edu] [Lambda Overnight Buildathon] Check-in Desk Opens at 5:30 PM: Bring your laptop charger and your 6-digit ClubSync QR ticket.",
      is_read: true,
      channel: "email_simulated",
      created_at: offsetIso(-3 * HOUR),
    },
    {
      id: "66666666-6666-4666-8666-666666666604",
      user_id: "11111111-1111-4111-8111-111111111106",
      event_id: "22222222-2222-4222-8222-222222222202",
      message:
        'You are #1 on the waitlist for "Autonomous Drone Calibration Lab". You are next in line!',
      is_read: false,
      channel: "in_app",
      created_at: offsetIso(-7 * HOUR),
    },
    {
      id: "66666666-6666-4666-8666-666666666605",
      user_id: "11111111-1111-4111-8111-111111111104",
      event_id: "22222222-2222-4222-8222-222222222201",
      message: 'Team "ByteBuilders" created! Share invite code LAMB42 with teammates.',
      is_read: true,
      channel: "in_app",
      created_at: offsetIso(-5 * HOUR),
    },
  ];

  return { users, events, teams, registrations, announcements, notifications };
}
