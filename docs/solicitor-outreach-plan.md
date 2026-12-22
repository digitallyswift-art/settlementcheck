# Solicitor Outreach: an Automated Plan

**Written:** 2026-12-19  
**Problem:** you pass leads to solicitors by hand, and you don't have time to find and contact the firms that suit the site best.  
**Goal:** a system that finds suitable firms, writes to them, follows up and signs them onto the panel. Leads then route on their own. Your part is about 5 minutes a day.

---

## Build status (22 Dec 2026)

| Phase | What | Status |
|---|---|---|
| 1 | Prospect, message and suppression tables; fit score; eligibility filter | **Built** (`supabase/migrations/20270103_outreach_phase1.sql`, `lib/outreach/`). Migration not yet applied. |
| 1 | SRA firm import | Waiting for the owner's SRA Data Share API key and the API field list. |
| 1 | Daily list page in the cockpit | Next, after the migration is applied. |
| 2 | Sending, opt-out, suppression, bounce and reply webhooks | Blocked: FCA view, sending subdomain DNS, postal address, legal review of templates. |
| 3 | Sign-up, approve-to-panel, routing | Blocked: CRM Phase 3 merge (PR #40) and Phase 2. |

**Open decision:** the 19 Dec decisions below say cold emails go out automatically from templates approved once. The 22 Dec review recommended approving every first email by hand for the first 30 days. Phase 1 sends nothing, so this does not block Phase 1. It must be settled before Phase 2.

---

## Decisions (19 Dec 2026)

The owner chose a **lead-triggered** design. Every verified lead starts its own search for a firm. This replaces the daily approval list in step 4 below.

| Decision | Choice |
|---|---|
| Promise to the employee | "We'll update you within **5 working days**, either way." |
| Contacting new firms | **Fully automatic** from templates approved once (and checked once by legal-reviewer). Limits: 5 new firms per round, at most 20 a day, permanent opt-out list. |
| First enquiry for a new firm | **Free**, and the firm joins the solicitor panel as part of accepting it. Normal terms apply from the second enquiry. |

### How a lead finds a firm

1. **Code confirmed.** The employee is told: "We're finding an SRA-regulated solicitor who covers your area. We'll update you by {date}, either way." They're also asked whether their employer has set a deadline.
2. **An anonymous case summary is built.** It includes region, reason, service band and offer band. It never includes the name, email, phone or employer.
3. **Rounds of offers:**
   - **Round 1** (straight away): panel firms and firms that took leads before.
   - **Round 2** (after 1 working day): firms that responded to earlier outreach.
   - **Round 3** (after 2 working days): new, well-matched firms from SRA data. Companies, LLPs and ABSs only, 5 per round.
4. **First firm to click "Accept this enquiry"** goes through a short panel sign-up: SRA number, contact details, area covered, and panel terms including telling the client about referral fees.
   - The SRA watchdog then checks the firm is authorised.
   - The firm joins `solicitor_panel`, gets the employee's details, and the claim is recorded in `lead_claims`.
   - The employee is emailed the firm's name, and every other open offer closes.
5. **If no firm accepts by day 5,** the employee gets an honest email with other routes: Law Society Find a Solicitor, the Acas helpline and Citizens Advice. They can also stay on the waitlist.
6. **If the employer's deadline is short,** the lead goes to the front of the queue and the alternatives are shown on screen at once.
7. **The owner gets a daily summary:** leads still open, leads taken and by whom, and leads that went unclaimed. The owner does no outreach.

### Site wording that changes with it

| Where | Change |
|---|---|
| Solicitor card button | "Request a solicitor review" |
| On screen after confirming the code | The 5-working-day promise, plus the deadline question |
| Employee confirmation email | Subject "We've received your request". Remove "will call you within 24 hours". |
| Results page, return visit | "We have your request. Check your email for an update from us." |

---

## Before you scale: two checks

These don't stop you starting. They decide how far you can go, and what solicitors will ask you.

1. **FCA lead generation.** The FCA treats "seeking out" people who may have a claim, including **employment-related claims**, as a regulated claims-management activity. It has its own lead-generation permission (RAO article 89G, FCA guidance PERG 8.7A, rules CMCOB 2.2).
   - Firms that accept leads must keep a record of who sent them. If the sender isn't authorised, the firm must satisfy itself that the sender doesn't need to be.
   - Some solicitors will ask you this. I can't tell you whether an exclusion applies to SettlementCheck. Ask a regulatory solicitor for a short written view before you charge per lead at scale.
   - Meanwhile, run the `legal-compliance-auditor` skill over the plan and your terms.
2. **What the website promises.** Since you hand leads to firms yourself, "1 SRA-regulated solicitor" is accurate only when you actually pass the lead on. Make sure:
   - "Expect a confidential call" and any timing promise only go out when a firm has agreed to take that lead.
   - The return-visit message ("Your details are already with…") is only shown once that is true.
   - Solicitors who pay you for leads must tell the client about that arrangement (SRA Code of Conduct). Put this in your panel terms.

---

## How it works

```
 1. FIND        SRA firm data (official, free)  ──►  firms in England & Wales
      │
 2. CHECK FIT   firm's own website + your lead demand by region  ──►  score 0-100
      │
 3. DRAFT       Claude writes a short, personal email per firm
      │
 4. YOU APPROVE one daily list: Approve / Skip / Edit   (about 5 minutes)
      │
 5. SEND        3 short emails over 10 days, stops when they reply or opt out
      │
 6. SIGN UP     link to /for-solicitors/ with their details already filled in
      │
 7. VERIFY      existing SRA watchdog checks their practising status
      │
 8. ROUTE       verified firms join the panel; leads go to them by region
```

Steps 6 to 8 already exist in your code in some form: `solicitor_applications`, `solicitor_panel`, `lead_claims`, the SRA watchdog and the supply balancer. Steps 1 to 5 are new.

---

## Step by step

### 1. Find firms: SRA firm data

- The SRA runs an official, free data-sharing API with data on the firms it regulates. You register for an account, subscribe to "SRA Data Share API V1" and get a key. The data is public. You must credit the SRA ("includes data supplied by the Solicitors Regulation Authority").
- **Keep:** authorised firms in England & Wales that are companies, LLPs or ABSs.
- **Leave out at first:**
  - Recognised sole practices and traditional partnerships. Under PECR (UK email marketing rules) these count as *individuals*, so you'd need their consent before emailing them.
  - Firms that only act for employers.
- **Don't:**
  - scrape the Law Society's Find a Solicitor;
  - buy email lists;
  - automate LinkedIn (its terms ban it);
  - phone firms without screening against the Corporate Telephone Preference Service.

### 2. Check fit: a score you can understand

The score is plain arithmetic, so you can always see *why* a firm ranks where it does. Claude only reads the firm's website and answers yes/no questions.

| Signal | Points | How it's checked |
|---|---|---|
| Firm's area has employees asking for help (your `leads.postcode_region`) | 0-30 | Your Supabase data |
| Acts for **employees** (not only employers) | 25 | One read of the firm's public employment page |
| Has a settlement agreement page or a fixed fee | 20 | Same page |
| Small or medium firm (more likely to value enquiries) | 10 | SRA data / website |
| No live SRA issue | 15 | Your existing SRA watchdog |

Firms scoring 60 or more go into the daily list. Each website is read once, following its robots.txt.

### 3. Draft: short, specific and honest

- Write to the firm's **generic employment-team address** from their own site where possible, such as `employment@firm.co.uk`. That's the lightest data-protection footprint.
- Every email must:
  - say who you are, with a postal address;
  - include a one-click opt-out and link to a privacy notice explaining where you got their address. UK GDPR Article 14 requires this.
- **Never invent numbers.** Demand figures come from your own `leads` table, and only when a region has 3 or more enquiries (your supply balancer already uses this privacy rule).

**Example first email** (curly brackets are filled in automatically from real data):

> **Subject:** Employee settlement agreement enquiries in {region}
>
> Hi {firm} employment team,
>
> I run SettlementCheck, a calculator UK employees use to check a settlement agreement offer against the statutory baseline. When someone wants a solicitor to look at their figures, I introduce them to one firm in their area.
>
> In the last {n} days, {k} people in {region} asked for that. Each enquiry comes with salary, service length, the offer and the reason for leaving already worked out, and a verified email address.
>
> I'm looking for one or two employee-side firms in {region} to take these. Would a 15-minute call next week help, or shall I send the terms?
>
> {your name}  
> SettlementCheck, {postal address}
>
> *You're getting this because {firm} lists employment law services on its website. Reply "no thanks" or use {opt-out link} and we won't contact you again. How we handle your details: {privacy link}.*

**Follow-ups:** day 4 is a two-line nudge. Day 10 is a short "closing the loop" note. After that, nothing.

### 4. You approve (the only manual step)

- Every morning you get **one email or one page** in your existing `/cockpit/`.
- It lists up to 20 firms, with the score, the reasons and the draft. You choose Approve, Skip or Edit.
- Nothing is sent until you approve it. This keeps quality high, protects your sending reputation, and means you always know who has been contacted.

Once you trust the drafts, you could switch follow-ups (steps 2 and 3 of the sequence) to send without approval. I'd keep first emails approved by hand.

### 5. Send safely

- Send through **Resend** (you already use it) from a **separate subdomain**, such as `partners.settlementcheck.co.uk`, with SPF, DKIM and DMARC set up. If outreach ever gets marked as spam, your lead and email-code messages stay unaffected.
- **Limits:**
  - no more than 20 new firms a day;
  - stop at once on a reply, bounce or opt-out;
  - keep opted-out firms on a permanent do-not-contact list, which the ICO recommends.
- Replies go straight to your own inbox. The system only notes that a reply happened.

### 6 to 8. Sign up, verify, route

- **6. Sign up.** The email links to `/for-solicitors/` with the firm name and SRA number already filled in.
- **7. Verify.** The application lands in `solicitor_applications`, and the existing SRA watchdog checks their practising status.
- **8. Route.** You click **Approve to panel** in the cockpit, and the firm moves to `solicitor_panel` with its region, capacity and practice areas. From then on:
  - new leads route to the right firm automatically, using the existing `lead_claims` claim and expiry flow;
  - the supply balancer tells you where you're short of firms. That feeds step 2, so outreach focuses on the regions where leads are going unclaimed.

**This is the part that saves you the most time,** because you stop forwarding leads by hand.

---

## What gets built

**New Supabase tables** (business contact data only):
- `outreach_prospects`: firm, SRA number, organisation type, region, website, score, reasons, contact address, address type (generic or named), status, touches, last contact.
- `outreach_messages`: prospect, step, subject, body, approved at, sent at, Resend id, outcome.
- `outreach_suppression`: address or domain, reason, date. Never deleted.

**New jobs** (on the GitHub Actions schedule you already use):
- Weekly: refresh firms from the SRA API.
- Daily: score new firms, draft emails, send the approval list.
- Every 15 minutes: send approved emails within the daily cap.
- Resend webhook: record bounces, opt-outs and replies.

**Changes to existing code:**
- Pre-fill links on `/for-solicitors/`.
- An "Approve to panel" action in the cockpit.
- Turn on automatic routing once at least one firm is on the panel.

## Order of work

| Phase | What | You need to |
|---|---|---|
| 1 | Prospects table, SRA import, fit scoring, daily list. You still send from your own mailbox. | Register for the SRA data-sharing API. Get the FCA view. |
| 2 | Approval page, sending subdomain, 3-step sequence, opt-out and suppression | Add 3 DNS records for the subdomain. Give a postal address for the footer. |
| 3 | Pre-filled sign-up, approve-to-panel, automatic routing | Approve your first panel firms. |

Each phase runs your project's checks (`tsc`, `check:links`, `audit:copy`). The email templates go through `legal-compliance-auditor` and `conversion-copywriter` before first use.

## What this deliberately does not do

- Send anything you haven't approved (at least for first emails).
- Email sole practitioners or partnerships without consent.
- Use made-up figures, testimonials or "trusted by X firms" claims.
- Scrape directories or automate LinkedIn.

---

**Sources:**
- [SRA data sharing](https://www.sra.org.uk/sra/how-we-work/privacy-data-information/data-sharing/)
- [SRA attribution](https://www.sra.org.uk/sra/how-we-work/privacy-data-information/data-sharing/attribution/)
- [ICO: B2B marketing](https://ico.org.uk/for-organisations/direct-marketing-and-privacy-and-electronic-communications/business-to-business-marketing/)
- [FCA PERG 8.7A](https://handbook.fca.org.uk/handbook/PERG/8/7A.html)
- [FCA CMCOB 2.2](https://handbook.fca.org.uk/handbook/CMCOB/2/2.html)
- [RAO art. 89G](https://legislation.gov.uk/uksi/2001/544/article/89G/2022-06-06?view=plain)
