-- =============================================================================
-- ClubSync — Seed Data (100% Fictional Campus Demo Accounts & Events)
-- Safe to run repeatedly (idempotent via ON CONFLICT DO NOTHING)
-- =============================================================================

-- 1. Fictional Users (2 Club Admins, 6 Students)
INSERT INTO users (id, name, email, roll_no, role, gender, club_affiliation) VALUES
  ('11111111-1111-4111-8111-111111111101', 'Club Organizer',   'organizer@campus.edu',      'DEMO-A01', 'club_admin', 'Prefer not to say', 'Lambda Tech Club'),
  ('11111111-1111-4111-8111-111111111102', 'Robotics Lead',    'robotics.lead@campus.edu',  'DEMO-A02', 'club_admin', 'Prefer not to say', 'Robotics & Aero Society'),
  ('11111111-1111-4111-8111-111111111103', 'Demo Student',     'demo.student@campus.edu',   'DEMO-S01', 'student',    'Prefer not to say', NULL),
  ('11111111-1111-4111-8111-111111111104', 'Kairo Vega',       'kairo.vega@campus.edu',     'DEMO-S02', 'student',    'Non-binary',        NULL),
  ('11111111-1111-4111-8111-111111111105', 'Niva Solis',       'niva.solis@campus.edu',     'DEMO-S03', 'student',    'Female',            NULL),
  ('11111111-1111-4111-8111-111111111106', 'Taro Vance',       'taro.vance@campus.edu',     'DEMO-S04', 'student',    'Male',              NULL),
  ('11111111-1111-4111-8111-111111111107', 'Sample Member 1',  'member1@campus.edu',        'DEMO-S05', 'student',    'Male',              NULL),
  ('11111111-1111-4111-8111-111111111108', 'Sample Member 2',  'member2@campus.edu',        'DEMO-S06', 'student',    'Female',            NULL)
ON CONFLICT (id) DO NOTHING;

-- 2. Five Realistic Campus Events
INSERT INTO events (
  id, title, club_name, description, venue, event_time, registration_deadline,
  max_capacity, registered_count, team_size_min, team_size_max, status, created_by
) VALUES
  (
    '22222222-2222-4222-8222-222222222201',
    'Lambda Overnight Buildathon',
    'Lambda Tech Club',
    'A 24-hour product sprint replacing messy campus workflows with real deployed apps. Mentors, midnight chai, and live demos included.',
    'Academic Block C, Auditorium',
    now() + interval '5 days',
    now() + interval '4 days',
    40, 3, 2, 4, 'open',
    '11111111-1111-4111-8111-111111111101'
  ),
  (
    '22222222-2222-4222-8222-222222222202',
    'Autonomous Drone Calibration Lab',
    'Robotics & Aero Society',
    'Hands-on PID tuning and flight-controller calibration using quadcopter rigs. Strictly capped due to lab hardware stations. Full waitlist demo event!',
    'Maker Space, Wing B-204',
    now() + interval '3 days',
    now() + interval '2 days',
    3, 3, 1, 2, 'open',
    '11111111-1111-4111-8111-111111111102'
  ),
  (
    '22222222-2222-4222-8222-222222222203',
    'Systems Design Fireside & Pizza',
    'Lambda Tech Club',
    'Small-group deep dive into PostgreSQL locks, queues, and scaling campus apps 10x. Currently has 1 LAST SEAT OPEN — ideal for testing the Race Condition Simulator.',
    'Lecture Hall 102',
    now() + interval '2 days',
    now() + interval '1 day',
    3, 2, 1, 1, 'open',
    '11111111-1111-4111-8111-111111111101'
  ),
  (
    '22222222-2222-4222-8222-222222222204',
    'Campus Design Jam: Redesigning Hostel Life',
    'Pixel & Craft Design Club',
    'Collaborate in teams of 2-3 to prototype mobile-first fixes for hostel notice boards, laundry queues, and mess feedback.',
    'Design Studio, Block A-110',
    now() + interval '7 days',
    now() + interval '6 days',
    24, 2, 2, 3, 'open',
    '11111111-1111-4111-8111-111111111101'
  ),
  (
    '22222222-2222-4222-8222-222222222205',
    'Acoustic Open Mic Night',
    'Encore Music Society',
    'An unplugged evening under the amphitheater lights. Registrations are closed for this edition; check announcements for lineup timings.',
    'Open Air Amphitheater',
    now() + interval '1 day',
    now() - interval '1 day',
    50, 1, 1, 1, 'closed',
    '11111111-1111-4111-8111-111111111102'
  )
