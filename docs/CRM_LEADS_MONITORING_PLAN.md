# Leads CRM and Monitoring: Lean Implementation Plan

Status: proposal, awaiting owner approval. Rewritten 20 December 2026 (replaces the first draft of the same date).

Where it is built:

- **Your side (admin):** `/cockpit/leads/`, inside the existing admin area.
- **Firm side:** the existing `/portal/`. It is wired to live data rather than rebuilt.

---

## 1. Summary

You have 4 leads (2 real) and 0 active firms. At this volume you need three things:

1. A list that tells you which leads need action today.
2. One page per lead, showing what has happened and what to do next.
3. A daily email, so you don't have to remember to look.

Dashboards, reports, billing and firm performance views come later. Each starts when a **trigger** is met (section 8), not on a date.

The firm side uses `/portal/`, which already has:

- sign-in for panel firms
- a live accept route with first-come-first-served rules
- a preview with client details withheld

Its pipeline screen still shows demo data. Phase 2 connects it to the real leads.

---

## 2. What exists today (checked in the code, 20 Dec 2026)

| Area | Today |
|---|---|
| Admin area | `/cockpit/`, admin-only through `middleware.ts` (`ADMIN_EMAILS`). Shell: `app/cockpit/components/CockpitShell.tsx`. |
| Leads | `leads` table. `status` is `new` for every lead. Also holds `consent`, `email_verified`, `partner_id`, `no_match_email_sent_at` and `benchmark_data` (consent version, `is_test`, `conflict_check`). |
| Allocation | `lead_claims`. Statuses: `locked` (4-working-hour hold for one firm), `offered` (nationwide offer), `claimed`, `dispatched_pms`, `contacted`, `expired` and `released`. `panel_firm_id` is optional, so firms not on the panel are recorded by name in `notes`. |
| Manual hand-off | `npm run lead:handoff` (`scripts/leads/record-handoff.ts`). Writes a `claimed` row with `dossier_id = manual_<lead id>` and checks one-firm consent (`MULTI_FIRM_CONSENT_VERSIONS`). |
| Day-5 email | `app/api/cron/no-match-followup/route.ts`. It skips a lead that has a `locked`, `claimed`, `dispatched_pms` or `contacted` row, and also skips partner-referred leads. It closes any open `offered` row as `expired`. It is held back by `NO_MATCH_EMAIL_ENABLED`. |
| Working hours | `lib/leads/claim-hold.ts`: `addWorkingHours()`, 9am to 5:30pm UK time, Monday to Friday, excluding England and Wales bank holidays. Also `lib/leads/working-days.ts`. **These are the only working-time functions the CRM may use.** |
| Hold expiry | `lib/agentic-engine/workers/sla-watchdog-worker.ts` and `scripts/watchdog/sla-watchdog.mjs` mark overdue holds as `expired`. |
| Signing deadline | `conflict_check.signing_deadline` is an **answer, not a date**: `within_48h`, `this_week`, `ten_plus_days` or `no_deadline`. It is optional (enrich step). |
| Firm portal page | `app/portal/page.tsx` signs in an active `solicitor_panel` firm from the Supabase session cookie. `?demo=true` opens a sandbox. |
| Firm portal screen | `app/portal/PortalClient.tsx`. Tabs: Pipeline, Territory, Telemetry and Settings. **The pipeline list is built from sandbox data** (`buildInitialMatters()`, `lib/portal-sandbox.ts`). Stage changes and releases are kept in the browser only and are not saved. |
| Firm portal live APIs | `GET /api/portal/dossier/[id]` (claim token, client details withheld until accepted) and `POST /api/portal/claim` (claim token, first claim wins, refused after the day-5 email). Page: `/dossier/review/[id]/`. |
| Firm stages in the portal | `conflict_cleared`, `client_called`, `advice_issued` and `signed_billed`, plus release with a reason (for example a conflict of interest). |
| Firms | `solicitor_panel` has 0 active firms. |

**Missing:**

- any history of what happened to a lead
- a single, agreed stage for each lead
- notes and a next action
- a screen to work leads without the command line

---

## 3. Lead stage (one definition, used everywhere)

### 3.1 Where it lives

One pure TypeScript function, `getLeadStage(lead, claims)`, in a new file `lib/leads/lead-stage.ts`. It takes a lead row and its `lead_claims` rows and returns the stage.

