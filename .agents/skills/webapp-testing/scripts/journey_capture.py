#!/usr/bin/env python3
"""
SettlementCheck journey capture (adapted for this project; not part of the upstream skill).

Opens the main employee journey at mobile and desktop sizes, saves screenshots and runs
read-only UK compliance and consumer-understanding checks on the rendered page.

It never types into the lead form, never requests an email code and never submits anything.
It refuses production hosts. Run it against a local dev server or a named test/preview host.

Usage (Windows, from the project root):
    py .agents/skills/webapp-testing/scripts/journey_capture.py --help
    py .agents/skills/webapp-testing/scripts/with_server.py --server "npm run dev" --port 3000 --timeout 120 -- \
        py .agents/skills/webapp-testing/scripts/journey_capture.py --base-url http://localhost:3000
"""

import argparse
import json
import os
import re
import sys
from datetime import datetime
from urllib.parse import urlparse

LOCAL_HOSTS = {"localhost", "127.0.0.1", "[::1]", "::1"}
TEST_LABELS = {"staging", "dev", "test", "qa", "sandbox", "preview"}
PRODUCTION_HOSTS = {"settlementcheck.co.uk", "www.settlementcheck.co.uk"}

VIEWPORTS = {
    "mobile-small": {"width": 360, "height": 740},   # common budget Android
    "mobile": {"width": 390, "height": 844},         # current iPhone
    "laptop-short": {"width": 1280, "height": 720},  # short laptop: sticky-card risk
    "desktop": {"width": 1440, "height": 900},
}

# Made-up figures only. No personal data. Matches the /results/ URL contract in app/results/ResultsClient.tsx.
SAMPLE_RESULTS = {
    "results-below-typical": "/results/?salary=42000&yearsNum=8&monthsNum=0&age=41&offer=12000"
                             "&offerIncludesNotice=true&reason=redundancy_individual&discrimination=no&jurisdiction=GB",
    "results-no-offer": "/results/?salary=30000&yearsNum=3&monthsNum=6&age=29&offer=0"
                        "&reason=redundancy_individual&discrimination=no&jurisdiction=GB",
}

DEFAULT_PAGES = {
    "home": "/",
    "calculator": "/calculator/",
    **SAMPLE_RESULTS,
    "guide-tribunal-awards": "/guides/employment-tribunal-average-awards-uk/",
    "guide-fair-offer": "/guides/is-my-settlement-offer-fair/",
}

# Rendered-text checks drawn from .agents/rules/brand-standards.md and engineering-standards.md.
# Each is a prompt for human review, not a legal verdict.
TEXT_CHECKS = [
    ("em-dash", r"\u2014", "Em dash in user-facing copy (brand-standards 2.1)."),
    ("ellipsis", r"\.\.\.|\u2026", "Ellipsis in UI copy (brand-standards 2.4)."),
    ("acas-attribution", r"\bACAS (guidance )?(recommends|says|advises|requires)\b",
     "Statement attributed to ACAS as a body (engineering-standards 5)."),
    ("acas-calculator", r"\bACAS Calculator\b", "'ACAS Calculator' naming (engineering-standards 5)."),
    ("unqualified-free-advice", r"\bfree (legal )?advice\b",
     "'Free advice' needs the capped-contribution qualification (brand-standards 2.3, CMA/DMCC)."),
    ("employer-pays-fees", r"employer (pays|covers) (the |your )?(legal )?fees",
     "Fee wording without qualification (brand-standards 2.3)."),
    ("prescriptive", r"(?<!if you )(?<!if i )\b(do not sign|don't sign|you should ask for|do not accept)\b(?! a settlement agreement\?| within)",
     "Prescriptive advice (brand-standards 2.8, SRA)."),
    ("banned-cta", r"^(submit|click here|get started|learn more)$", "Banned CTA label (brand-standards 6)."),
    ("banned-words", r"\b(don't worry|reach out|leverage|essentially|basically|delve|low-ball|lowball)\b",
     "Banned buzzword (brand-standards 2.4)."),
    ("us-terms", r"\b(lawyer|attorney|layoff|severance package|labor court)\b", "US term (brand-standards 2.2)."),
    ("fair-verdict", r"\b(your offer is (fair|unfair)|recover what you are owed)\b",
     "Declares fairness or promises recovery (legal-compliance-auditor FCA traps)."),
]

