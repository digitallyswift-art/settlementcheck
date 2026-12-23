'use client';

/**
 * Content Workflow - diagram + plain-English explainer.
 *
 * The stages below mirror the compiled research-publisher graph
 * (research-publisher-graph.ts + topic-publisher-subgraph.ts).
 * A Mermaid snapshot of the same compiled graph lives at
 * docs/cockpit/content-workflow.md and is drift-tested in CI by
 * scripts/cockpit/generate-content-workflow-diagram.ts --check.
 */

import React from 'react';
import Link from 'next/link';
import VisualWorkflowDiagram, { type VisualWorkflowStage } from './VisualWorkflowDiagram';

const CONTENT_WORKFLOW_STAGES: VisualWorkflowStage[] = [
  {
    id: 'load_memory_and_queue',
    stepNumber: '1/7',
    title: 'Load memory & queue',
    subtitle: 'Reads Karpathy memory and seo_topic_queue',
    kind: 'code',
    reads: 'data/agent-memory/graph2 + seo_topic_queue + live site index',
    writes: 'Snapshot into parent state',
    handsOffTo: 'select_topics',
    plainEnglish:
      'Pure TypeScript (0 tokens). Picks up the playbook, the current queue, and the list of live routes so the dedupe step has everything it needs.',
  },
  {
    id: 'select_topics',
    stepNumber: '2/7',
    title: 'Select topics',
    subtitle: 'Picks up to 2 highest-priority queued topics',
    kind: 'code',
    reads: 'queueSnapshot + optional targetSlug',
    writes: 'selectedTopics[]',
    handsOffTo: 'topic_publisher_subgraph (fan-out) or stage_pr',
    plainEnglish:
      'Deterministic pick: the top queued slug by priority_score, or an explicit slug when triggered from the cockpit. Hard-capped at 2 guides per run.',
  },
  {
    id: 'dedupe_check',
    stepNumber: '3/7',
    title: 'Dedupe check',
    subtitle: 'Cannibalisation guard before any LLM spend',
    kind: 'code',
    reads: 'live site index + queueSnapshot + draft folder',
    writes: 'PROCEED_NEW_GUIDE, REDIRECT_TO_G1_ADDITIVE, or SKIP',
    handsOffTo: 'research_topic (or reject_or_redirect_topic)',
    plainEnglish:
      'Pure TypeScript. If token overlap with an existing live route is >=0.72, the topic is kicked back to Graph 1 as an additive FAQ and the slug is suppressed for 60 days.',
  },
  {
    id: 'research_topic',
    stepNumber: '4/7',
    title: 'Research topic',
    subtitle: 'GOV.UK statute + HMRC grounding',
    kind: 'llm',
    reads: 'GOV.UK Search + HMRC EIM + statute pack',
    writes: 'GuideResearchBrief',
    handsOffTo: 'draft_guide',
    plainEnglish:
      'LLM call grounded in legislation.gov.uk and HMRC EIM. Produces a brief tied to the April 2026 statutory caps.',
  },
  {
    id: 'draft_guide',
    stepNumber: '5/7',
    title: 'Draft guide',
    subtitle: 'Writes UK guide + FAQs',
    kind: 'llm',
    reads: 'GuideResearchBrief + playbook',
    writes: 'GuideDraftDocument',
    handsOffTo: 'compliance_and_critic_gate',
    plainEnglish:
      'LLM call. Writes a 900 to 1,400 word Answer-First UK guide with zero em dashes, zero US terms, and zero fabricated statistics.',
  },
  {
    id: 'compliance_and_critic_gate',
    stepNumber: '6/7',
    title: 'Compliance & critic gate',
    subtitle: 'Deterministic checks then adversarial critic',
    kind: 'code',
    reads: 'GuideDraftDocument',
    writes: 'APPROVE, PATCH_FIELDS (Loop 1 up to 2 retries), or REJECT_TOPIC',
    handsOffTo: 'render_bundle or patch_draft_fields',
    plainEnglish:
      'Runs the SRA, CAP code, anti-AI-quality and statutory checks first (0 tokens). The adversarial critic only runs when deterministic checks pass. A failed gate asks for a surgical patch, not a full rewrite.',
  },
  {
    id: 'human_signoff_gate',
    stepNumber: '7/7',
    title: 'Human sign-off',
    subtitle: 'Preview, then approve or reject',
    kind: 'human',
    reads: 'Vercel preview + READY_FOR_PR outcomes',
    writes: 'needs-human-signoff PR + Day 0 cohort on merge',
    handsOffTo: 'content.published handshake to SEO',
    plainEnglish:
      'Nothing goes live without your click. Approving opens the PR with the needs-human-signoff label; merging it triggers Day 0 baseline capture and the content.published handshake to the SEO segment.',
  },
];