- **Why code and not a database view:** it can be tested with evals, it is easy to read, and the volume is small.
- **Who uses it:** the cockpit list, the lead page, the daily email and (in Phase 2) the portal.
- **When to change this:** move it to a database view if volume passes about 5,000 leads.

### 3.2 Priority table (first match wins)

| # | Stage | Rule |
|---|---|---|
| 1 | **Not ready** | No `consent`, or `email_verified` is false. Hidden from every count and list except the "All" tab. |
| 2 | **Test** | `benchmark_data.is_test` is true. Hidden unless "Show test leads" is on. |
| 3 | **Closed** | `closed_at` is set (reason in `closed_reason`), or `no_match_email_sent_at` is set (reason: no firm found). |
| 4 | **Contacted** | Any claim row is `contacted`. |
| 5 | **Accepted** | Any claim row is `claimed` or `dispatched_pms`. |
| 6 | **Waiting on a firm** | Any claim row is `locked` or `offered`, with `expires_at` still in the future. |
| 7 | **Partner referral** | `partner_id` is set and none of the above applies. Shows the referring firm and is never offered to other firms. |
| 8 | **Available** | Everything else. |

What the order settles:

- **A firm drops out.** If a lead is accepted and the row is later `released`, rule 5 no longer matches, so the lead falls back to Waiting or Available.
- **Several firms.** A lead held by firm A, declined by firm B and expired for firm C counts as Waiting on a firm.
- **Overdue holds.** A `locked` row whose `expires_at` has passed but has not yet been swept is not Waiting. It shows in **Needs action** as "hold ended, no reply".

Instructed and Completed are added in Phase 2, when firms record them in the portal. Until then, you record them as a note.

### 3.3 Closed reasons

These are the allowed values of `closed_reason`:

- `no_firm_found`
- `employee_withdrew`
- `unreachable`
- `duplicate`
- `spam`
- `consent_withdrawn`
- `erased`
- `conflict_no_alternative`
- `own_solicitor`
- `other` (a note is required)

### 3.4 Estimated signing deadline

Because the deadline is an answer and not a date, the CRM shows the answer word for word and an **estimated** date:

| Answer | Estimated date |
|---|---|
| `within_48h` | 48 hours after the lead arrived |
| `this_week` | 7 days after the lead arrived |
| `ten_plus_days` | none |
| `no_deadline` | none |
| not answered | none |

The screen always labels it "estimated from the employee's answer". If exact dates matter later, add an optional date to the enrich step. That is a form change, so it needs its own review, and the 5-field limit applies to the main form.

---

## 4. Phase 1: work leads from the cockpit (build now)

### 4.1 Database (one migration)

**New table `lead_events`.** It can only be added to:

| Column | Notes |
|---|---|
| `id` | uuid |
| `lead_id` | references `leads` |
| `type` | see the list below |
| `panel_firm_id` | optional |
| `firm_name` | text, for firms not on the panel |
| `actor` | admin email, `firm:<panel id>` or `system` |
| `details` | jsonb |
| `created_at` | timestamp |

Rules for the table:

- A trigger refuses every update and delete, which makes the log tamper-evident.
- Row-level security is on with no policies, so only the server can read or write it.
- Index on `(lead_id, created_at)`.

Phase 1 event types:

- `summary_sent`, `firm_declined`, `firm_accepted` and `firm_contacted`
- `note_added` and `next_action_set`
- `lead_closed` and `lead_reopened`
- `details_exported`

**New columns on `leads`:**

- `closed_reason` (checked against the list in 3.3)
- `closed_at`
- `next_action` (short text)
- `next_action_due`

Also add an index on `leads(created_at)` if one is missing.

No other new tables. Notes, reveals and history all go in `lead_events`.

### 4.2 Every action also writes `lead_claims`, so the day-5 email stays correct

This is the most important rule in the plan. The day-5 email reads `lead_claims` and nothing else. So every manual action writes the same claim row the automated flow would, and an event with it:

| Button | `lead_claims` write | Event |
|---|---|---|
| Summary sent to firm X | New `locked` row: `dossier_id = manual_<lead id>`, `expires_at = claimHoldExpiresAt()` | `summary_sent` |
| Firm declined | That firm's open row set to `released` | `firm_declined` (with a reason) |
| Firm accepted | Same as `lead:handoff`: a `claimed` row, with any open holds released | `firm_accepted` |
| Firm confirmed contact | Accepted row set to `contacted` | `firm_contacted` |
| Close | none (`leads.closed_reason`, `leads.closed_at`) | `lead_closed` |
| Reopen | none (clears both fields) | `lead_reopened` |

