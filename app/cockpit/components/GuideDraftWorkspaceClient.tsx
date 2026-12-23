'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useAuth } from '@/lib/firebase/auth-context';
import type { CockpitJobRecord } from '@/lib/agentic-engine/services/cockpit-jobs-service';
import type { PendingGuideReview } from '@/lib/agentic-engine/services/github-editorial-service';
import type { SeoTopicQueueRecord } from '@/lib/agentic-engine/types';
import type { WorkflowMapApiResponse } from '../types';
import LiveJobTracePanel from './LiveJobTracePanel';
import VisualWorkflowDiagram, { type VisualWorkflowStage } from './VisualWorkflowDiagram';
import { ExternalLinkIcon, PlayIcon, RefreshIcon } from './CockpitIcons';

const REVISION_PRESETS: Array<{ label: string; instruction: string }> = [
  {
    label: 'Warmer UK tone',
    instruction: 'Make the opening and headings warmer, calmer, and more reassuring for a stressed UK employee.',
  },
  {
    label: 'Add worked £ example',
    instruction: 'Add a clear worked UK £ example showing how tax-free compensation, notice pay, and statutory figures fit together.',
  },
  {
    label: 'Shorten intro',
    instruction: 'Tighten the introduction and Answer-First summary so busy readers get the key UK rule in 2 crisp sentences.',
  },
  {
    label: 'Stronger FAQs',
    instruction: 'Add 2 practical, real-world employee FAQs covering common worries people search for on this topic.',
  },
];

