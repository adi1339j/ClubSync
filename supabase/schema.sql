-- =============================================================================
-- ClubSync — Beyond the Group Chat (Lambda Hackathon, Focus Area 4)
-- Database Schema & Atomic Concurrency-Safe RPC Functions (PostgreSQL/Supabase)
-- =============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- -----------------------------------------------------------------------------
-- 1. TABLES & CONSTRAINTS
-- -----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  roll_no TEXT NOT NULL UNIQUE,
  role TEXT NOT NULL CHECK (role IN ('student', 'club_admin')) DEFAULT 'student',
  gender TEXT CHECK (gender IN ('Male', 'Female', 'Non-binary', 'Prefer not to say')),
  club_affiliation TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL,
  club_name TEXT NOT NULL,
  description TEXT NOT NULL,
  venue TEXT NOT NULL,
  event_time TIMESTAMPTZ NOT NULL,
  registration_deadline TIMESTAMPTZ NOT NULL,
  max_capacity INT NOT NULL CHECK (max_capacity > 0),
  registered_count INT NOT NULL DEFAULT 0 CHECK (registered_count >= 0 AND registered_count <= max_capacity),
  team_size_min INT NOT NULL DEFAULT 1 CHECK (team_size_min >= 1),
  team_size_max INT NOT NULL DEFAULT 1 CHECK (team_size_max >= team_size_min),
  status TEXT NOT NULL CHECK (status IN ('open', 'closed')) DEFAULT 'open',
  created_by UUID REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS teams (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id UUID NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  invite_code TEXT NOT NULL UNIQUE,
  leader_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (event_id, name)
);

CREATE TABLE IF NOT EXISTS registrations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id UUID NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  team_id UUID REFERENCES teams(id) ON DELETE SET NULL,
  status TEXT NOT NULL CHECK (status IN ('confirmed', 'waitlisted', 'cancelled', 'checked_in')),
  check_in_code TEXT NOT NULL UNIQUE,
  checked_in_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  -- Blocks duplicate registrations even if a user spams the register button
  UNIQUE (event_id, user_id)
);