**Shared code, not a copy.** Move the checks in `scripts/leads/record-handoff.ts` into `lib/leads/record-handoff.ts`. The npm script and the cockpit button then call the same function, and the script stays as a fallback.

**Safety checks on every button:**

- **One-firm consent.** If the consent version is not in `MULTI_FIRM_CONSENT_VERSIONS`, "Summary sent" is refused once any firm has been recorded for that lead.
- **Partner leads.** "Summary sent" to a firm other than the referring partner is refused.
- **Already accepted.** Refused, as the script does today.
- **Day-5 email already sent.** Refused, as `/api/portal/claim` does.

### 4.3 APIs

All of these sit under `/api/cockpit/`, which is already admin-only. They are not cached (`no-store`) and use the service role on the server only.

| Route | Purpose |
|---|---|
| `GET` / `POST /api/cockpit/leads/` | List. Paged on the server with `.range()`, so totals are true totals. Search terms (`q`) are sent in the `POST` body only (never in the URL, logs, or analytics). |
| `GET /api/cockpit/leads/[id]/` | Lead, claims, events and the computed stage. |
| `POST /api/cockpit/leads/[id]/actions/` | One route for every button: `{ action, firmName, sraNumber, reason, note, due }`. |

### 4.4 Screens

**`/cockpit/leads/` (the list)**

- **Tabs, each with its count:** Needs action, Available, With a firm (Waiting, Accepted and Contacted), Closed, and All.
- **Received:** last 7 days, 30 days, 90 days, all time, or a custom range. Every day boundary uses UK time (Europe/London). The range is kept in the web address.
- **Search** by lead ID, first name or email. The search term is sent in the request body or query, never in analytics events.
- **Columns:**
  - received, first name and area (outward code)
  - offer and verdict
  - stage and firm
  - time in stage (working hours)
  - estimated deadline and consent scope
  - next action
- **Sort:** Needs action first, then by estimated deadline, then oldest first.
- **Empty states** say "No leads here yet", never a placeholder number.

**`/cockpit/leads/[id]/` (one lead)**

- **Header:** stage, consent scope (one firm or several), estimated deadline, firm and source.
- **Case summary:** figures, verdict and conflict check answers.
- **Contact details:** visible to you. Masking waits until a second person signs in (section 8).
- **Consent:** version and time.
- **Copy summary:** the client-details-withheld text from `lib/leads/dossier-preview.ts`.
- **Action buttons** from 4.2, with a firm name box that suggests panel firms.
- **Next action and due date**, plus a note box.
- **Timeline:** every `lead_events` row and every `lead_claims` change in order, with who did it.

**Navigation:** add "Leads" to `CockpitShell`.

### 4.5 Needs action (one rule set, used by the list and the email)

A lead needs action if any of these is true:

1. Available for more than 4 working hours.
2. A hold ends within 1 working hour, or has ended with no reply.
3. Accepted, with no contact confirmed after 1 working day.
4. `next_action_due` has passed.
5. The estimated deadline is within 48 hours and no firm has accepted.
6. One-firm consent, and that firm declined. You need to ask the employee before trying another firm.

The rules live in `lib/leads/needs-action.ts` and use `addWorkingHours()` from `claim-hold.ts`.

### 4.6 Daily email (8am UK time, working days)

- **When:** a scheduled job, in the same way as the existing cron routes. The email is sent from the server through Resend.
- **What it lists:** each lead that needs action (reference `Lead SC-<8 hex>`, reason and a link to its cockpit page — zero PII in the email), plus counts of new, Available and With a firm.
- **When there is nothing to do:** it still sends, saying "No leads need action today", so silence never hides a broken job.
- **When something fails:** it says so in the email and logs a `console.error`, never an empty list. This follows the no-silent-fallbacks rule.
- **No personal data in links.** Links use the lead ID only.

### 4.7 Turning on the day-5 email

Switch on `NO_MATCH_EMAIL_ENABLED` once all three are true:

1. Phase 1 is live.
2. Both existing real leads have their hand-offs recorded.
3. The eval "day-5 skips a lead with a manual hold or a manual acceptance" passes.

From then on, every hand-off is recorded in the cockpit **at the time it happens**.

### 4.8 Done when

- You can run a full day's lead handling without the command line or your inbox.
- Every action shows in the timeline.
- Tab counts match a direct SQL count.
- The day-5 email has been checked with a dry run against the live leads.