export default function GuideDraftWorkspaceClient({ slug }: { slug: string }) {
  const { getIdToken } = useAuth();
  const searchParams = useSearchParams();
  const initialJobId = searchParams?.get('job') || null;

  const [workflowData, setWorkflowData] = useState<WorkflowMapApiResponse | null>(null);
  const [activeJobId, setActiveJobId] = useState<string | null>(initialJobId);
  const [latestJob, setLatestJob] = useState<CockpitJobRecord | null>(null);
  const [articleJobs, setArticleJobs] = useState<CockpitJobRecord[]>([]);
  const [showJobsPanel, setShowJobsPanel] = useState<boolean>(Boolean(initialJobId));
  const [isLoading, setIsLoading] = useState(true);
  const [provider, setProvider] = useState<'auto' | 'gemini' | 'anthropic'>('auto');

  const [isStartingDraft, setIsStartingDraft] = useState(false);
  const [revisionText, setRevisionText] = useState('');
  const [rememberInPlaybook, setRememberInPlaybook] = useState(false);
  const [isSendingRevision, setIsSendingRevision] = useState(false);
  const [isPublishing, setIsPublishing] = useState(false);
  const [isRejecting, setIsRejecting] = useState(false);
  const [confirmAction, setConfirmAction] = useState<'publish' | 'reject' | null>(null);
  const [publishedResult, setPublishedResult] = useState<{
    liveUrl: string;
    prNumber: number;
    message: string;
  } | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = useState<{ text: string; liveUrl?: string } | null>(null);
  const lastCompletedJobRef = React.useRef<string | null>(null);

  const loadWorkspace = useCallback(async () => {
    setIsLoading(true);
    try {
      const token = await getIdToken();
      const headers: Record<string, string> = {};
      if (token) headers['Authorization'] = `Bearer ${token}`;

      const [wfRes, jobsRes] = await Promise.all([
        fetch(`/api/cockpit/workflow-map/?_t=${Date.now()}`, { headers, cache: 'no-store' }),
        fetch(`/api/cockpit/jobs/?slug=${encodeURIComponent(slug)}&limit=15`, {
          headers,
          cache: 'no-store',
        }),
      ]);

      const wfJson = (await wfRes.json()) as WorkflowMapApiResponse;
      if (wfRes.ok && wfJson.success) {
        setWorkflowData(wfJson);
      } else {
        setActionError(wfJson.error || `Failed to load guide workspace (HTTP ${wfRes.status}).`);
      }

      if (jobsRes.ok) {
        const jobsJson = await jobsRes.json();
        const jobs = (jobsJson.jobs || []) as CockpitJobRecord[];
        setArticleJobs(jobs);
        if (jobs.length > 0) {
          setLatestJob(jobs[0]);
          const runningJob = jobs.find((j) => j.status === 'QUEUED' || j.status === 'RUNNING');
          setActiveJobId((prev) => prev || (runningJob ? runningJob.id : null));
        }
      }
    } catch (err: any) {
      setActionError(err?.message || 'Network error loading guide workspace.');
    } finally {
      setIsLoading(false);
    }
  }, [getIdToken, slug]);

  useEffect(() => {
    loadWorkspace();
  }, [loadWorkspace]);

  const queueItem: SeoTopicQueueRecord | null =
    workflowData?.topicQueue.items.find((i) => i.slug === slug) || null;
  const prReview: PendingGuideReview | null =
    workflowData?.editorial?.pendingGuideReviews.find((r) => r.slug === slug) || null;
  const canControlGithub = workflowData?.editorial?.canControlGithub ?? false;

  const primaryQuery = queueItem?.primary_query || prReview?.title || slug.replace(/-/g, ' ');

  const handleStartDraft = async () => {
    setIsStartingDraft(true);
    setActionError(null);
    setActionSuccess(null);
    try {
      const token = await getIdToken();
      const res = await fetch('/api/cockpit/workflow-map/editorial/', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          action: 'trigger_draft',
          slug,
          query: primaryQuery,
          provider,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        setActionError(json.error || `Failed to start drafting (HTTP ${res.status}).`);
        return;
      }
      if (json.jobId) {
        setActiveJobId(json.jobId);
      }
      setActionSuccess({ text: json.message });
    } catch (err: any) {
      setActionError(err?.message || 'Network error starting draft.');
    } finally {
      setIsStartingDraft(false);
    }
  };

  const handleSubmitRevision = async () => {
    if (!prReview || revisionText.trim().length < 5) return;
    setIsSendingRevision(true);
    setActionError(null);
    setActionSuccess(null);
    try {
      const token = await getIdToken();
      const res = await fetch('/api/cockpit/workflow-map/editorial/', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          action: 'request_revision',
          branchName: prReview.branchName,
          slug: prReview.slug,
          feedback: revisionText.trim(),
          rememberInPlaybook,
          provider,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        setActionError(json.error || `Revision dispatch failed (HTTP ${res.status}).`);
        return;
      }
      if (json.jobId) {
        setActiveJobId(json.jobId);
      }
      setRevisionText('');
      setRememberInPlaybook(false);
      setActionSuccess({ text: json.message });
    } catch (err: any) {
      setActionError(err?.message || 'Network error requesting revision.');
    } finally {
      setIsSendingRevision(false);
    }
  };

  const isJobRunning = Boolean(
    latestJob && (latestJob.status === 'QUEUED' || latestJob.status === 'RUNNING')
  );

  const handlePublish = async () => {
    if (!prReview) return;
    setIsPublishing(true);
    setActionError(null);
    setActionSuccess(null);
    try {
      const token = await getIdToken();
      const res = await fetch('/api/cockpit/workflow-map/editorial/', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          action: 'approve_publish',
          prNumber: prReview.prNumber,
          slug: prReview.slug,
          prUrl: prReview.prUrl,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.success) {
        setActionError(json.error || `Could not publish guide (HTTP ${res.status}).`);
        return;
      }
      setConfirmAction(null);
      setPublishedResult({
        liveUrl: json.liveUrl || `https://settlementcheck.co.uk/guides/${prReview.slug}/`,
        prNumber: prReview.prNumber,
        message:
          json.message ||
          `Published! "/guides/${prReview.slug}/" is deploying live now (about 60 seconds).`,
      });
      setActionSuccess({ text: json.message, liveUrl: json.liveUrl });
      await loadWorkspace();
    } catch (err: any) {
      setActionError(err?.message || 'Network error while publishing guide.');
    } finally {
      setIsPublishing(false);
    }
  };

  const handleReject = async () => {
    if (!prReview) return;
    setIsRejecting(true);
    setActionError(null);
    setActionSuccess(null);
    try {
      const token = await getIdToken();
      const res = await fetch('/api/cockpit/workflow-map/editorial/', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          action: 'reject_pr',
          prNumber: prReview.prNumber,
          slug: prReview.slug,
          prUrl: prReview.prUrl,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.success) {
        setActionError(json.error || `Could not pause guide (HTTP ${res.status}).`);
        return;
      }
      setConfirmAction(null);
      setActionSuccess({ text: json.message });
      await loadWorkspace();
    } catch (err: any) {
      setActionError(err?.message || 'Network error while pausing guide.');
    } finally {
      setIsRejecting(false);
    }
  };

  const currentStepKey =
    latestJob && (latestJob.status === 'QUEUED' || latestJob.status === 'RUNNING')
      ? latestJob.current_step
      : null;

  const stages: VisualWorkflowStage[] = [
    {
      id: 'dedupe',
      stepNumber: '1/5',
      title: 'Duplicate Check',
      subtitle: 'Zero cannibalisation',
      kind: 'code',
      reads: 'Live /guides/ + queue',
      writes: 'Overlap score',
      handsOffTo: 'Researcher',
      plainEnglish: 'Verifies /guides/' + slug + '/ does not duplicate an existing article.',
    },
    {
      id: 'research',
      stepNumber: '2/5',
      title: 'GOV.UK Grounding',
      subtitle: 'Statutory citations',
      kind: 'llm',
      reads: 'GOV.UK API + HMRC EIM',
      writes: 'Research brief',
      handsOffTo: 'Drafter',
      plainEnglish: 'Builds a UK statutory outline with April 2026 caps.',
    },
    {
      id: 'draft',
      stepNumber: '3/5',
      title: 'Draft Guide',
      subtitle: '900–1,400 words + FAQs',
      kind: 'llm',
      reads: 'Brief + <=400 tok Playbook',
      writes: 'Guide JSON',
      handsOffTo: '7 Legal Gates',
      plainEnglish: 'Writes Answer-First UK guidance with zero em dashes or AI clichés.',
    },
    {
      id: 'legal_gates',
      stepNumber: '4/5',
      title: '7 Legal & Verify Gates',
      subtitle: 'Compliance + npm verify',
      kind: 'code',
      reads: 'Generated TSX + links',
      writes: 'Pass/Patch verdict',
      handsOffTo: 'Vercel Preview PR',
      plainEnglish: 'Runs AntiAiQualityGuard, SRA/CMA traps, and full Next.js build verification.',
    },
    {
      id: 'push_pr',
      stepNumber: '5/5',
      title: 'Preview & Sign-Off',
      subtitle: 'Your final approval',
      kind: 'human',
      reads: 'Live Vercel Preview URL',
      writes: 'Live publish + Day 0 cohort',
      handsOffTo: '28-Day Launch Cohort',
      plainEnglish: 'Review the live preview, request edits if needed, or publish in 1 click.',
    },
  ];

  const formatJobTypeLabel = (jobType: CockpitJobRecord['job_type']): string => {
    switch (jobType) {
      case 'GRAPH2_DRAFT':
        return 'Draft Guide';
      case 'GRAPH2_REVISE':
        return 'Editorial Revision';
      case 'GRAPH1_SCAN':
        return 'SERP Scan';
      case 'GSC_DISCOVER':
        return 'GSC Discovery';
      case 'OUTCOMES_SYNC':
        return 'Outcomes Sync';
      default:
        return jobType;
    }
  };

  const statusPillClass = (status: CockpitJobRecord['status']): string => {
    switch (status) {
      case 'COMPLETED':
        return 'bg-[#0B1F3A] text-white';
      case 'RUNNING':
      case 'QUEUED':
        return 'bg-[#D9603B] text-white';
      case 'FAILED':
      case 'TIMED_OUT':
        return 'bg-[#A8341F] text-white';
      default:
        return 'bg-[#F7F4EE] text-[#475569] border border-[#E5DFD3]';
    }
  };

  const renderArticleJobsPanel = () => (
    <div className="p-4 rounded-xl bg-[#F7F4EE] border border-[#E5DFD3] space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E5DFD3] pb-2.5">
        <div>
          <span className="font-mono text-[10px] font-bold uppercase tracking-[0.08em] text-[#D9603B]">
            Article Workflow History
          </span>
          <h3 className="text-xs font-bold text-[#0B1F3A]">
            Jobs &amp; Workflow Runs for /guides/{slug}/ ({articleJobs.length})
          </h3>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={loadWorkspace}
            disabled={isLoading}
            className="px-2.5 py-1 rounded-lg bg-white border border-[#E5DFD3] text-[11px] font-semibold text-[#0B1F3A] inline-flex items-center gap-1"
          >
            <RefreshIcon className={`w-3 h-3 ${isLoading ? 'animate-spin' : ''}`} />
            <span>Sync</span>
          </button>
          <button
            type="button"
            onClick={() => setShowJobsPanel(false)}
            className="px-2.5 py-1 rounded-lg bg-white border border-[#E5DFD3] text-[11px] font-semibold text-[#64748B] hover:text-[#0B1F3A]"
          >
            Hide
          </button>
        </div>
      </div>

      {articleJobs.length === 0 ? (
        <p className="text-xs text-[#475569] py-2">
          No tracked Cockpit jobs recorded for this guide yet. Trigger a draft or submit improvements below to track every step live.
        </p>
      ) : (
        <div className="space-y-2">
          {articleJobs.map((job) => {
            const doneSteps = (job.steps_log || []).filter((s) => s.status === 'done').length;
            const totalSteps = (job.steps_log || []).length;
            const isSelected = activeJobId === job.id;
            const startedLabel = job.created_at
              ? new Date(job.created_at).toLocaleString('en-GB', {
                  day: '2-digit',
                  month: 'short',
                  hour: '2-digit',
                  minute: '2-digit',
                })
              : '';
            return (
              <div
                key={job.id}
                className={`p-3 rounded-xl bg-white border transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 ${
                  isSelected ? 'border-[#D9603B] ring-1 ring-[#D9603B]/30' : 'border-[#E5DFD3]'
                }`}
              >
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span
                      className={`font-mono text-[10px] font-bold uppercase px-2 py-0.5 rounded-full ${statusPillClass(
                        job.status
                      )}`}
                    >
                      {job.status}
                    </span>
                    <span className="font-mono text-[10px] font-semibold px-2 py-0.5 rounded bg-[#F7F4EE] border border-[#E5DFD3] text-[#0B1F3A]">
                      {formatJobTypeLabel(job.job_type)}
                    </span>
                    {startedLabel && (
                      <span className="font-mono text-[10px] text-[#64748B]">{startedLabel}</span>
                    )}
                    {totalSteps > 0 && (
                      <span className="font-mono text-[10px] text-[#475569]">
                        · {doneSteps}/{totalSteps} steps
                      </span>
                    )}
                    {job.provider_used && (
                      <span className="font-mono text-[10px] text-[#64748B]">
                        · {job.provider_used}
                      </span>
                    )}
                  </div>
                  <p className="text-xs font-semibold text-[#0B1F3A] truncate">{job.title}</p>
                  {job.error_message && (
                    <p className="text-[11px] text-[#A8341F] line-clamp-1">{job.error_message}</p>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      setLatestJob(job);
                      setActiveJobId(job.id);
                    }}
                    className={`min-h-[34px] px-3 py-1.5 rounded-lg text-[11px] font-semibold transition-colors ${
                      isSelected
                        ? 'bg-[#D9603B] text-white'
                        : 'bg-[#0B1F3A] hover:bg-[#16325B] text-white'
                    }`}
                  >
                    {isSelected ? 'Inspecting Above' : 'Inspect Steps'}
                  </button>
                  <Link
                    href={`/cockpit/jobs/${job.id}/`}
                    className="min-h-[34px] px-2.5 py-1.5 rounded-lg bg-white hover:bg-[#F7F4EE] border border-[#E5DFD3] text-[11px] font-semibold text-[#0B1F3A] inline-flex items-center gap-1"
                  >
                    <span>Full View</span>
                    <ExternalLinkIcon className="w-3 h-3" />
                  </Link>
                  {job.github_run_url && (
                    <a
                      href={job.github_run_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="min-h-[34px] px-2.5 py-1.5 rounded-lg bg-white hover:bg-[#F7F4EE] border border-[#E5DFD3] text-[11px] font-semibold text-[#475569] inline-flex items-center gap-1"
                    >
                      <span>GitHub</span>
                      <ExternalLinkIcon className="w-3 h-3" />
                    </a>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );

  return (
    <div className="space-y-6">
      {/* Breadcrumb & Header */}
      <div className="space-y-2">
        <div className="flex flex-wrap items-center gap-2 text-xs text-[#64748B]">
          <Link href="/cockpit/content/" className="hover:text-[#D9603B] font-semibold">
            ← Back to Guides
          </Link>
          <span>/</span>
          <span className="font-mono text-[#0B1F3A]">/guides/{slug}/</span>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h1 className="font-serif text-2xl font-bold text-[#0B1F3A]">{primaryQuery}</h1>
            <p className="font-mono text-xs text-[#475569] mt-0.5">
              Target URL: settlementcheck.co.uk/guides/{slug}/
              {queueItem ? ` · Priority ${queueItem.priority_score} · ${queueItem.impressions_28d} GSC impr` : ''}
            </p>
          </div>
          <div className="flex items-center gap-2 self-start">
            <button
              type="button"
              onClick={() => setShowJobsPanel((prev) => !prev)}
              className={`min-h-[40px] px-3 py-2 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 transition-colors ${
                showJobsPanel
                  ? 'bg-[#0B1F3A] border-[#0B1F3A] text-white'
                  : 'bg-[#F7F4EE] hover:bg-[#EFEAE0] border-[#E5DFD3] text-[#0B1F3A]'
              }`}
            >
              {isJobRunning && (
                <span className="w-2 h-2 rounded-full bg-[#D9603B] animate-pulse" aria-hidden="true" />
              )}
              <span>Jobs &amp; Workflow</span>
              <span
                className={`font-mono text-[10px] px-1.5 py-0.5 rounded-full ${
                  showJobsPanel ? 'bg-white/15 text-white' : 'bg-white text-[#0B1F3A] border border-[#E5DFD3]'
                }`}
              >
                {articleJobs.length}
              </span>
            </button>
            <button
              type="button"
              onClick={loadWorkspace}
              disabled={isLoading}
              className="min-h-[40px] px-3 py-2 rounded-xl bg-white border border-[#E5DFD3] text-xs font-semibold text-[#0B1F3A] inline-flex items-center gap-1.5"
            >
              <RefreshIcon className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
              <span>Refresh</span>
            </button>
          </div>
        </div>
      </div>

      {/* Visual Pipeline Diagram */}
      <VisualWorkflowDiagram
        heading="Guide Execution Pipeline"
        subheading="Active steps light up in coral while the agent is running."
        stages={stages}
        activeStageId={currentStepKey}
      />

      {actionError && (
        <div className="p-4 rounded-xl bg-[#F4E1DC] border border-[#A8341F]/30 text-xs text-[#A8341F] font-semibold">
          {actionError}
        </div>
      )}

      {actionSuccess && (
        <div className="p-4 rounded-xl bg-[#FDF2EE] border border-[#F3C4B5] text-xs text-[#0B1F3A] flex flex-wrap items-center justify-between gap-2">
          <span className="font-semibold">{actionSuccess.text}</span>
          {actionSuccess.liveUrl && (
            <a
              href={actionSuccess.liveUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="text-[#D9603B] font-bold hover:underline inline-flex items-center gap-1"
            >
              <span>Open Live Guide</span>
              <ExternalLinkIcon className="w-3.5 h-3.5" />
            </a>
          )}
        </div>
      )}

      {/* Live Job Trace (Antigravity-style) */}
      {activeJobId && (
        <LiveJobTracePanel
          jobId={activeJobId}
          initialJob={latestJob}
          onDismiss={() => {
            setActiveJobId(null);
            setLatestJob(null);
          }}
          onJobUpdated={(job) => {
            setLatestJob(job);
            if (job.status === 'COMPLETED' && lastCompletedJobRef.current !== job.id) {
              lastCompletedJobRef.current = job.id;
              loadWorkspace();
            }
          }}
        />
      )}

      {/* Published Live Confirmation Card */}
      {publishedResult && (
        <section className="rounded-2xl bg-[#0B1F3A] text-white p-5 sm:p-6 space-y-3 shadow-md">
          <span className="inline-block font-mono text-[10px] font-bold uppercase tracking-[0.08em] px-2.5 py-1 rounded-full bg-[#D9603B] text-white">
            Published Live · PR #{publishedResult.prNumber} Merged
          </span>
          <h2 className="font-serif text-xl font-bold">Guide Is Going Live on SettlementCheck</h2>
          <p className="text-xs sm:text-sm text-[#CBD5E1] leading-relaxed">
            {publishedResult.message}
          </p>
          <ol className="text-xs text-[#E2E8F0] space-y-1.5 list-decimal list-inside pt-1">
            <li>PR #{publishedResult.prNumber} merged into main</li>
            <li>Vercel production deployment building (~60 seconds)</li>
            <li>Loop 2 Day 0 launch cohort &amp; IndexNow ping triggered automatically</li>
          </ol>
          <div className="flex flex-wrap items-center gap-2.5 pt-2">
            <a
              href={publishedResult.liveUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="min-h-[42px] px-4 py-2 rounded-xl bg-[#D9603B] hover:bg-[#C24D29] text-white text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <span>Open Live Guide</span>
              <ExternalLinkIcon className="w-3.5 h-3.5" />
            </a>
            <Link
              href="/cockpit/content/"
              className="min-h-[42px] px-4 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-semibold inline-flex items-center"
            >
              Back to Guides Hub →
            </Link>
          </div>
        </section>
      )}

      {/* Pre-Flight Brief (when no PR is open yet and not just published) */}
      {!prReview && !publishedResult && showJobsPanel && renderArticleJobsPanel()}

      {!prReview && !publishedResult && (
        <section className="rounded-2xl bg-white border border-[#E5DFD3] p-4 sm:p-5 space-y-4">
          <div className="border-b border-[#EFEAE0] pb-3">
            <span className="font-mono text-[10px] font-bold uppercase tracking-[0.08em] text-[#D9603B]">
              Pre-Flight Brief
            </span>
            <h2 className="font-serif text-lg font-bold text-[#0B1F3A]">
              What the Agent Will Do for This Guide
            </h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
            <div className="p-3 rounded-xl bg-[#F7F4EE] border border-[#E5DFD3]">
              <span className="block font-mono text-[10px] uppercase text-[#64748B]">Target Route</span>
              <span className="font-mono font-bold text-[#0B1F3A] block mt-1">/guides/{slug}/</span>
            </div>
            <div className="p-3 rounded-xl bg-[#F7F4EE] border border-[#E5DFD3]">
              <span className="block font-mono text-[10px] uppercase text-[#64748B]">Memory Budget</span>
              <span className="font-bold text-[#0B1F3A] block mt-1">
                Filtered Mode (≤ 400 tokens)
              </span>
            </div>
            <div className="p-3 rounded-xl bg-[#F7F4EE] border border-[#E5DFD3]">
              <span className="block font-mono text-[10px] uppercase text-[#64748B]">AI Provider</span>
              <select
                value={provider}
                onChange={(e) => setProvider(e.target.value as 'auto' | 'gemini' | 'anthropic')}
                className="mt-1 w-full px-2.5 py-1.5 rounded-lg bg-white border border-[#E5DFD3] text-xs font-semibold text-[#0B1F3A]"
              >
                <option value="auto">Auto (Gemini 3.8 Flash)</option>
                <option value="gemini">Gemini 3.8 Flash</option>
                <option value="anthropic">Claude Sonnet</option>
              </select>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
            <p className="text-xs text-[#475569]">
              Generates a review-required PR with a live Vercel preview link. Never auto-publishes.
            </p>
            <button
              type="button"
              disabled={!canControlGithub || isStartingDraft || latestJob?.status === 'RUNNING' || latestJob?.status === 'QUEUED'}
              onClick={handleStartDraft}
              className="min-h-[44px] px-5 py-2.5 rounded-xl bg-[#D9603B] hover:bg-[#C24D29] text-white text-xs font-semibold inline-flex items-center gap-2 disabled:opacity-40 shadow-sm"
            >
              <PlayIcon className="w-3.5 h-3.5" />
              <span>{isStartingDraft ? 'Starting…' : 'Start Drafting Guide'}</span>
            </button>
          </div>
        </section>
      )}

      {/* Review & Revision Desk (when PR is open) */}
      {prReview && (
        <section className="rounded-2xl bg-white border-2 border-[#0B1F3A]/15 p-4 sm:p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#EFEAE0] pb-3.5">
            <div>
              <span className="font-mono text-[10px] font-bold uppercase tracking-[0.08em] text-[#D9603B]">
                PR #{prReview.prNumber} · Ready for Review
              </span>
              <h2 className="font-serif text-xl font-bold text-[#0B1F3A]">{prReview.title}</h2>
              <div className="flex flex-wrap items-center gap-2 mt-1.5 font-mono text-[10px] text-[#475569]">
                {prReview.authenticityScore !== null && (
                  <span className="px-2 py-0.5 rounded bg-[#F7F4EE] border border-[#E5DFD3]">
                    Quality {prReview.authenticityScore}/100
                  </span>
                )}
                {prReview.criticScore !== null && (
                  <span className="px-2 py-0.5 rounded bg-[#F7F4EE] border border-[#E5DFD3]">
                    Legal Review {prReview.criticScore}/100
                  </span>
                )}
                {prReview.wordCount !== null && (
                  <span className="px-2 py-0.5 rounded bg-[#F7F4EE] border border-[#E5DFD3]">
                    {prReview.wordCount.toLocaleString()} words
                  </span>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {prReview.previewUrl ? (
                <a
                  href={prReview.previewUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="min-h-[42px] px-4 py-2 rounded-xl bg-[#D9603B] hover:bg-[#C24D29] text-white text-xs font-semibold inline-flex items-center gap-1.5"
                >
                  <span>Preview Live Guide</span>
                  <ExternalLinkIcon className="w-3.5 h-3.5" />
                </a>
              ) : (
                <span className="min-h-[42px] px-4 py-2 rounded-xl bg-[#F7F4EE] border border-[#E5DFD3] text-xs text-[#475569] inline-flex items-center gap-2">
                  <RefreshIcon className="w-3.5 h-3.5 animate-spin text-[#D9603B]" />
                  <span>Building preview…</span>
                </span>
              )}

              <button
                type="button"
                disabled={isPublishing || isRejecting || isJobRunning}
                onClick={() => setConfirmAction(confirmAction === 'publish' ? null : 'publish')}
                className="min-h-[42px] px-4 py-2 rounded-xl bg-[#0B1F3A] hover:bg-[#16325B] text-white text-xs font-semibold disabled:opacity-40"
              >
                {isPublishing ? 'Publishing…' : 'Approve & Publish Live'}
              </button>

              <button
                type="button"
                disabled={isPublishing || isRejecting || isJobRunning}
                onClick={() => setConfirmAction(confirmAction === 'reject' ? null : 'reject')}
                className="min-h-[42px] px-3 py-2 rounded-xl bg-white border border-[#E5DFD3] text-[#64748B] hover:text-[#A8341F] text-xs font-semibold disabled:opacity-40"
              >
                {isRejecting ? 'Pausing…' : 'Pause 90d'}
              </button>

              <button
                type="button"
                onClick={() => setShowJobsPanel((prev) => !prev)}
                className={`min-h-[42px] px-3.5 py-2 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 transition-colors ${
                  showJobsPanel
                    ? 'bg-[#0B1F3A] border-[#0B1F3A] text-white'
                    : 'bg-[#F7F4EE] hover:bg-[#EFEAE0] border-[#E5DFD3] text-[#0B1F3A]'
                }`}
              >
                {isJobRunning && (
                  <span className="w-2 h-2 rounded-full bg-[#D9603B] animate-pulse" aria-hidden="true" />
                )}
                <span>Jobs &amp; Workflow</span>
                <span
                  className={`font-mono text-[10px] px-1.5 py-0.5 rounded-full ${
                    showJobsPanel
                      ? 'bg-white/15 text-white'
                      : 'bg-white text-[#0B1F3A] border border-[#E5DFD3]'
                  }`}
                >
                  {articleJobs.length}
                </span>
              </button>
            </div>
          </div>

          {/* Per-Article Jobs & Workflow History Drawer */}
          {showJobsPanel && renderArticleJobsPanel()}

          {/* Inline Confirmation Bar (right next to the action buttons) */}
          {confirmAction === 'publish' && (
            <div className="p-3.5 rounded-xl bg-[#FDF2EE] border border-[#D9603B]/40 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="text-xs text-[#0B1F3A]">
                <p className="font-bold">Publish /guides/{prReview.slug}/ live now?</p>
                <p className="text-[11px] text-[#475569] mt-0.5">
                  Merges PR #{prReview.prNumber}, deploys to settlementcheck.co.uk (~60s), and starts Day 0 cohort tracking.
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  disabled={isPublishing}
                  onClick={handlePublish}
                  className="min-h-[40px] px-4 py-2 rounded-xl bg-[#D9603B] hover:bg-[#C24D29] text-white text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-50"
                >
                  {isPublishing && <RefreshIcon className="w-3.5 h-3.5 animate-spin" />}
                  <span>{isPublishing ? 'Publishing to Live…' : 'Yes, Publish Live Now'}</span>
                </button>
                <button
                  type="button"
                  disabled={isPublishing}
                  onClick={() => setConfirmAction(null)}
                  className="min-h-[40px] px-3 py-2 rounded-xl bg-white border border-[#E5DFD3] text-[#475569] text-xs font-semibold"
                >
                  Cancel
                </button>
              </div>
            </div>
          )}

          {confirmAction === 'reject' && (
            <div className="p-3.5 rounded-xl bg-[#F4E1DC] border border-[#A8341F]/30 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="text-xs text-[#A8341F]">
                <p className="font-bold">Close PR #{prReview.prNumber} and pause this topic for 90 days?</p>
                <p className="text-[11px] text-[#1E293B] mt-0.5">
                  The draft will not be published and Graph 2 will skip this topic for 90 days.
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  disabled={isRejecting}
                  onClick={handleReject}
                  className="min-h-[40px] px-4 py-2 rounded-xl bg-[#A8341F] text-white text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-50"
                >
                  {isRejecting && <RefreshIcon className="w-3.5 h-3.5 animate-spin" />}
                  <span>{isRejecting ? 'Pausing…' : 'Yes, Pause 90d'}</span>
                </button>
                <button
                  type="button"
                  disabled={isRejecting}
                  onClick={() => setConfirmAction(null)}
                  className="min-h-[40px] px-3 py-2 rounded-xl bg-white border border-[#E5DFD3] text-[#475569] text-xs font-semibold"
                >
                  Cancel
                </button>
              </div>
            </div>
          )}

          {/* Inline Action Error right inside the Review Card (never hidden off-screen on mobile) */}
          {actionError && (
            <div className="p-3.5 rounded-xl bg-[#F4E1DC] border border-[#A8341F]/40 text-xs text-[#A8341F] space-y-1">
              <p className="font-bold">Could not complete action</p>
              <p className="text-[#1E293B] break-words">{actionError}</p>
            </div>
          )}

          {/* Suggest Improvements Box */}
          <div className="p-4 rounded-xl bg-[#F7F4EE] border border-[#E5DFD3] space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-xs font-bold text-[#0B1F3A]">Suggest Improvements</h3>
                <p className="text-[11px] text-[#475569]">
                  Creates a tracked revision job with live step-by-step progress. Fails loudly if anything goes wrong.
                </p>
              </div>
              <select
                value={provider}
                onChange={(e) => setProvider(e.target.value as 'auto' | 'gemini' | 'anthropic')}
                className="px-2.5 py-1.5 rounded-lg bg-white border border-[#E5DFD3] text-xs font-semibold text-[#0B1F3A]"
              >
                <option value="auto">Model: Auto (Gemini 3.8 Flash)</option>
                <option value="gemini">Model: Gemini 3.8 Flash</option>
                <option value="anthropic">Model: Claude Sonnet</option>
              </select>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {REVISION_PRESETS.map((p) => (
                <button
                  key={p.label}
                  type="button"
                  onClick={() =>
                    setRevisionText((prev) =>
                      prev.trim() ? `${prev.trim()} ${p.instruction}` : p.instruction
                    )
                  }
                  className="px-2.5 py-1 rounded-full bg-white hover:bg-[#FDF2EE] border border-[#E5DFD3] hover:border-[#D9603B] text-[11px] font-semibold text-[#0B1F3A]"
                >
                  + {p.label}
                </button>
              ))}
            </div>

            <textarea
              rows={3}
              value={revisionText}
              onChange={(e) => setRevisionText(e.target.value)}
              placeholder="Describe the exact improvements you want…"
              className="w-full px-3 py-2.5 rounded-xl bg-white border border-[#E5DFD3] text-xs text-[#0B1F3A] focus:outline-none focus:border-[#D9603B]"
            />

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <label className="inline-flex items-center gap-2 text-xs text-[#475569] cursor-pointer">
                <input
                  type="checkbox"
                  checked={rememberInPlaybook}
                  onChange={(e) => setRememberInPlaybook(e.target.checked)}
                  className="rounded border-[#CBD5E1] text-[#D9603B]"
                />
                <span>Save preference to Editorial Playbook</span>
              </label>

              <button
                type="button"
                disabled={isSendingRevision || isJobRunning || revisionText.trim().length < 5}
                onClick={handleSubmitRevision}
                className="min-h-[42px] px-4 py-2 rounded-xl bg-[#D9603B] hover:bg-[#C24D29] text-white text-xs font-semibold disabled:opacity-40"
              >
                {isSendingRevision
                  ? 'Dispatching…'
                  : isJobRunning
                    ? 'Job In Progress…'
                    : 'Apply Edits & Track Live'}
              </button>
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