export default function ContentWorkflowClient() {
  return (
    <div className="space-y-6">
      <header>
        <span className="font-mono text-[10px] font-bold uppercase tracking-[0.08em] text-[#D9603B]">
          Content Segment
        </span>
        <h1 className="font-serif text-2xl text-[#0B1F3A]">How new guides get shipped</h1>
        <p className="text-sm text-[#475569] mt-0.5">
          The research-publisher graph in plain English. Diagram and prose are generated
          from the compiled graph; drift is caught in CI.
        </p>
      </header>

      <section className="rounded-2xl bg-white border border-[#E5DFD3] p-4 sm:p-5 space-y-3">
        <h2 className="font-serif text-lg font-bold text-[#0B1F3A]">
          Four questions people ask first
        </h2>
        <dl className="space-y-3 text-sm text-[#0B1F3A]">
          <div>
            <dt className="font-serif font-bold">What triggers a new guide?</dt>
            <dd className="text-[#475569] mt-0.5">
              Either the Mon or Thu 07:00 UTC cron picks the highest-priority queued topic,
              or you trigger a specific slug from the topic queue. Each run is hard-capped
              at 2 new guides.
            </dd>
          </div>
          <div>
            <dt className="font-serif font-bold">Who writes it?</dt>
            <dd className="text-[#475569] mt-0.5">
              Two LLM nodes, in order: a research agent grounded in GOV.UK and HMRC sources,
              then a drafter agent that writes the UK guide and FAQs. Both run against
              deterministic guardrails before and after.
            </dd>
          </div>
          <div>
            <dt className="font-serif font-bold">How does it avoid cannibalising existing pages?</dt>
            <dd className="text-[#475569] mt-0.5">
              The dedupe check runs before any LLM spend. If token overlap with a live page
              is at or above 0.72, the topic is sent back to the SEO segment as an additive
              FAQ and the slug is suppressed for 60 days.
            </dd>
          </div>
          <div>
            <dt className="font-serif font-bold">What happens after it ships?</dt>
            <dd className="text-[#475569] mt-0.5">
              Merging the PR records a Day 0 baseline in seo_launch_cohorts and emits the
              content.published handshake to the SEO segment. Day 7, 14, 28 and 60
              checkpoints are tracked on the published page.
            </dd>
          </div>
        </dl>
      </section>

      <VisualWorkflowDiagram
        heading="Research-publisher graph"
        subheading="Parent graph (nodes 1 to 2 and 7) with the per-topic subgraph fanned out (nodes 3 to 6)"
        stages={CONTENT_WORKFLOW_STAGES}
      />

      <section className="rounded-2xl bg-white border border-[#E5DFD3] p-4 sm:p-5 space-y-3">
        <h2 className="font-serif text-lg font-bold text-[#0B1F3A]">
          Source of truth
        </h2>
        <ul className="list-disc list-inside text-sm text-[#475569] space-y-1">
          <li>
            Parent graph:{' '}
            <code className="font-mono text-[12px]">
              lib/agentic-engine/langgraph/research-publisher/research-publisher-graph.ts
            </code>
          </li>
          <li>
            Per-topic subgraph:{' '}
            <code className="font-mono text-[12px]">
              lib/agentic-engine/langgraph/research-publisher/topic-publisher-subgraph.ts
            </code>
          </li>
          <li>
            Mermaid snapshot:{' '}
            <code className="font-mono text-[12px]">docs/cockpit/content-workflow.md</code>{' '}
            (regenerate with{' '}
            <code className="font-mono text-[12px]">
              npx tsx scripts/cockpit/generate-content-workflow-diagram.ts
            </code>
            )
          </li>
        </ul>
        <div className="flex flex-wrap gap-2 pt-1">
          <Link
            href="/cockpit/content/queue/"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0B1F3A] bg-white border border-[#E5DFD3] hover:bg-[#F7F4EE] rounded-xl px-3 py-1.5"
          >
            Topic queue
          </Link>
          <Link
            href="/cockpit/content/published/"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0B1F3A] bg-white border border-[#E5DFD3] hover:bg-[#F7F4EE] rounded-xl px-3 py-1.5"
          >
            Published guides
          </Link>
        </div>
      </section>
    </div>
  );
}
