# ClubSync — Beyond the Group Chat

**Lambda Hackathon Submission · Theme: "Beyond the Group Chat" · Focus Area 4: Clubs and Events**

ClubSync is a mobile-first, concurrency-safe full-stack web application that replaces fragile WhatsApp groups, Google Forms, and attendance spreadsheets for college club events—handling **registrations, team formation, attendance check-in, and announcements that actually reach people**.

---

## 1. The Problem & Why WhatsApp + Google Forms Fail

Every college club currently runs its event lifecycle across disconnected tools never designed for transactional state:

| Workflow Step | What Breaks Today (WhatsApp + Google Forms + Sheets) | How ClubSync Fixes It |
| --- | --- | --- |
| **Registrations & Capacity** | Google Forms cannot atomically cap seats—20 students submit simultaneously for the last 2 spots, forcing manual apologies and messy spreadsheets. | PostgreSQL row-level locking (`SELECT ... FOR UPDATE`) serializes concurrent signups: the exact winner gets `confirmed`, everyone else atomically gets `waitlisted`. |
| **Duplicate / Spam Signups** | Students submit the same Google Form twice ("just to be sure") or accidentally tap Register twice on flaky campus Wi-Fi. | Hard `UNIQUE(event_id, user_id)` database constraint + transactional check rejects duplicate active registrations with HTTP `409`. |
| **Cancellations & Waitlists** | Cancellations happen in DMs or get ignored, leaving empty seats while waitlisted students stay home. | Cancelling (or admin removal) automatically promotes the oldest `waitlisted` student (FIFO) and notifies them via **in-app + simulated email**. |
| **Team Formation** | Team lists float around in group chats ("add me bro"), people join two teams, teams exceed max size, or teams collapse when a leader drops out. | Shareable 6-character invite codes with server-enforced `team_size_max`, 1-team-per-event checks, automatic leadership transfer, and empty-team dissolution. |
| **Attendance Check-In** | Paper sheets or shouting roll numbers at the door creates queues, proxy check-ins, and duplicate entries. | Unique 6-digit check-in code + QR pass per confirmed seat. Double check-ins, waitlisted, and cancelled codes are strictly rejected. |
| **Announcements** | Crucial room changes or schedule shifts get buried under memes, stickers, and "+1" replies in a 400-person WhatsApp group. | Dedicated event-pinned announcements feed that fans out dual-channel notifications (`in_app` + `email_simulated` dispatch log) to every active registrant. |

**Target Users:**
- **Students:** Non-technical campus attendees browsing events on their phones, forming teams, showing QR tickets, and receiving reliable waitlist/schedule alerts.
- **Club Admins:** Student organizers managing capacity caps, check-in desks, team rosters, admin overrides, and urgent announcements.

---

## 2. Quick Demo Access (Zero Real Personal Data)

All data in ClubSync is **100% fictional sample data** (no real student emails, names, or roll numbers).

- **College-Email Only OTP Login (`@iith.ac.in`):** Regular sign-in is restricted to verified college email domains (`ALLOWED_EMAIL_DOMAIN`, default `iith.ac.in`) with a 2-step 6-digit OTP flow (`login_otps` table, 10-minute expiry, rate limiting, and a **Simulated Inbox / Demo OTP** banner for instant judge testing).
- **One-Click Demo Access:** Keep using **Demo Student** (`Kairo Vega` · `DEMO-S01`) or **Demo Club Admin** (`Niva Solis` · `DEMO-A01`) on `/login` or the navbar role switcher to jump straight in.
- **Interactive Monthly `/calendar` Tab:** Browse all campus events on a clean monthly grid, filter by `All Events` vs `My Registered Events`, and tap any date to inspect schedules and seat availability.
- **One-Click Add to Calendar (`.ics` & Google Calendar):** Confirmed tickets on `/events/[id]`, `/my-events`, and the QR Ticket Modal include `.ics` file download and Google Calendar quick-add links so students never miss an event.