---

## 5. Phase 2: connect `/portal/` to live leads

**Trigger:** start when the first firm is about to go active, so the portal works on that firm's first day. There is nothing for the portal to show with 0 active firms.

This uses the screens that already exist. The sandbox (`?demo=true`) stays as it is for sales demos.

### 5.1 Steps

0. **Firm sign-in (checked 20 Dec 2026: none exists yet).**
   - `app/portal/page.tsx` reads a Supabase session cookie (`sb-access-token`), but nothing on the site creates one for a firm. The sign-in form in `PortalClient.tsx` only opens the sandbox.
   - `middleware.ts` treats **any** valid Supabase user as signed in on `/api/portal/*`. So every new portal route must also check that the user's email belongs to an **active** `solicitor_panel` firm, and must read only that firm's rows.
   - Firm accounts are created by you, never by the firm itself (no open sign-up).
1. **Firm identity on the server.**
   - `resolveServerPortalSession()` in `app/portal/page.tsx` already finds the signed-in firm. Also return its `solicitor_panel.id`.
   - Check how `middleware.ts` treats a signed-in firm (not an admin) on `/api/portal/*`. Only `/api/portal/seo-actions` is admin-only, but confirm in a test that a firm session is accepted and that a signed-out request is refused.
2. **Live matters list.**
   - New route `GET /api/portal/matters`. It returns only `lead_claims` rows where `panel_firm_id` is the signed-in firm.
   - It uses the same client-details-withheld rules as `/api/portal/dossier/[id]` (`redactDossierForPreview`, `PREVIEW_CLAIM_STATUSES`, `ACCEPTED_CLAIM_STATUSES`).
   - `PortalClient` uses this list instead of `buildInitialMatters()` when the firm is not in demo mode.
3. **Accept.** The existing `POST /api/portal/claim` also writes a `firm_accepted` event. No other change.
4. **Save stage changes.**
   - New route `POST /api/portal/matters/[id]/stage`, checked against the signed-in firm.
   - It replaces the browser-only `handleStageChange` and `handleReleaseMatter`.

### 5.2 Mapping portal actions to the shared record

| Portal action | `lead_claims` | Event | CRM stage |
|---|---|---|---|
| Accept | `claimed` | `firm_accepted` | Accepted |
| Conflict cleared | none | `firm_conflict_cleared` | Accepted |
| Client spoken to | `contacted` | `firm_contacted` | Contacted |
| Advice issued | none | `firm_instructed` | **Instructed** (new stage, between Contacted and Closed) |
| Signed and billed | none | `firm_completed` (with the fee, optional) | **Completed** (new stage) |
| Release, with a reason | `released` | `firm_declined` | Falls back by the priority table |

For the two new stages:

- Add `leads.outcome` (`instructed`, `completed` or `lost`) and `leads.outcome_at`.
- `getLeadStage()` checks them after Closed: Completed, then Instructed, then the existing rules.

Because firms and you write the same two tables, anything a firm does appears in your cockpit timeline with no extra work.

### 5.3 Portal clean-up while you are in the file

- **Leftover demo shortcuts.** Remove or confine them. For example, a development-only TOTP code sits in `handleVerifyTotp`. It is off in production, but it should not sit in the sign-in flow.
- **Copy review.** Run `conversion-copywriter` and `npm run audit:copy` on the portal labels. Examples: "Signed & Billed", "Telemetry", and the page title "SettlementCheck Command Center".
- **Contact SLA wording.** Make sure the portal states the same contact expectation as the For Solicitors page.
- **Demo-only tabs.** The Territory, Telemetry and Settings tabs show sandbox figures, and the webhook setting saves nothing. For a signed-in live firm, hide them or show "No data yet" (no-made-up-figures rule). Their live versions belong to Phase 4.
- **Firms not on the panel.** They cannot use the portal. So the cockpit lead page also gets "Instructed" and "Completed" buttons, writing the same events and `leads.outcome` as the portal.

### 5.4 Done when

- A test firm on a test lead can accept, record contact and record an outcome in the portal.
- Each step shows in the cockpit timeline.
- A second test firm cannot see or change the first firm's matters.

---

## 6. Data protection (runs alongside, not tied to volume)

