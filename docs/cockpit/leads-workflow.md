# Leads — case-dossier graph (auto-generated)

Snapshot of the Graph 4 Mermaid diagram as rendered by the LangGraph runtime.
Regenerate with: `npx tsx scripts/evals/case-dossier-graph-drift.ts --update`.

```mermaid
%%{init: {'flowchart': {'curve': 'linear'}}}%%
graph TD;
	__start__([<p>__start__</p>]):::first
	triage_statutory(triage_statutory)
	detect_captive_threat(detect_captive_threat)
	audit_contract_clauses(audit_contract_clauses)
	compute_market_benchmark(compute_market_benchmark)
	compile_and_lock_territory(compile_and_lock_territory)
	sra_compliance_gate(sra_compliance_gate)
	emit_verified_handshake(emit_verified_handshake)
	emit_supply_gap(emit_supply_gap)
	__end__([<p>__end__</p>]):::last
	__start__ --> triage_statutory;
	__start__ --> detect_captive_threat;
	__start__ --> audit_contract_clauses;
	__start__ --> compute_market_benchmark;
	audit_contract_clauses --> compile_and_lock_territory;
	compile_and_lock_territory --> sra_compliance_gate;
	compute_market_benchmark --> compile_and_lock_territory;
	detect_captive_threat --> compile_and_lock_territory;
	emit_supply_gap --> emit_verified_handshake;
	emit_verified_handshake --> __end__;
	triage_statutory --> compile_and_lock_territory;
	sra_compliance_gate -.-> emit_verified_handshake;
	sra_compliance_gate -. &nbsp;emit_both&nbsp; .-> emit_supply_gap;
	classDef default fill:#f2f0ff,line-height:1.2;
	classDef first fill-opacity:0;
	classDef last fill:#bfb6fc;
```