PAGE_PROBE_JS = r"""
() => {
  const visible = el => {
    const r = el.getBoundingClientRect();
    const s = getComputedStyle(el);
    return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none';
  };
  const out = {};

  // Interactive targets smaller than 44x44 CSS px (WCAG 2.5.8 minimum is 24px; 44px is the
  // comfortable thumb size we aim for on mobile). Inline text links are excluded.
  const inBanner = el => !!el.closest('[role=dialog], [aria-label*="ookie"], [class*="ookie"], [id*="ookie"]');
  out.smallTargets = [...document.querySelectorAll('button, [role=button], input:not([type=hidden]), select, a.btn, a[class*="btn"]')]
    .filter(visible)
    .filter(el => !inBanner(el))
    .map(el => ({ el, r: el.getBoundingClientRect() }))
    .filter(({ r }) => r.width < 44 || r.height < 44)
    .slice(0, 15)
    .map(({ el, r }) => `${el.tagName.toLowerCase()} "${(el.innerText || el.value || el.getAttribute('aria-label') || '').trim().slice(0, 40)}" ${Math.round(r.width)}x${Math.round(r.height)}`);

  // Pre-ticked consent boxes (UK GDPR: consent must be an active opt-in).
  out.preTickedConsent = [...document.querySelectorAll('input[type=checkbox]')]
    .filter(cb => cb.checked)
    .map(cb => (cb.closest('label')?.innerText || cb.id || 'checkbox').trim().slice(0, 80));

  // Inputs without an accessible label.
  out.unlabelledInputs = [...document.querySelectorAll('input:not([type=hidden]), select, textarea')]
    .filter(visible)
    .filter(el => !(el.labels && el.labels.length) && !el.getAttribute('aria-label') && !el.getAttribute('aria-labelledby'))
    .map(el => el.name || el.id || el.type);

  // Green-ish colours in use (brand: never green). Hue 90-160, saturation > 25%.
  const toHsl = (r, g, b) => {
    r /= 255; g /= 255; b /= 255;
    const max = Math.max(r, g, b), min = Math.min(r, g, b);
    let h = 0, s = 0; const l = (max + min) / 2;
    if (max !== min) {
      const d = max - min;
      s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
      h = max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
      h *= 60;
    }
    return [h, s];
  };
  const greens = new Set();
  for (const el of [...document.querySelectorAll('body *')].filter(visible).slice(0, 3000)) {
    const s = getComputedStyle(el);
    for (const c of [s.color, s.backgroundColor, s.borderTopColor]) {
      const m = c.match(/rgba?\((\d+), (\d+), (\d+)(?:, ([\d.]+))?\)/);
      if (!m || (m[4] !== undefined && parseFloat(m[4]) === 0)) continue;
      const [h, sat] = toHsl(+m[1], +m[2], +m[3]);
      if (h >= 90 && h <= 160 && sat > 0.25) greens.add(c);
    }
  }
  out.greenColours = [...greens].slice(0, 10);

  // Lead card position relative to the first viewport and to the verdict.
  const card = document.getElementById('solicitor-intake-card');
  const verdict = document.querySelector('[aria-label="Your settlement verdict"]');
  if (card) {
    const r = card.getBoundingClientRect();
    const fields = [...card.querySelectorAll('input:not([type=hidden]):not([type=checkbox]), select, textarea')].filter(visible);
    out.leadCard = {
      topPx: Math.round(r.top + window.scrollY),
      inFirstScreen: r.top < window.innerHeight,
      visibleFieldsThisStep: fields.length,
      innerScroll: card.parentElement && card.parentElement.scrollHeight > card.parentElement.clientHeight + 2,
      shownBeforeVerdict: verdict ? (card.compareDocumentPosition(verdict) & Node.DOCUMENT_POSITION_FOLLOWING) > 0 : null,
    };
  }

  // Primary submit buttons that sit below the fold inside a scrolling container.
  out.buttons = [...document.querySelectorAll('button[type=submit], a.btn-accent')]
    .filter(visible).slice(0, 10)
    .map(b => (b.innerText || '').trim().slice(0, 50));

  // Cookie banner reported once, separately (ICO: reject must be as easy as accept).
  out.cookieBanner = [...document.querySelectorAll('button')].filter(visible).filter(inBanner)
    .map(b => { const r = b.getBoundingClientRect(); return `"${(b.innerText || '').trim().slice(0, 30)}" ${Math.round(r.width)}x${Math.round(r.height)}`; });

  out.text = document.body.innerText;
  out.horizontalOverflow = document.documentElement.scrollWidth > window.innerWidth + 1;
  return out;
}
"""