CREATE TABLE IF NOT EXISTS announcements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id UUID NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  created_by UUID REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  event_id UUID REFERENCES events(id) ON DELETE CASCADE,
  message TEXT NOT NULL,
  is_read BOOLEAN NOT NULL DEFAULT FALSE,
  channel TEXT NOT NULL CHECK (channel IN ('in_app', 'email_simulated')) DEFAULT 'in_app',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS login_otps (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email TEXT NOT NULL,
  otp_hash TEXT NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  used_at TIMESTAMPTZ,
  attempts INT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- -----------------------------------------------------------------------------
-- 2. INDEXES FOR FAST QUERIES & FIFO WAITLIST PROMOTION
-- -----------------------------------------------------------------------------

CREATE INDEX IF NOT EXISTS idx_events_status_time
  ON events (status, event_time ASC);

CREATE UNIQUE INDEX IF NOT EXISTS idx_registrations_active_unique
  ON registrations (event_id, user_id)
  WHERE status IN ('confirmed', 'waitlisted', 'checked_in');

CREATE INDEX IF NOT EXISTS idx_registrations_waitlist_fifo
  ON registrations (event_id, status, created_at ASC);

CREATE INDEX IF NOT EXISTS idx_registrations_user
  ON registrations (user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_registrations_team
  ON registrations (team_id) WHERE team_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_registrations_checkin_code
  ON registrations (check_in_code);

CREATE INDEX IF NOT EXISTS idx_teams_event
  ON teams (event_id);

CREATE INDEX IF NOT EXISTS idx_teams_invite_code
  ON teams (invite_code);

CREATE INDEX IF NOT EXISTS idx_announcements_event
  ON announcements (event_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_notifications_user
  ON notifications (user_id, is_read, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_notifications_channel
  ON notifications (channel, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_login_otps_email_created
  ON login_otps (email, created_at DESC);

-- -----------------------------------------------------------------------------
-- 3. INTERNAL CODE GENERATOR HELPERS
-- -----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION generate_unique_checkin_code()
RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_code TEXT;
  v_exists BOOLEAN;
BEGIN
  LOOP
    v_code := lpad((floor(random() * 900000) + 100000)::int::text, 6, '0');
    SELECT EXISTS (SELECT 1 FROM registrations WHERE check_in_code = v_code) INTO v_exists;
    EXIT WHEN NOT v_exists;
  END LOOP;
  RETURN v_code;
END;
$$;

CREATE OR REPLACE FUNCTION generate_unique_invite_code()
RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_chars TEXT := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  v_code TEXT;
  v_exists BOOLEAN;
  i INT;
BEGIN
  LOOP
    v_code := '';
    FOR i IN 1..6 LOOP
      v_code := v_code || substr(v_chars, (floor(random() * length(v_chars))::int + 1), 1);
    END LOOP;
    SELECT EXISTS (SELECT 1 FROM teams WHERE invite_code = v_code) INTO v_exists;
    EXIT WHEN NOT v_exists;
  END LOOP;
  RETURN v_code;
END;
$$;

-- -----------------------------------------------------------------------------
-- 4. ATOMIC RPC FUNCTIONS (THE MESSY PARTS)
-- -----------------------------------------------------------------------------

-- 4.1 Register for event with row-level lock (prevents last-seat race condition)
CREATE OR REPLACE FUNCTION register_for_event(
  p_event_id UUID,
  p_user_id UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_event events%ROWTYPE;
  v_existing registrations%ROWTYPE;
  v_has_existing BOOLEAN := FALSE;
  v_new_status TEXT;
  v_checkin_code TEXT;
  v_reg registrations%ROWTYPE;
  v_waitlist_pos INT := NULL;
BEGIN
  -- Acquire exclusive row-level lock on the event row.
  -- Any concurrent transaction attempting to register for the same event
  -- will block here until this transaction commits or rolls back.
  SELECT * INTO v_event
  FROM events
  WHERE id = p_event_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'EVENT_NOT_FOUND: Event does not exist';
  END IF;

  IF v_event.status <> 'open' THEN
    RAISE EXCEPTION 'EVENT_CLOSED: Registrations for this event are closed';
  END IF;

  IF now() > v_event.registration_deadline THEN
    RAISE EXCEPTION 'DEADLINE_PASSED: The registration deadline has passed';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM users WHERE id = p_user_id) THEN
    RAISE EXCEPTION 'USER_NOT_FOUND: User account not found';
  END IF;

  -- Check existing registration (enforces 1 active registration per user per event)
  SELECT * INTO v_existing
  FROM registrations
  WHERE event_id = p_event_id AND user_id = p_user_id
  FOR UPDATE;

  v_has_existing := FOUND;

  IF v_has_existing AND v_existing.status IN ('confirmed', 'waitlisted', 'checked_in') THEN
    RAISE EXCEPTION 'ALREADY_REGISTERED: You are already registered for this event.';
  END IF;

  -- Decide confirmed vs waitlisted atomically
  IF v_event.registered_count < v_event.max_capacity THEN
    v_new_status := 'confirmed';
    UPDATE events
    SET registered_count = registered_count + 1
    WHERE id = p_event_id;
  ELSE
    v_new_status := 'waitlisted';
  END IF;

  IF v_has_existing THEN
    -- Reactivate previously cancelled row (never rely on global FOUND after UPDATE events)
    UPDATE registrations
    SET status = v_new_status,
        team_id = NULL,
        checked_in_at = NULL,
        created_at = now()
    WHERE id = v_existing.id
    RETURNING * INTO v_reg;
  ELSE
    v_checkin_code := generate_unique_checkin_code();
    INSERT INTO registrations (event_id, user_id, team_id, status, check_in_code)
    VALUES (p_event_id, p_user_id, NULL, v_new_status, v_checkin_code)
    RETURNING * INTO v_reg;
  END IF;

  IF v_new_status = 'confirmed' THEN
    INSERT INTO notifications (user_id, event_id, message, channel)
    VALUES (
      p_user_id,
      p_event_id,
      format('Seat confirmed for "%s"! Your check-in code is %s.', v_event.title, v_reg.check_in_code),
      'in_app'
    );
  ELSE
    SELECT count(*) INTO v_waitlist_pos
    FROM registrations
    WHERE event_id = p_event_id
      AND status = 'waitlisted'
      AND created_at <= v_reg.created_at;

    INSERT INTO notifications (user_id, event_id, message, channel)
    VALUES (
      p_user_id,
      p_event_id,
      format('You are #%s on the waitlist for "%s". We will auto-promote and notify you if a seat opens.', v_waitlist_pos, v_event.title),
      'in_app'
    );
  END IF;

  RETURN jsonb_build_object(
    'registration', to_jsonb(v_reg),
    'waitlist_position', v_waitlist_pos,
    'registered_count', (SELECT registered_count FROM events WHERE id = p_event_id),
    'max_capacity', v_event.max_capacity
  );
END;
$$;

-- 4.2 Internal helper: leave team cleanly (transfers leadership or dissolves empty team)
CREATE OR REPLACE FUNCTION leave_team(
  p_event_id UUID,
  p_user_id UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_reg registrations%ROWTYPE;
  v_team teams%ROWTYPE;
  v_next_member registrations%ROWTYPE;
  v_remaining INT;
BEGIN
  SELECT * INTO v_reg
  FROM registrations
  WHERE event_id = p_event_id AND user_id = p_user_id
  FOR UPDATE;

  IF NOT FOUND OR v_reg.team_id IS NULL THEN
    RAISE EXCEPTION 'NOT_IN_TEAM: You are not part of a team for this event';
  END IF;

  SELECT * INTO v_team
  FROM teams
  WHERE id = v_reg.team_id
  FOR UPDATE;

  UPDATE registrations
  SET team_id = NULL
  WHERE id = v_reg.id;

  SELECT count(*) INTO v_remaining
  FROM registrations
  WHERE team_id = v_team.id AND status <> 'cancelled';

  IF v_remaining = 0 THEN
    DELETE FROM teams WHERE id = v_team.id;
    RETURN jsonb_build_object(
      'action', 'dissolved',
      'team_id', v_team.id,
      'team_name', v_team.name,
      'new_leader_id', NULL
    );
  END IF;

  IF v_team.leader_id = p_user_id THEN
    SELECT * INTO v_next_member
    FROM registrations
    WHERE team_id = v_team.id AND status <> 'cancelled'
    ORDER BY created_at ASC
    LIMIT 1
    FOR UPDATE;

    UPDATE teams
    SET leader_id = v_next_member.user_id
    WHERE id = v_team.id;

    INSERT INTO notifications (user_id, event_id, message, channel)
    VALUES (
      v_next_member.user_id,
      p_event_id,
      format('The previous leader left team "%s". You are now the team leader.', v_team.name),
      'in_app'
    );

    RETURN jsonb_build_object(
      'action', 'leadership_transferred',
      'team_id', v_team.id,
      'team_name', v_team.name,
      'new_leader_id', v_next_member.user_id
    );
  END IF;

  RETURN jsonb_build_object(
    'action', 'left',
    'team_id', v_team.id,
    'team_name', v_team.name,
    'new_leader_id', v_team.leader_id
  );
END;
$$;

-- 4.3 Cancel registration with automatic FIFO waitlist promotion
CREATE OR REPLACE FUNCTION cancel_registration(
  p_event_id UUID,
  p_user_id UUID,
  p_is_admin BOOLEAN DEFAULT FALSE
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_event events%ROWTYPE;
  v_reg registrations%ROWTYPE;
  v_was_seat_holder BOOLEAN;
  v_team_result JSONB := NULL;
  v_promoted registrations%ROWTYPE;
  v_promoted_user users%ROWTYPE;
BEGIN
  SELECT * INTO v_event
  FROM events
  WHERE id = p_event_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'EVENT_NOT_FOUND: Event does not exist';
  END IF;

  SELECT * INTO v_reg
  FROM registrations
  WHERE event_id = p_event_id AND user_id = p_user_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'REGISTRATION_NOT_FOUND: Registration not found';
  END IF;

  IF v_reg.status = 'cancelled' THEN
    RAISE EXCEPTION 'ALREADY_CANCELLED: This registration is already cancelled';
  END IF;

  IF v_reg.status = 'checked_in' AND NOT p_is_admin THEN
    RAISE EXCEPTION 'CANNOT_CANCEL_CHECKED_IN: Checked-in registrations can only be removed by a club admin';
  END IF;

  -- Leave team cleanly if assigned
  IF v_reg.team_id IS NOT NULL THEN
    v_team_result := leave_team(p_event_id, p_user_id);
  END IF;

  v_was_seat_holder := v_reg.status IN ('confirmed', 'checked_in');

  UPDATE registrations
  SET status = 'cancelled',
      team_id = NULL,
      checked_in_at = NULL
  WHERE id = v_reg.id
  RETURNING * INTO v_reg;

  IF v_was_seat_holder THEN
    -- Look for oldest waitlisted registration (FIFO)
    SELECT * INTO v_promoted
    FROM registrations
    WHERE event_id = p_event_id AND status = 'waitlisted'
    ORDER BY created_at ASC
    LIMIT 1
    FOR UPDATE;

    IF FOUND THEN
      UPDATE registrations
      SET status = 'confirmed'
      WHERE id = v_promoted.id
      RETURNING * INTO v_promoted;

      SELECT * INTO v_promoted_user FROM users WHERE id = v_promoted.user_id;

      -- Dual-channel alert so users who don't check the app still get reached
      INSERT INTO notifications (user_id, event_id, message, channel)
      VALUES
        (
          v_promoted.user_id,
          p_event_id,
          format('Good news! A seat opened up and you have been auto-promoted from the waitlist to CONFIRMED for "%s". Your check-in code is %s.', v_event.title, v_promoted.check_in_code),
          'in_app'
        ),
        (
          v_promoted.user_id,
          p_event_id,
          format('[EMAIL -> %s] Waitlist Promotion: Your seat for "%s" is now CONFIRMED. Check-in code: %s.', v_promoted_user.email, v_event.title, v_promoted.check_in_code),
          'email_simulated'
        );

      RETURN jsonb_build_object(
        'cancelled_registration', to_jsonb(v_reg),
        'promoted_registration', to_jsonb(v_promoted),
        'promoted_user_name', v_promoted_user.name,
        'team_action', v_team_result,
        'registered_count', v_event.registered_count,
        'max_capacity', v_event.max_capacity
      );
    ELSE
      UPDATE events
      SET registered_count = GREATEST(0, registered_count - 1)
      WHERE id = p_event_id;
    END IF;
  END IF;

  RETURN jsonb_build_object(
    'cancelled_registration', to_jsonb(v_reg),
    'promoted_registration', NULL,
    'promoted_user_name', NULL,
    'team_action', v_team_result,
    'registered_count', (SELECT registered_count FROM events WHERE id = p_event_id),
    'max_capacity', v_event.max_capacity
  );
END;
$$;

-- 4.4 Create a team for an event (generates unique 6-character invite code)
CREATE OR REPLACE FUNCTION create_team(
  p_event_id UUID,
  p_user_id UUID,
  p_team_name TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_event events%ROWTYPE;
  v_reg registrations%ROWTYPE;
  v_trimmed_name TEXT;
  v_invite_code TEXT;
  v_team teams%ROWTYPE;
BEGIN
  v_trimmed_name := btrim(p_team_name);
  IF length(v_trimmed_name) < 2 OR length(v_trimmed_name) > 40 THEN
    RAISE EXCEPTION 'INVALID_TEAM_NAME: Team name must be between 2 and 40 characters';
  END IF;

  SELECT * INTO v_event
  FROM events
  WHERE id = p_event_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'EVENT_NOT_FOUND: Event does not exist';
  END IF;

  IF v_event.team_size_max <= 1 THEN
    RAISE EXCEPTION 'SOLO_EVENT: Teams are not enabled for this solo event';
  END IF;

  SELECT * INTO v_reg
  FROM registrations
  WHERE event_id = p_event_id AND user_id = p_user_id
  FOR UPDATE;

  IF NOT FOUND OR v_reg.status = 'cancelled' THEN
    RAISE EXCEPTION 'MUST_REGISTER_FIRST: Register for this event before creating a team';
  END IF;

  IF v_reg.team_id IS NOT NULL THEN
    RAISE EXCEPTION 'ALREADY_IN_TEAM: You already belong to a team in this event. Leave it first.';
  END IF;

  IF EXISTS (
    SELECT 1 FROM teams
    WHERE event_id = p_event_id AND lower(name) = lower(v_trimmed_name)
  ) THEN
    RAISE EXCEPTION 'TEAM_NAME_TAKEN: A team with that name already exists for this event';
  END IF;

  v_invite_code := generate_unique_invite_code();

  INSERT INTO teams (event_id, name, invite_code, leader_id)
  VALUES (p_event_id, v_trimmed_name, v_invite_code, p_user_id)
  RETURNING * INTO v_team;

  UPDATE registrations
  SET team_id = v_team.id
  WHERE id = v_reg.id;

  INSERT INTO notifications (user_id, event_id, message, channel)
  VALUES (
    p_user_id,
    p_event_id,
    format('Team "%s" created for "%s". Share invite code %s with your teammates.', v_team.name, v_event.title, v_team.invite_code),
    'in_app'
  );

  RETURN jsonb_build_object(
    'team', to_jsonb(v_team)
  );
END;
$$;

-- 4.5 Join an existing team via 6-character invite code
CREATE OR REPLACE FUNCTION join_team_by_code(
  p_invite_code TEXT,
  p_user_id UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_code TEXT;
  v_team teams%ROWTYPE;
  v_event events%ROWTYPE;
  v_reg registrations%ROWTYPE;
  v_user users%ROWTYPE;
  v_member_count INT;
BEGIN
  v_code := upper(btrim(p_invite_code));

  SELECT * INTO v_team
  FROM teams
  WHERE invite_code = v_code
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'INVALID_INVITE_CODE: No team found with invite code "%"', v_code;
  END IF;

  SELECT * INTO v_event
  FROM events
  WHERE id = v_team.event_id
  FOR UPDATE;

  SELECT * INTO v_reg
  FROM registrations
  WHERE event_id = v_team.event_id AND user_id = p_user_id
  FOR UPDATE;

  IF NOT FOUND OR v_reg.status = 'cancelled' THEN
    RAISE EXCEPTION 'MUST_REGISTER_FIRST: Register for "%s" before joining team "%s"', v_event.title, v_team.name;
  END IF;

  IF v_reg.team_id = v_team.id THEN
    RAISE EXCEPTION 'ALREADY_IN_TEAM: You are already a member of team "%"', v_team.name;
  END IF;

  IF v_reg.team_id IS NOT NULL THEN
    RAISE EXCEPTION 'ALREADY_IN_TEAM: You already belong to another team in this event. Leave it first.';
  END IF;

  SELECT count(*) INTO v_member_count
  FROM registrations
  WHERE team_id = v_team.id AND status <> 'cancelled';

  IF v_member_count >= v_event.team_size_max THEN
    RAISE EXCEPTION 'TEAM_FULL: Team "%" is already at max size (% / %)', v_team.name, v_member_count, v_event.team_size_max;
  END IF;

  UPDATE registrations
  SET team_id = v_team.id
  WHERE id = v_reg.id;

  SELECT * INTO v_user FROM users WHERE id = p_user_id;

  INSERT INTO notifications (user_id, event_id, message, channel)
  VALUES (
    v_team.leader_id,
    v_team.event_id,
    format('%s (%s) joined your team "%s".', v_user.name, v_user.roll_no, v_team.name),
    'in_app'
  );

  RETURN jsonb_build_object(
    'team', to_jsonb(v_team),
    'event_id', v_team.event_id,
    'member_count', v_member_count + 1,
    'team_size_max', v_event.team_size_max
  );
END;
$$;

-- 4.6 Check in a participant by 6-digit code or registration_id (blocks double check-in)
CREATE OR REPLACE FUNCTION check_in_registration(
  p_event_id UUID,
  p_check_in_code TEXT DEFAULT NULL,
  p_registration_id UUID DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_event events%ROWTYPE;
  v_reg registrations%ROWTYPE;
  v_user users%ROWTYPE;
BEGIN
  SELECT * INTO v_event FROM events WHERE id = p_event_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'EVENT_NOT_FOUND: Event does not exist';
  END IF;

  IF p_registration_id IS NOT NULL THEN
    SELECT * INTO v_reg
    FROM registrations
    WHERE id = p_registration_id AND event_id = p_event_id
    FOR UPDATE;
  ELSIF p_check_in_code IS NOT NULL THEN
    SELECT * INTO v_reg
    FROM registrations
    WHERE check_in_code = btrim(p_check_in_code) AND event_id = p_event_id
    FOR UPDATE;
  ELSE
    RAISE EXCEPTION 'INVALID_CODE: Provide a 6-digit check-in code or registration ID';
  END IF;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'INVALID_CODE: No registration matches that check-in code for this event';
  END IF;

  IF v_reg.status = 'checked_in' THEN
    RAISE EXCEPTION 'ALREADY_CHECKED_IN: Already checked in at %', to_char(v_reg.checked_in_at, 'HH24:MI, DD Mon');
  END IF;

  IF v_reg.status = 'waitlisted' THEN
    RAISE EXCEPTION 'WAITLISTED_CANNOT_CHECK_IN: This student is still waitlisted and does not hold a confirmed seat';
  END IF;

  IF v_reg.status = 'cancelled' THEN
    RAISE EXCEPTION 'CANCELLED_CANNOT_CHECK_IN: This registration was cancelled and cannot be checked in';
  END IF;

  UPDATE registrations
  SET status = 'checked_in',
      checked_in_at = now()
  WHERE id = v_reg.id
  RETURNING * INTO v_reg;

  SELECT * INTO v_user FROM users WHERE id = v_reg.user_id;

  INSERT INTO notifications (user_id, event_id, message, channel)
  VALUES (
    v_reg.user_id,
    p_event_id,
    format('You are checked in for "%s"! Enjoy the event.', v_event.title),
    'in_app'
  );

  RETURN jsonb_build_object(
    'registration', to_jsonb(v_reg),
    'user_name', v_user.name,
    'user_roll_no', v_user.roll_no
  );
END;
$$;

-- 4.7 Admin override: increase capacity and auto-promote oldest waitlisted students
CREATE OR REPLACE FUNCTION admin_update_capacity(
  p_event_id UUID,
  p_new_capacity INT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_event events%ROWTYPE;
  v_slots INT;
  v_promoted_count INT := 0;
  v_rec RECORD;
BEGIN
  IF p_new_capacity <= 0 THEN
    RAISE EXCEPTION 'INVALID_CAPACITY: Capacity must be greater than zero';
  END IF;

  SELECT * INTO v_event
  FROM events
  WHERE id = p_event_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'EVENT_NOT_FOUND: Event does not exist';
  END IF;

  IF p_new_capacity < v_event.registered_count THEN
    RAISE EXCEPTION 'CAPACITY_BELOW_CONFIRMED: Cannot reduce capacity below current confirmed seats (%)', v_event.registered_count;
  END IF;

  UPDATE events
  SET max_capacity = p_new_capacity
  WHERE id = p_event_id;

  v_slots := p_new_capacity - v_event.registered_count;

  IF v_slots > 0 THEN
    FOR v_rec IN
      SELECT r.id, r.user_id, r.check_in_code, u.email
      FROM registrations r
      JOIN users u ON u.id = r.user_id
      WHERE r.event_id = p_event_id AND r.status = 'waitlisted'
      ORDER BY r.created_at ASC
      LIMIT v_slots
      FOR UPDATE OF r
    LOOP
      UPDATE registrations SET status = 'confirmed' WHERE id = v_rec.id;
      v_promoted_count := v_promoted_count + 1;

      INSERT INTO notifications (user_id, event_id, message, channel)
      VALUES
        (
          v_rec.user_id,
          p_event_id,
          format('Capacity increased for "%s"! You have been auto-promoted from the waitlist to CONFIRMED (code: %s).', v_event.title, v_rec.check_in_code),
          'in_app'
        ),
        (
          v_rec.user_id,
          p_event_id,
          format('[EMAIL -> %s] Seat Confirmed: "%s" expanded capacity and promoted you from the waitlist. Code: %s.', v_rec.email, v_event.title, v_rec.check_in_code),
          'email_simulated'
        );
    END LOOP;

    IF v_promoted_count > 0 THEN
      UPDATE events
      SET registered_count = registered_count + v_promoted_count
      WHERE id = p_event_id;
    END IF;
  END IF;

  RETURN jsonb_build_object(
    'event', to_jsonb((SELECT e FROM events e WHERE e.id = p_event_id)),
    'promoted_count', v_promoted_count
  );
END;
$$;

-- 4.8 Admin override: manually promote a specific waitlisted student
CREATE OR REPLACE FUNCTION admin_promote_waitlisted(
  p_registration_id UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_reg registrations%ROWTYPE;
  v_event events%ROWTYPE;
  v_user users%ROWTYPE;
BEGIN
  SELECT * INTO v_reg
  FROM registrations
  WHERE id = p_registration_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'REGISTRATION_NOT_FOUND: Registration not found';
  END IF;

  SELECT * INTO v_event
  FROM events
  WHERE id = v_reg.event_id
  FOR UPDATE;

  IF v_reg.status <> 'waitlisted' THEN
    RAISE EXCEPTION 'NOT_WAITLISTED: Only waitlisted registrations can be promoted (current: %)', v_reg.status;
  END IF;

  -- If the event is full, expand max_capacity by 1 as an explicit admin override
  IF v_event.registered_count >= v_event.max_capacity THEN
    UPDATE events
    SET max_capacity = max_capacity + 1,
        registered_count = registered_count + 1
    WHERE id = v_event.id;
  ELSE
    UPDATE events
    SET registered_count = registered_count + 1
    WHERE id = v_event.id;
  END IF;

  UPDATE registrations
  SET status = 'confirmed'
  WHERE id = v_reg.id
  RETURNING * INTO v_reg;

  SELECT * INTO v_user FROM users WHERE id = v_reg.user_id;

  INSERT INTO notifications (user_id, event_id, message, channel)
  VALUES
    (
      v_reg.user_id,
      v_event.id,
      format('An admin manually promoted you from the waitlist to CONFIRMED for "%s"! Check-in code: %s.', v_event.title, v_reg.check_in_code),
      'in_app'
    ),
    (
      v_reg.user_id,
      v_event.id,
      format('[EMAIL -> %s] Admin Override Promotion: You are now CONFIRMED for "%s". Check-in code: %s.', v_user.email, v_event.title, v_reg.check_in_code),
      'email_simulated'
    );

  RETURN jsonb_build_object(
    'registration', to_jsonb(v_reg),
    'event', to_jsonb((SELECT e FROM events e WHERE e.id = v_event.id)),
    'user_name', v_user.name
  );
END;
$$;

-- 4.9 Post announcement and fan out in_app + email_simulated alerts
CREATE OR REPLACE FUNCTION post_announcement(
  p_event_id UUID,
  p_title TEXT,
  p_message TEXT,
  p_created_by UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_event events%ROWTYPE;
  v_announcement announcements%ROWTYPE;
  v_rec RECORD;
  v_notified INT := 0;
BEGIN
  SELECT * INTO v_event FROM events WHERE id = p_event_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'EVENT_NOT_FOUND: Event does not exist';
  END IF;

  INSERT INTO announcements (event_id, title, message, created_by)
  VALUES (p_event_id, btrim(p_title), btrim(p_message), p_created_by)
  RETURNING * INTO v_announcement;

  FOR v_rec IN
    SELECT DISTINCT r.user_id, u.email
    FROM registrations r
    JOIN users u ON u.id = r.user_id
    WHERE r.event_id = p_event_id
      AND r.status IN ('confirmed', 'waitlisted', 'checked_in')
  LOOP
    INSERT INTO notifications (user_id, event_id, message, channel)
    VALUES
      (
        v_rec.user_id,
        p_event_id,
        format('[%s] %s: %s', v_event.title, btrim(p_title), btrim(p_message)),
        'in_app'
      ),
      (
        v_rec.user_id,
        p_event_id,
        format('[EMAIL -> %s] [%s] %s: %s', v_rec.email, v_event.title, btrim(p_title), btrim(p_message)),
        'email_simulated'
      );
    v_notified := v_notified + 1;
  END LOOP;

  RETURN jsonb_build_object(
    'announcement', to_jsonb(v_announcement),
    'recipients_count', v_notified,
    'notifications_created', v_notified * 2
  );
END;
$$;

-- -----------------------------------------------------------------------------
-- 5. ROW LEVEL SECURITY (RLS)
-- Server-side Next.js API routes use SUPABASE_SERVICE_ROLE_KEY (bypasses RLS)
-- while enforcing signed session cookies and role checks in application code.
-- Public anon reads are restricted to non-PII event/announcement discovery.
-- -----------------------------------------------------------------------------

ALTER TABLE users ENABLE ROW LEVEL SECURITY;
ALTER TABLE events ENABLE ROW LEVEL SECURITY;
ALTER TABLE teams ENABLE ROW LEVEL SECURITY;
ALTER TABLE registrations ENABLE ROW LEVEL SECURITY;
ALTER TABLE announcements ENABLE ROW LEVEL SECURITY;
ALTER TABLE notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE login_otps ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public read events" ON events;
CREATE POLICY "Public read events" ON events FOR SELECT USING (true);

DROP POLICY IF EXISTS "Public read announcements" ON announcements;
CREATE POLICY "Public read announcements" ON announcements FOR SELECT USING (true);
