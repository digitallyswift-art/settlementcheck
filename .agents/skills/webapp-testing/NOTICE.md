# Notice

This skill is adapted from `skills/webapp-testing` in the anthropics/skills repository (Apache License 2.0, see LICENSE.txt). Downloaded and reviewed on 2026-12-19.

Changes made for SettlementCheck:

- `SKILL.md` rewritten: local and test hosts only, no lead submission or OTP requests, made-up data rules, UK compliance checks, a consumer-understanding review lens and Windows (`py`) commands.
- `scripts/journey_capture.py` added (new file).
- `scripts/with_server.py`: on Windows, stops the whole server process tree (`taskkill /T`), because `terminate()` left `next dev` running on port 3000.
- `examples/*` and `LICENSE.txt` are unchanged.
