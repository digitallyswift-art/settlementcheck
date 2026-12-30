# SettlementCheck

A free calculator that helps UK employees understand a settlement agreement or redundancy offer, and
the owner's cockpit that runs the site behind it.

**Live site:** [settlementcheck.co.uk](https://settlementcheck.co.uk/)

## What is in here

**The public site.** Settlement, redundancy, dismissal, tax and protective award calculators, with
guides. All statutory figures come from plain TypeScript (`lib/calculations.ts`,
`lib/statutory-rates.ts`), never from a language model.

**The cockpit.** A private dashboard where AI agents propose work and a person decides.

```mermaid
flowchart LR
  SEO[SEO graph]
  CON[Research and guide graph]
  SEO -->|missing topic| LOG[(Handshake log)]
  CON -->|guide published| LOG
  SEO --> IN[Action inbox]
  CON --> IN
  IN --> P{Person decides}
  P -->|approve| PR[Pull request or live change]
  P -->|reject with a reason| MEM[Memory the agents read next time]
```

The SEO and guide graphs write to the log, and two daily jobs read it back. One makes sure each missing
topic is in the guide queue. The other checks that each published guide has its search results tracked.
Both are safe to run twice. If a job hits an error, the message goes back in the queue and the scheduled
run fails, so it gets seen.

Two more graphs, for preparing enquiries and contacting law firms, are built and paused. The site
stopped introducing people to solicitors in December 2026 while a regulatory question is open.

## Design choices worth a look

| Choice | Where |
| --- | --- |
| Agent workflows as LangGraph state graphs, with checks that the diagrams still match the code | `lib/agentic-engine/langgraph/`, `scripts/evals/` |
| Sections send each other typed messages through one log. A message that fails its check is kept and shown, never dropped | `lib/cockpit/handshakes/` |
| Several AI providers behind one gateway, with failover | `lib/ai/gateway.ts` |
| Nothing is published until a person approves it | `app/cockpit/` |
| Read-only guest access, decided on the server and closed by default | [docs/cockpit/access.md](docs/cockpit/access.md) |
| One switch turns a regulated feature off everywhere | `lib/introductions.ts` |

## Stack

Next.js 14, TypeScript, Tailwind CSS, Supabase, Firebase Authentication, LangGraph, Vercel and GitHub
Actions.

## Run it

```bash
npm install
npm run dev      # http://localhost:3000
npm run verify   # types, evals, copy, titles and links
```

To open the cockpit locally without Firebase, set `DEV_PASSKEY` in `.env.local` and enter it on the
sign-in screen. It works in development only.