### Pre-Seeded Demo Scenarios
1. **Lambda Overnight Buildathon** (`40` cap, team `2–4`, open) — Team `ByteBuilders` (`LAMB42`) with Kairo Vega & Taro Vance.
2. **Autonomous Drone Calibration Lab** (`3` cap, **FULL** + 2 waitlisted: Dax Mercer `#1`, Kairo Vega `#2`) — Cancel a confirmed seat or raise capacity to watch automatic FIFO promotion + dual-channel notifications.
3. **Systems Design Fireside & Pizza** (`3` cap, `2` confirmed — **1 LAST SEAT LEFT**) — Ideal for running the **Concurrency Lab: Simulate Last-Seat Race Condition** from `/admin`.
4. **Campus Design Jam: Redesigning Hostel Life** (`24` cap, team `2–3`, open) — Team `DesignNinjas` (`PIX88K`, `2/3` members). Kairo Vega is unregistered so they can register and join with `PIX88K` or form a new team.
5. **Acoustic Open Mic Night** (`50` cap, **closed**) — Demonstrates closed-event enforcement.

---

## 3. System Architecture & Data Model

```mermaid
flowchart TD
  Client["Next.js 15 App Router UI (Mobile-First Tailwind)"] --> API["Next.js Route Handlers (/api/*)"]
  API --> Auth["HMAC-SHA256 Signed HTTP-Only Cookie (clubsync_session)"]
  API --> Facade["Data Service Facade (src/lib/data-service.ts)"]
  Facade -->|"Production (.env.local set)"| Supa["Supabase PostgreSQL (Atomic PL/pgSQL RPCs)"]
  Facade -->|"Zero-Config Local Demo"| Local["Local Fallback Store (globalThis + Async Mutex Locks)"]
  Supa --> DB[("users | events | teams | registrations | announcements | notifications")]
```

### Dual-Mode Backend Design
- **Production Mode (Supabase PostgreSQL):** Activated automatically whenever valid `NEXT_PUBLIC_SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` values are configured. Every mutation executes an atomic PL/pgSQL RPC function in [`supabase/schema.sql`](supabase/schema.sql).
- **Local Demo Fallback Mode:** If Supabase environment variables are absent or still placeholders, ClubSync runs cleanly on an in-memory store (`src/lib/local-store.ts`) seeded identically to [`supabase/seed.sql`](supabase/seed.sql) and guarded by a **per-event async mutex (`withLock`)** that mirrors `SELECT ... FOR UPDATE` serialization for live testing without setup friction.

### Relational Schema (`supabase/schema.sql`)
- **`users`**: `id`, `name`, `email` (unique), `roll_no` (unique), `role` (`student` | `club_admin`), `club_affiliation`, `created_at`
- **`events`**: `id`, `title`, `club_name`, `description`, `venue`, `event_time`, `registration_deadline`, `max_capacity > 0`, `registered_count (0..max_capacity)`, `team_size_min >= 1`, `team_size_max >= team_size_min`, `status` (`open` | `closed`)
- **`teams`**: `id`, `event_id` (FK), `name`, `invite_code` (unique 6-char), `leader_id` (FK), `UNIQUE(event_id, name)`
- **`registrations`**: `id`, `event_id` (FK), `user_id` (FK), `team_id` (nullable FK), `status` (`confirmed` | `waitlisted` | `cancelled` | `checked_in`), `check_in_code` (unique 6-digit), `checked_in_at`, **`UNIQUE(event_id, user_id)`**
- **`announcements`**: `id`, `event_id` (FK), `title`, `message`, `created_by` (FK), `created_at`
- **`notifications`**: `id`, `user_id` (FK), `event_id` (FK), `message`, `is_read`, `channel` (`in_app` | `email_simulated`), `created_at`
- **`login_otps`**: `id`, `email`, `otp_hash`, `expires_at`, `used_at`, `attempts`, `created_at`

---

## 4. "The Messy Parts" — Edge Cases Enforced in the Backend

1. **Last-Seat Race Condition (`register_for_event`)**
   - Locks the target `events` row using `SELECT ... FOR UPDATE`.
   - Two simultaneous requests for the final seat strictly serialize inside PostgreSQL (or the async mutex in Local Demo mode): **1 gets `confirmed`**, **1 gets `waitlisted`**, and `registered_count <= max_capacity` is additionally enforced by a DB `CHECK` constraint.
   - Judges can verify this live using the **Simulate Race Condition** button in `/admin` (fires two concurrent `Promise.all` requests and prints before/after seat counts and latencies).