| Item | When | How |
|---|---|---|
| Consent withdrawn | Phase 1 | Close with `consent_withdrawn`. If a firm has the details, the timeline shows which one, so you can tell it (by email for now). |
| Subject access request | Phase 1 (manual) | A short written procedure in `docs/` listing the SQL to export one person's `leads`, `lead_claims`, `lead_events` and email records. A button comes in Phase 3. |
| Erasure | Phase 1 (manual), button in Phase 3 | Same procedure, then close with `erased`. Keep a minimal event (lead ID, date, "erased") as the record. |
| 24-month deletion | Before the oldest lead turns 24 months | Your privacy policy promises this (`app/privacy/page.tsx`). Put the date in the calendar now, and build the scheduled job at least a month before it. |
| Contact masking and roles | When a second person gets cockpit access | Mask with reveal-and-log (`pii_revealed` event). Add roles such as "can allocate" and "cannot export". |
| CSV export | Phase 4 | Masked by default. Unmasking needs a reason, logged as `details_exported`. Test leads excluded. |

Run `legal-reviewer` on the written procedures and on any screen or email that states a legal point.

---

## 7. Phase 3 and Phase 4 (each starts on its trigger)

**Phase 3: firms and money.** Trigger: 3 active firms, or the first invoice.

- **Cockpit firms page:** from `solicitor_panel`, with leads sent, accepted and declined, decline reasons, and time to accept.
- **Compliance columns on `solicitor_panel`:**
  - SRA check date
  - indemnity insurance expiry
  - signed terms version, including the fee-shield covenant
  - an alert 30 days before anything expires
- **Fees and credits:** fee amount and credit (the 48-hour unreachable rule) recorded on the lead and as events.
  - Use your accounting tool for invoices.
  - **Settle the open FCA lead-generation question before charging per lead.**
- **Duplicate check:** same email or phone within 30 days.
- **Buttons for subject access export and erasure.**

**Phase 4: reporting.** Trigger: 30 or more real leads a month.

- **Overview tiles,** each with a change against the previous period:
  - new leads, acceptance rate and median time to accept
  - no-firm-found rate
  - completed, and revenue
- **Date basis toggle:** received, accepted or closed.
- **Charts:** leads per day, the funnel, region against firm coverage (building on `/api/solicitor-demand`) and dispute type.
- **Source and campaign performance,** once UTM fields are stored on leads.
- **Communications log** with Resend delivery status.
- **Kanban view, CSV export and practice management webhooks** (Clio, LEAP).
- **Tribunal time-limit prompts for firms.** The wording must come from the statutory rules files and pass `legal-reviewer`, because the limits changed under the Employment Rights Act 2025.

---

## 8. Deferred items and their triggers

| Item | Starts when |
|---|---|
| Portal live data (Phase 2) | First firm about to go active |
| Firms page, compliance alerts | 3 active firms |
| Fees, credits, billing | First invoice, and the FCA question answered |
| Dashboard tiles, charts, date basis toggle | 30+ real leads a month |
| Contact masking, roles | A second person gets cockpit access |
| 24-month deletion job | One month before the oldest lead turns 24 months |
| Exact signing deadline date | Firms ask for it, or the estimate proves wrong in practice |
| Slack alerts | The daily email is not enough |

---

## 9. How each phase is checked

- **Before each push:** `npx tsc --noEmit`, `npm run test:evals`, `npm run check:links` and `npm run audit:copy`. Run `npm run verify` at the end of each phase.
- **New evals for Phase 1:**
  - `getLeadStage()` for every row of the priority table, including a lead accepted and then released, and a lead with several firms in different states
  - the Needs action rules, including a hold ending over a weekend and a bank holiday
  - UK day boundaries on the clock-change days
  - one-firm consent refusing a second "Summary sent"
  - partner leads refusing other firms
  - the day-5 email skipping leads with a manual hold or a manual acceptance
  - pagination beyond 1,000 rows
- **New evals for Phase 2:**
  - a firm can only read and change its own matters
  - a signed-out request to `/api/portal/matters` is refused
  - previews never contain client details (reuse `previewLeaksIdentity`)
- **Access tests:** every `/api/cockpit/leads/*` route refuses non-admins.
- **Reconciliation:** at the end of each phase, compare the tab counts against direct SQL counts.

---

## 10. Decisions (agreed 20 December 2026)

1. **Contact details in Phase 1:** visible to you, with exports logged. Masking waits until a second person gets access.
2. **Estimated deadline rule:** 48 hours and 7 days from arrival, as in 3.4. No new form question.
3. **Daily email time:** 8am UK time, on working days.
4. **Day-5 email:** turned on only after the three checks in 4.7 pass.