def host_allowed(url: str, extra_hosts: list[str]) -> tuple[bool, str]:
    host = (urlparse(url).hostname or "").lower()
    if host in PRODUCTION_HOSTS:
        return False, f"{host} is production. This skill only runs against local or named test hosts."
    if host in LOCAL_HOSTS or host.endswith(".localhost") or host.endswith(".test"):
        return True, ""
    if host in [h.lower() for h in extra_hosts]:
        labels = host.split(".")[:-1]
        if any(lbl in TEST_LABELS or any(lbl.startswith(t + "-") or lbl.endswith("-" + t) for t in TEST_LABELS) for lbl in labels):
            return True, ""
        return False, f"{host} has no test label ({', '.join(sorted(TEST_LABELS))}) in its name."
    return False, f"{host} is not local. Pass it with --allow-host only if the user named it as a test or preview host."


def run(args) -> int:
    ok, why = host_allowed(args.base_url, args.allow_host)
    if not ok:
        print(f"Refused: {why}")
        return 2

    try:
        from playwright.sync_api import sync_playwright
    except ImportError:
        print("Playwright is not installed. Run: py -m pip install playwright && py -m playwright install chromium")
        return 3

    def safe_name(path: str) -> str:
        # Windows forbids ? & = : in file names; keep the route part readable.
        route = path.split("?")[0].strip("/").replace("/", "-") or "home"
        return route + ("-q" + str(abs(hash(path)) % 10000) if "?" in path else "")

    for p in args.pages or []:
        if not p.startswith("/"):
            print(f"Refused page '{p}': paths must start with '/'. In Git Bash, set MSYS_NO_PATHCONV=1 so it isn't turned into a Windows path.")
            return 2
    pages = DEFAULT_PAGES if not args.pages else {safe_name(p): p for p in args.pages}
    viewports = {k: VIEWPORTS[k] for k in args.viewports}
    stamp = datetime.now().strftime("%Y%m%d-%H%M%S")
    out_dir = os.path.join(args.out, stamp)
    os.makedirs(out_dir, exist_ok=True)

    report = {"base_url": args.base_url, "created": stamp, "results": []}
    with sync_playwright() as p:
        browser = p.chromium.launch(headless=True)
        for vp_name, vp in viewports.items():
            is_mobile = vp["width"] < 768
            ctx = browser.new_context(viewport=vp, is_mobile=is_mobile, has_touch=is_mobile,
                                      locale="en-GB", timezone_id="Europe/London",
                                      reduced_motion="reduce" if args.reduced_motion else "no-preference")
            for name, path in pages.items():
                page = ctx.new_page()
                console = []
                page.on("console", lambda m: console.append(f"[{m.type}] {m.text}") if m.type in ("error", "warning") else None)
                page.on("pageerror", lambda e: console.append(f"[pageerror] {e}"))
                url = args.base_url.rstrip("/") + path
                entry = {"page": name, "viewport": vp_name, "url": path, "issues": []}
                try:
                    page.goto(url, wait_until="networkidle", timeout=60000)
                    page.wait_for_timeout(600)
                    base = os.path.join(out_dir, f"{name}__{vp_name}")
                    page.screenshot(path=base + "__first-screen.png")
                    page.screenshot(path=base + "__full.png", full_page=True)
                    probe = page.evaluate(PAGE_PROBE_JS)
                    text = probe.pop("text", "")
                    for check_id, pattern, why_text in TEXT_CHECKS:
                        flags = re.IGNORECASE | (re.MULTILINE if check_id == "banned-cta" else 0)
                        hits = []
                        for m in re.finditer(pattern, text, flags):
                            ctx_text = text[max(0, m.start() - 80): m.end() + 80].replace("\n", " ").strip()
                            if ctx_text not in hits:
                                hits.append(ctx_text)
                        if hits:
                            entry["issues"].append({"check": check_id, "why": why_text, "found": hits[:5]})
                    if probe["preTickedConsent"]:
                        entry["issues"].append({"check": "pre-ticked-consent", "why": "Consent must be an active opt-in (UK GDPR).", "found": probe["preTickedConsent"]})
                    if probe["greenColours"]:
                        entry["issues"].append({"check": "green", "why": "Brand never uses green.", "found": probe["greenColours"]})
                    if probe["unlabelledInputs"]:
                        entry["issues"].append({"check": "unlabelled-input", "why": "Every field needs a label (WCAG 1.3.1, 4.1.2).", "found": probe["unlabelledInputs"]})
                    if is_mobile and probe["smallTargets"]:
                        entry["issues"].append({"check": "small-tap-target", "why": "Under 44px on mobile.", "found": probe["smallTargets"]})
                    if probe["horizontalOverflow"]:
                        entry["issues"].append({"check": "horizontal-scroll", "why": "Page scrolls sideways at this width.", "found": [vp_name]})
                    lc = probe.get("leadCard")
                    if lc:
                        if lc["shownBeforeVerdict"]:
                            entry["issues"].append({"check": "form-before-result", "why": "Lead form appears before the result (hard stop in CLAUDE.md).", "found": [lc]})
                        if lc["visibleFieldsThisStep"] > 5:
                            entry["issues"].append({"check": "too-many-fields", "why": "More than 5 fields (hard stop).", "found": [lc["visibleFieldsThisStep"]]})
                        if lc["innerScroll"] and not is_mobile:
                            entry["issues"].append({"check": "card-inner-scroll", "why": "Lead card scrolls inside its own box; the button may be hidden.", "found": [vp_name]})
                    entry["lead_card"] = lc
                    entry["cookie_banner"] = probe.get("cookieBanner", [])
                    entry["buttons"] = probe["buttons"]
                except Exception as exc:  # noqa: BLE001 - report and move on
                    entry["issues"].append({"check": "load-failed", "why": str(exc)[:300], "found": []})
                entry["console"] = console[:20]
                report["results"].append(entry)
                page.close()
            ctx.close()
        browser.close()

    report_path = os.path.join(out_dir, "report.json")
    with open(report_path, "w", encoding="utf-8") as f:
        json.dump(report, f, indent=2, ensure_ascii=False)

    total = sum(len(r["issues"]) for r in report["results"])
    print(f"Captured {len(report['results'])} page views into {os.path.abspath(out_dir)}")
    for r in report["results"]:
        if r["issues"]:
            print(f"- {r['page']} @ {r['viewport']}: " + ", ".join(i["check"] for i in r["issues"]))
    print(f"{total} item(s) to review. Full detail: {os.path.abspath(report_path)}")
    return 0


def main() -> int:
    ap = argparse.ArgumentParser(description="Screenshot the SettlementCheck journey and run read-only UK compliance checks.")
    ap.add_argument("--base-url", default="http://localhost:3000", help="Local dev server or named test host (default: http://localhost:3000)")
    ap.add_argument("--allow-host", action="append", default=[], help="Extra test/preview host the user named, e.g. preview-abc.vercel.app")
    ap.add_argument("--pages", nargs="*", help="Paths to capture (default: home, calculator, two sample results, two guides)")
    ap.add_argument("--viewports", nargs="*", default=list(VIEWPORTS), choices=list(VIEWPORTS))
    ap.add_argument("--reduced-motion", action="store_true", help="Emulate prefers-reduced-motion: reduce")
    ap.add_argument("--out", default="test-results/webapp-testing", help="Output folder (git-ignored)")
    return run(ap.parse_args())


if __name__ == "__main__":
    sys.exit(main())