2. **Duplicate Registration Prevention**
   - Enforced at the schema level (`UNIQUE(event_id, user_id)`) and inside `register_for_event`, returning `ALREADY_REGISTERED` (`409`). Previously `cancelled` rows are cleanly reactivated instead of duplicating rows.
3. **Waitlist Auto-Promotion (FIFO)**
   - Both student cancellations and admin removals invoke `cancel_registration`, which finds the oldest `waitlisted` row (`ORDER BY created_at ASC LIMIT 1 FOR UPDATE`), promotes it to `confirmed`, and inserts **both** an `in_app` and an `email_simulated` notification.
   - Admin capacity increases (`admin_update_capacity`) automatically promote up to `new_capacity - registered_count` waitlisted students in FIFO order.
4. **Team Formation Edge Cases**
   - Blocks joining when a team is already at `team_size_max` (`TEAM_FULL`).
   - Blocks belonging to two teams in the same event (`ALREADY_IN_TEAM`).
   - Blocks creating/joining a team without an active registration (`MUST_REGISTER_FIRST`).
   - When a team leader leaves (or cancels registration), leadership **automatically transfers** to the next oldest active teammate (with notification). If no teammates remain, the empty team is **dissolved/deleted**.
5. **Double Check-In Prevention**
   - `check_in_registration` locks the row `FOR UPDATE`, accepts either a 6-digit code or scanned QR string (`CLUBSYNC:<eventId>:<code>`), rejects repeat check-ins (`ALREADY_CHECKED_IN`), and rejects `waitlisted` or `cancelled` registrations with explicit error messages.
6. **Admin Overrides & Outbound Reach**
   - Admins can manually promote a specific waitlisted student (auto-expanding `max_capacity` by 1 if full), remove spam/duplicate registrations, toggle `open`/`closed`, and inspect the **Simulated Email & Webhook Dispatch Log** in `/admin`.

---

## 5. Honest Trade-Offs, Limitations & 10x Scaling

In the spirit of the hackathon rubric, here is where ClubSync makes deliberate trade-offs and what would break first under 10× load:

1. **Partial Campus Adoption:** If only some clubs adopt ClubSync, students still check WhatsApp. *Mitigation:* Zero-friction invite codes, shareable QR tickets, and outbound email/webhook notifications bridge the gap without forcing daily app opens.
2. **Simulated Email Delivery:** Outbound alerts are currently written to the `notifications` table with `channel = 'email_simulated'` and logged to stdout rather than sent via live SMTP/Resend or WhatsApp Business API. *Next step:* Swap the dispatch hook for Resend/Postmark + a retry queue (e.g., Upstash QStash).
3. **Demo Auth vs Institutional SSO:** Demo Login uses signed HMAC cookies and fictional seeded accounts so judges can test immediately. Production campus deployment should replace Demo Login with **Google/Microsoft Campus OAuth** restricting sign-in to `@iith.ac.in` / institutional domains and validating roll numbers.
4. **Local Fallback Persistence:** Local Demo Mode stores state in `globalThis` memory; restarting the Node server or scaling across serverless instances resets or isolates data. **Use Supabase PostgreSQL for any real or Vercel production deployment.**
5. **What Breaks First at 10× Users?**
   - **Hot-row lock contention:** A single mega-event (e.g., annual fest concert with 5,000 students hitting Register in 1 second) serializes on one `events` row lock. Fix: Redis atomic seat counter / token bucket in front of PostgreSQL, draining into batched DB inserts.
   - **Synchronous fan-out announcements:** `post_announcement` inserts `2 × N` notification rows inside one DB transaction. At 2,000+ registrants, move fan-out to an async background worker queue.
   - **Polling vs Realtime:** Seat counts refresh on load/action. Adding Supabase Realtime subscriptions keeps live seat bars and check-in dashboards synchronized across multiple volunteer phones.
   - **Connection Pooling:** Serverless Vercel functions opening direct Postgres connections will hit pool limits without PgBouncer / Supabase Transaction Pooler (`port 6543`).

