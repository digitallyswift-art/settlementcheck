# Cockpit access

Two roles. The server decides, and the browser only hides what would not work.

| | Admin | Viewer |
| --- | --- | --- |
| Set in | `ADMIN_EMAILS` | `COCKPIT_VIEWER_EMAILS` |
| Inbox, analytics, SEO, content, system map, job traces | Yes | Yes, read-only |
| How each graph works (Workflow pages) | Yes | Yes |
| Enquiries, firms, prospects | Yes | No |
| Approve, publish, erase, close | Yes | No |

Both settings are comma-separated lists of email addresses, held in Vercel and never in this repository.

## Invite someone to look around

1. In Vercel, open the project, then Settings, then Environment Variables.
2. Add their address to `COCKPIT_VIEWER_EMAILS` for Production, then redeploy.
3. Send them `https://settlementcheck.co.uk/cockpit/`. They choose **Sign in with Google**.

If their address is not a Google account, add them in Firebase (Authentication, Users, Add user).
They sign in with that password, and are asked to confirm the address first.

To remove someone, take the address off the list and redeploy.

## One-time Firebase setting

Google sign-in only works from web addresses Firebase knows. In the Firebase console, open
Authentication, Settings, Authorised domains, and add `settlementcheck.co.uk`.

## How a request is checked

```mermaid
flowchart LR
  R[Request] --> M[middleware.ts]
  M --> I[cockpit-identity.ts<br/>who is this?]
  I --> P[cockpit-access.ts<br/>what may they open?]
  P -->|page, no role| S[Sign-in screen]
  P -->|page, viewer| X[Owner-only notice]
  P -->|API, not allowed| F[401 or 403]
  P -->|allowed| H[Page or route]
  H --> G[Second check beside the data]
```

- Viewer access is an allowlist, so a new page or endpoint is closed to viewers until it is added.
- Pages are checked before they render, so a blocked visitor's response never contains records.
- Figures drawn from enquiries are left out for viewers. With few enquiries, totals can reveal a person.
- An address counts only once it is verified, so registering someone else's email gains nothing.
- `scripts/evals/cockpit-access-evals.ts` reads every route on disk and fails if one has no check.

## Paused parts

`lib/introductions.ts` holds one switch. While it is `false`, messages that exist only to introduce
people to solicitors are not sent or processed, CRM and Outreach show as paused, and their scheduled
jobs do not run. SEO, content and system messages carry on.
