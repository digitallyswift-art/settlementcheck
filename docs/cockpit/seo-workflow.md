# SEO workflow diagram

Generated from the compiled SEO LangGraph via
`scripts/cockpit/verify-seo-workflow-stages.ts`. Do not edit by hand.

```mermaid
%%{init: {'flowchart': {'curve': 'linear'}}}%%
graph TD;
	__start__([<p>__start__</p>]):::first
	pull_and_cluster(pull_and_cluster)
	opportunity_subgraph(opportunity_subgraph)
	aggregate_and_stage(aggregate_and_stage)
	__end__([<p>__end__</p>]):::last
	__start__ --> pull_and_cluster;
	aggregate_and_stage --> __end__;
	opportunity_subgraph --> aggregate_and_stage;
	pull_and_cluster -.-> opportunity_subgraph;
	pull_and_cluster -.-> aggregate_and_stage;
	classDef default fill:#f2f0ff,line-height:1.2;
	classDef first fill-opacity:0;
	classDef last fill:#bfb6fc;

```
