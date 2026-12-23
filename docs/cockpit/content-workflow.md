# Content segment workflow (research-publisher graph)

_Auto-generated from `buildResearchPublisherGraph().getGraphAsync().drawMermaid()` on 2026-12-23._
_Regenerate with `npx tsx scripts/cockpit/generate-content-workflow-diagram.ts`._

```mermaid
%%{init: {'flowchart': {'curve': 'linear'}}}%%
graph TD;
	__start__([<p>__start__</p>]):::first
	load_memory_and_queue(load_memory_and_queue)
	select_topics(select_topics)
	topic_publisher_subgraph(topic_publisher_subgraph)
	human_signoff_gate(human_signoff_gate)
	stage_pr_metadata_and_telemetry(stage_pr_metadata_and_telemetry)
	__end__([<p>__end__</p>]):::last
	__start__ --> load_memory_and_queue;
	human_signoff_gate --> stage_pr_metadata_and_telemetry;
	load_memory_and_queue --> select_topics;
	stage_pr_metadata_and_telemetry --> __end__;
	topic_publisher_subgraph --> human_signoff_gate;
	select_topics -.-> topic_publisher_subgraph;
	select_topics -.-> stage_pr_metadata_and_telemetry;
	classDef default fill:#f2f0ff,line-height:1.2;
	classDef first fill-opacity:0;
	classDef last fill:#bfb6fc;
```
