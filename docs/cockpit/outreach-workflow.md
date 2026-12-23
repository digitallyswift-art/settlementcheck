# Outreach — outreach-graph (auto-generated)

Snapshot of the Outreach Mermaid diagram as rendered by the LangGraph runtime.
Regenerate with: `npx tsx scripts/evals/outreach-graph-drift.ts --update`.

```mermaid
%%{init: {'flowchart': {'curve': 'linear'}}}%%
graph TD;
	__start__([<p>__start__</p>]):::first
	load_prospect(load_prospect)
	verify_sra_status(verify_sra_status)
	score_fit(score_fit)
	draft_message(draft_message)
	compliance_gate(compliance_gate)
	human_approval(human_approval)
	send_and_log(send_and_log)
	await_reply(await_reply)
	__end__([<p>__end__</p>]):::last
	__start__ --> load_prospect;
	await_reply --> __end__;
	draft_message --> compliance_gate;
	score_fit --> draft_message;
	send_and_log --> await_reply;
	load_prospect -.-> verify_sra_status;
	load_prospect -.-> score_fit;
	load_prospect -.-> draft_message;
	load_prospect -.-> compliance_gate;
	load_prospect -.-> human_approval;
	load_prospect -.-> send_and_log;
	load_prospect -.-> await_reply;
	load_prospect -.-> __end__;
	verify_sra_status -.-> load_prospect;
	verify_sra_status -.-> score_fit;
	verify_sra_status -.-> draft_message;
	verify_sra_status -.-> compliance_gate;
	verify_sra_status -.-> human_approval;
	verify_sra_status -.-> send_and_log;
	verify_sra_status -.-> await_reply;
	verify_sra_status -.-> __end__;
	compliance_gate -.-> load_prospect;
	compliance_gate -.-> verify_sra_status;
	compliance_gate -.-> score_fit;
	compliance_gate -.-> draft_message;
	compliance_gate -.-> human_approval;
	compliance_gate -.-> send_and_log;
	compliance_gate -.-> await_reply;
	compliance_gate -.-> __end__;
	human_approval -.-> load_prospect;
	human_approval -.-> verify_sra_status;
	human_approval -.-> score_fit;
	human_approval -.-> draft_message;
	human_approval -.-> compliance_gate;
	human_approval -.-> send_and_log;
	human_approval -.-> await_reply;
	human_approval -.-> __end__;
	classDef default fill:#f2f0ff,line-height:1.2;
	classDef first fill-opacity:0;
	classDef last fill:#bfb6fc;
```