ON CONFLICT (id) DO NOTHING;

-- 3. Sample Teams
INSERT INTO teams (id, event_id, name, invite_code, leader_id) VALUES
  ('33333333-3333-4333-8333-333333333301', '22222222-2222-4222-8222-222222222201', 'ByteBuilders', 'LAMB42', '11111111-1111-4111-8111-111111111103'),
  ('33333333-3333-4333-8333-333333333302', '22222222-2222-4222-8222-222222222204', 'DesignNinjas', 'PIX88K', '11111111-1111-4111-8111-111111111104')
ON CONFLICT (id) DO NOTHING;

-- 4. Sample Registrations
INSERT INTO registrations (id, event_id, user_id, team_id, status, check_in_code, checked_in_at, created_at) VALUES
  -- Event 1: Lambda Overnight Buildathon (3 confirmed, Demo Student + Kairo in ByteBuilders, Niva solo looking for team)
  ('44444444-4444-4444-8444-444444444401', '22222222-2222-4222-8222-222222222201', '11111111-1111-4111-8111-111111111103', '33333333-3333-4333-8333-333333333301', 'confirmed',  '482910', NULL, now() - interval '6 hours'),
  ('44444444-4444-4444-8444-444444444402', '22222222-2222-4222-8222-222222222201', '11111111-1111-4111-8111-111111111104', '33333333-3333-4333-8333-333333333301', 'confirmed',  '719304', NULL, now() - interval '5 hours'),
  ('44444444-4444-4444-8444-444444444403', '22222222-2222-4222-8222-222222222201', '11111111-1111-4111-8111-111111111105', NULL,                                   'confirmed',  '551822', NULL, now() - interval '4 hours'),

  -- Event 2: Autonomous Drone Calibration Lab (FULL 3/3 + 2 waitlisted: Taro #1, Demo Student #2)
  ('44444444-4444-4444-8444-444444444404', '22222222-2222-4222-8222-222222222202', '11111111-1111-4111-8111-111111111105', NULL, 'confirmed',  '309412', NULL, now() - interval '10 hours'),
  ('44444444-4444-4444-8444-444444444405', '22222222-2222-4222-8222-222222222202', '11111111-1111-4111-8111-111111111107', NULL, 'confirmed',  '618204', NULL, now() - interval '9 hours'),
  ('44444444-4444-4444-8444-444444444406', '22222222-2222-4222-8222-222222222202', '11111111-1111-4111-8111-111111111108', NULL, 'checked_in', '884120', now() - interval '1 hour', now() - interval '8 hours'),
  ('44444444-4444-4444-8444-444444444407', '22222222-2222-4222-8222-222222222202', '11111111-1111-4111-8111-111111111106', NULL, 'waitlisted', '224901', NULL, now() - interval '7 hours'),
  ('44444444-4444-4444-8444-444444444408', '22222222-2222-4222-8222-222222222202', '11111111-1111-4111-8111-111111111103', NULL, 'waitlisted', '947315', NULL, now() - interval '6 hours'),

  -- Event 3: Systems Design Fireside & Pizza (2/3 confirmed — 1 LAST SEAT LEFT for Sample Member 1 vs Sample Member 2 race)
  ('44444444-4444-4444-8444-444444444409', '22222222-2222-4222-8222-222222222203', '11111111-1111-4111-8111-111111111103', NULL, 'confirmed',  '103948', NULL, now() - interval '3 hours'),
  ('44444444-4444-4444-8444-444444444410', '22222222-2222-4222-8222-222222222203', '11111111-1111-4111-8111-111111111105', NULL, 'confirmed',  '774209', NULL, now() - interval '2 hours'),

  -- Event 4: Campus Design Jam (2/24 confirmed in DesignNinjas, Demo Student unregistered so they can register & join PIX88K)
  ('44444444-4444-4444-8444-444444444411', '22222222-2222-4222-8222-222222222204', '11111111-1111-4111-8111-111111111104', '33333333-3333-4333-8333-333333333302', 'confirmed',  '662184', NULL, now() - interval '5 hours'),
  ('44444444-4444-4444-8444-444444444412', '22222222-2222-4222-8222-222222222204', '11111111-1111-4111-8111-111111111106', '33333333-3333-4333-8333-333333333302', 'confirmed',  '319847', NULL, now() - interval '4 hours'),

  -- Event 5: Acoustic Open Mic Night (Closed)
  ('44444444-4444-4444-8444-444444444413', '22222222-2222-4222-8222-222222222205', '11111111-1111-4111-8111-111111111108', NULL, 'confirmed',  '502841', NULL, now() - interval '2 days')
ON CONFLICT (id) DO NOTHING;

-- 5. Seeded Announcements
INSERT INTO announcements (id, event_id, title, message, created_by, created_at) VALUES
  (
    '55555555-5555-4555-8555-555555555501',
    '22222222-2222-4222-8222-222222222201',
    'Check-in Desk Opens at 5:30 PM',
    'Bring your laptop charger and your 6-digit ClubSync QR ticket. Doors at Academic Block C Auditorium close at 6:15 PM sharp.',
    '11111111-1111-4111-8111-111111111101',
    now() - interval '3 hours'
  ),
  (
    '55555555-5555-4555-8555-555555555502',
    '22222222-2222-4222-8222-222222222202',
    'Waitlist Notice: Hardware Lab Capped at 3 Rigs',
    'If your plans change, please cancel early so waitlisted students get promoted automatically before the safety briefing.',
    '11111111-1111-4111-8111-111111111102',
    now() - interval '2 hours'
  ),
  (
    '55555555-5555-4555-8555-555555555503',
    '22222222-2222-4222-8222-222222222205',
    'Lineup Order Posted',
    'Doors open at 6:45 PM at the Open Air Amphitheater. Bring a jacket — it gets chilly after 8 PM!',
    '11111111-1111-4111-8111-111111111102',
    now() - interval '1 hour'
  )
ON CONFLICT (id) DO NOTHING;

-- 6. Seeded Notifications (in_app + email_simulated)
INSERT INTO notifications (id, user_id, event_id, message, is_read, channel, created_at) VALUES
  ('66666666-6666-4666-8666-666666666601', '11111111-1111-4111-8111-111111111103', '22222222-2222-4222-8222-222222222201', '[Lambda Overnight Buildathon] Check-in Desk Opens at 5:30 PM: Bring your laptop charger and your 6-digit ClubSync QR ticket.', FALSE, 'in_app', now() - interval '3 hours'),
  ('66666666-6666-4666-8666-666666666602', '11111111-1111-4111-8111-111111111103', '22222222-2222-4222-8222-222222222202', 'You are #2 on the waitlist for "Autonomous Drone Calibration Lab". We will auto-promote you if a seat opens.', FALSE, 'in_app', now() - interval '6 hours'),
  ('66666666-6666-4666-8666-666666666603', '11111111-1111-4111-8111-111111111103', '22222222-2222-4222-8222-222222222201', '[EMAIL -> demo.student@campus.edu] [Lambda Overnight Buildathon] Check-in Desk Opens at 5:30 PM: Bring your laptop charger and your 6-digit ClubSync QR ticket.', TRUE, 'email_simulated', now() - interval '3 hours'),
  ('66666666-6666-4666-8666-666666666604', '11111111-1111-4111-8111-111111111106', '22222222-2222-4222-8222-222222222202', 'You are #1 on the waitlist for "Autonomous Drone Calibration Lab". You are next in line!', FALSE, 'in_app', now() - interval '7 hours'),
  ('66666666-6666-4666-8666-666666666605', '11111111-1111-4111-8111-111111111104', '22222222-2222-4222-8222-222222222201', 'Team "ByteBuilders" created! Share invite code LAMB42 with teammates.', TRUE, 'in_app', now() - interval '5 hours')
ON CONFLICT (id) DO NOTHING;
