---
name: webapp-testing
description: Screenshots and tests the SettlementCheck site on a local dev server (or a named test/preview host) with Playwright, at mobile and desktop sizes, and runs read-only UK compliance and consumer-understanding checks on the rendered pages. Use to get before/after evidence for design and CRO changes, debug UI behaviour or read browser console errors. Do NOT use against production, to submit leads, or to request OTP codes.
license: Apache 2.0. Adapted from anthropics/skills webapp-testing. Complete terms in LICENSE.txt, changes in NOTICE.md
---

# Web Application Testing (SettlementCheck edition)

Playwright, driven from Python, for seeing the employee journey the way a stressed person on a phone sees it. It also checks the rendered page against the rules that keep us honest with that person.

## Ground rules (read before running anything)

1. **Local or named test hosts only.** `localhost`, `127.0.0.1`, `[::1]`, `*.localhost`, `*.test`, or a host the user named in chat whose name carries a test label (`staging`, `dev`, `test`, `qa`, `sandbox`, `preview`). The scripts refuse `settlementcheck.co.uk`.
2. **Never submit a lead and never request an email code.** The OTP flow emails real inboxes and writes to `leads`. If a test genuinely needs the lead pipeline, stop and ask the user. The pipeline has an `isTest` flag (`lib/leads/lead-ingestion-service.ts`), but using it is the user's call.
3. **Made-up data only.** Use `name@example.com` (a reserved domain) and Ofcom drama numbers (`07700 900000` to `07700 900999`). Never type anyone's real details, even the user's.
4. **Read-only checks are prompts, not verdicts.** A flagged phrase goes to the `legal-compliance-auditor` skill or the `legal-reviewer` agent, and copy goes to `conversion-copywriter`. The script does not decide what is lawful.
5. **Outputs stay local.** Screenshots go to `test-results/webapp-testing/` (git-ignored). Don't commit them, and don't upload them anywhere without asking.

## Quick start (Windows, from the project root)

Python is `py` on this machine. One-time setup:

```powershell
py -m pip install playwright
py -m playwright install chromium
```

Capture the whole journey (it starts and stops the dev server for you):

```powershell
py .agents/skills/webapp-testing/scripts/with_server.py --server "npm run dev" --port 3000 --timeout 120 -- py .agents/skills/webapp-testing/scripts/journey_capture.py
```

If `npm run dev` is already running, just run `journey_capture.py`. When passing `--pages` from Git Bash, prefix the command with `MSYS_NO_PATHCONV=1`, otherwise `/how-it-works/` is rewritten into a Windows folder path. Always run any script with `--help` first. The scripts are meant to be called directly without reading their source.

## What `journey_capture.py` does

- Opens home, `/calculator/`, two `/results/` states (below the typical range, and no offer) built from made-up URL figures, and the two biggest guides.
- Uses four screen sizes: `mobile-small` 360×740, `mobile` 390×844, `laptop-short` 1280×720 and `desktop` 1440×900. It runs in an `en-GB` locale on London time.
- Saves a first-screen and a full-page screenshot of each, plus `report.json`.
- Flags:

| Check | Source rule |
|---|---|
| Em dash, ellipsis, banned buzzwords, US terms, banned CTA labels | `brand-standards.md` §2, §6 |
| ACAS attributed as a body, "ACAS Calculator" | `engineering-standards.md` §5 |
| "Free advice" or "employer pays the fees" without the qualification | `brand-standards.md` §2.3 (CMA, DMCC Act 2024) |
| Prescriptive advice ("do not sign", "you should ask for") | `brand-standards.md` §2.8 (SRA) |
| Declaring an offer fair or unfair, or promising recovery | `legal-compliance-auditor` (FCA claims management, Consumer Duty) |
| Pre-ticked consent boxes | UK GDPR (consent is an active opt-in) |
| Green colours in use | Brand |
| Unlabelled fields | WCAG 2.2 AA 1.3.1 / 4.1.2 |
| Tap targets under 44px on mobile | Comfortable thumb size (WCAG 2.5.8 minimum is 24px) |
| Sideways scrolling | Mobile layout |
| Lead form shown before the result, more than 5 fields, desktop card scrolling inside its own box | `CLAUDE.md` hard stops, Phase 11 audit |

## Consumer understanding lens (use when reviewing the screenshots)

These are the questions to ask of every screenshot. They are the outcomes the FCA Consumer Duty (PRIN 2A) describes. Whether the Duty applies to SettlementCheck depends on its regulatory status, so that question goes to `legal-compliance-auditor`. They are good design questions either way.

- **Understanding:** could someone in shock say, in one sentence, what their figures mean and what happens if they press the button?
- **Price and value:** is every mention of cost accurate and qualified? Is the capped employer contribution explained, and is "no fee to enquire" true?
- **Support:** is there an obvious way to change their answers, go back, or stop, without re-entering anything?
- **Avoiding foreseeable harm:**
  - No fake urgency, countdowns or invented social proof.
  - No promise of a solicitor, call or response time that we can't guarantee today.
  - No wording that pushes someone to sign or reject an offer.
- **Vulnerability:** does it still work on a small phone, with large text, with reduced motion and with a keyboard only?

## Writing your own scripts

For anything `journey_capture.py` doesn't cover:

```python
from playwright.sync_api import sync_playwright

with sync_playwright() as p:
    browser = p.chromium.launch(headless=True)
    page = browser.new_page(viewport={"width": 390, "height": 844}, locale="en-GB")
    page.goto("http://localhost:3000/calculator/")
    page.wait_for_load_state("networkidle")  # wait for React to hydrate before reading the DOM
    page.screenshot(path="test-results/webapp-testing/calculator.png", full_page=True)
    browser.close()
```

- **Look first, then act.** Take a screenshot or list the buttons, links and inputs (see `examples/element_discovery.py`) before choosing selectors.
- Prefer `role=` and `text=` selectors, and the existing ids (`#solicitor-intake-card`, `#sc-personal-email`).
- Never read the DOM before `networkidle` on this Next.js app.
- The upstream `examples/` are unchanged generic patterns. Swap their `/tmp` and `/mnt/user-data` paths for `test-results/webapp-testing/`. Don't copy the form-submit example against this site.

## Files

- `scripts/with_server.py`: starts one or more servers, waits for the port, runs your command, then stops them. On Windows it stops the whole process tree.
- `scripts/journey_capture.py`: SettlementCheck journey screenshots and checks. New.
- `examples/`: upstream generic patterns.
- `LICENSE.txt`, `NOTICE.md`: licence and change log.
