/**
 * SettlementCheck Autonomous Agentic Engine (lib/agentic-engine)
 * Phase 1: Tool-Calling Core & Solicitor Pre-Flight Dossier Architecture
 * Phase 4: Autonomous SEO & Conversion Actuator Engine
 */

export * from './types';
export * from './tools';
export * from './guardrails/sra-boundary-guard';
export * from './guardrails/cap-code-claims-guard';
export * from './guardrails/anti-ai-quality-guard';
export * from './guardrails/seo-blast-radius-guard';

// Matter & Case Intake Workers (Phase 1)
export * from './workers/triage-worker';
export * from './workers/captive-threat-worker';
export * from './workers/clause-risk-worker';
export * from './workers/benchmark-worker';
export * from './workers/crm-dispatch-worker';
export * from './workers/sla-watchdog-worker';
export * from './workers/unclaimed-matter-alert-worker';
export * from './workers/sra-practising-watchdog-worker';
export * from './workers/territorial-supply-balancer-worker';

// Autonomous SEO, CRO & Reliability Workers (Phase 4+)
export * from './workers/seo-opportunity-worker';
export * from './workers/seo-copy-worker';
export * from './workers/legal-compliance-worker';
export * from './workers/seo-actuator-worker';
export * from './workers/seo-degradation-watchdog-worker';
export * from './workers/ga4-opportunity-worker';
export * from './workers/statutory-drift-worker';
export * from './workers/synthetic-canary-worker';

// Orchestrators
export * from './orchestrator/engine';
export * from './orchestrator/seo-workflow-orchestrator';

// Specialized Multi-Agent Fleet
export * from './agents/seo-architect-agent';
export * from './agents/conversion-copywriter-agent';
export * from './agents/legal-compliance-auditor-agent';
export * from './agents/statutory-auditor-agent';
export * from './agents/anti-ai-quality-guard';
export * from './agents/adversarial-seo-head-agent';
export * from './agents/adversarial-cro-agent';

// Core Services
export * from './services/gsc-client';
export * from './services/autonomous-seo-actions';
export * from './services/seo-storage-service';
export * from './services/seo-actuator-service';
export * from './services/safe-fs';