---

## 6. Step-by-Step Setup & Deployment

### Option A: Run Locally Immediately (Zero-Config Local Demo Mode)
```bash
git clone <your-repo-url>
cd dev-dual
npm install
npm run dev
```
Open **http://localhost:3000** — ClubSync starts in **Local Demo** mode with all 8 fictional accounts, 5 campus events, teams, announcements, and mutex-locked concurrency simulation ready out of the box.

### Option B: Connect Supabase PostgreSQL (Production Mode)
1. **Create a Supabase Project:** Go to [supabase.com](https://supabase.com), sign in, and click **New Project**. Choose a region near your users (e.g., Mumbai `ap-south-1`), set a strong database password, and wait ~60 seconds for provisioning.
2. **Run Schema SQL:** In your Supabase dashboard, open **SQL Editor → New Query**, paste the full contents of [`supabase/schema.sql`](supabase/schema.sql), and click **Run**. Confirm all 6 tables and 9 RPC functions succeed.
3. **Run Seed SQL:** Open another **New Query**, paste the full contents of [`supabase/seed.sql`](supabase/seed.sql), and click **Run**. Confirm 8 users, 5 events, 2 teams, 13 registrations, 3 announcements, and 5 notifications are created.
4. **Copy Credentials:** Navigate to **Project Settings → API** and copy:
   - **Project URL** (`NEXT_PUBLIC_SUPABASE_URL`)
   - **anon public key** (`NEXT_PUBLIC_SUPABASE_ANON_KEY`)
   - **service_role secret key** (`SUPABASE_SERVICE_ROLE_KEY`) *(never expose to client code!)*
5. **Configure `.env.local`:**
   ```bash
   cp .env.example .env.local
   ```
   Fill in your values:
   ```env
   NEXT_PUBLIC_SUPABASE_URL=https://YOUR_PROJECT_REF.supabase.co
   NEXT_PUBLIC_SUPABASE_ANON_KEY=your-anon-key
   SUPABASE_SERVICE_ROLE_KEY=your-service-role-key
   SESSION_SECRET=replace-with-a-long-random-32-char-secret
   ALLOWED_EMAIL_DOMAIN=iith.ac.in
   ```
6. **Restart the dev server:**
   ```bash
   npm run dev
   ```
   The navbar badge switches from **Local Demo** to **Supabase Live**, and every action now runs against PostgreSQL atomic RPCs.

### Option C: Deploy to Vercel
1. Push your repository to a **public GitHub repo** (do not commit `.env.local` — it is ignored by `.gitignore`).
2. Go to [vercel.com/new](https://vercel.com/new), import the GitHub repository (Next.js is auto-detected).
3. Under **Environment Variables**, add:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - `SUPABASE_SERVICE_ROLE_KEY`
   - `SESSION_SECRET` *(generate with `openssl rand -hex 32`)*
4. Click **Deploy**. Your live URL will work on both mobile and desktop with full Supabase PostgreSQL enforcement.

---

## 7. Open-Source Libraries & Frameworks Used
- [Next.js 15](https://nextjs.org/) (App Router, API Routes, React Server/Client Components)
- [React 19](https://react.dev/) & [TypeScript](https://www.typescriptlang.org/)
- [Tailwind CSS 3](https://tailwindcss.com/)
- [Supabase JS Client](https://supabase.com/docs/reference/javascript) (`@supabase/supabase-js`)
- [Lucide React](https://lucide.dev/) (icons)
- [qrcode](https://github.com/soldair/node-qrcode) (client-side QR ticket generation)

---

## 8. AI Tools Disclosure
In accordance with the Lambda Hackathon rules, **Google Antigravity** (AI coding assistant) was used during development to help scaffold the Next.js codebase, PostgreSQL schema/RPC functions, responsive Tailwind UI components, and documentation. All architecture decisions, concurrency invariants, edge cases, and code were reviewed and verified end to end by the team so every component can be explained and modified during Round 2 live Q&A.
