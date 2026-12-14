/**
 * GitHub Editorial & Vercel Preview Service for the SettlementCheck Cockpit
 *
 * Allows non-technical founders/editors to run the entire Graph 2 guide lifecycle
 * directly inside `/cockpit/` without ever opening GitHub:
 * - List open `graph-2-new-guide` drafts with resolved Vercel Preview URLs
 * - Check whether a Graph 2 drafting run is currently in progress
 * - Dispatch a Graph 2 drafting run (top queued topic or explicit slug)
 * - Approve & Publish Live (squash-merge PR -> Vercel deploy + Loop 2 Day 0 cohort)
 * - Reject & Pause 90d (close PR -> mark HUMAN_REJECTED in Supabase)
 */

export interface PendingGuideReview {
  prNumber: number;
  prUrl: string;
  branchName: string;
  headSha: string;
  slug: string;
  targetPath: string;
  title: string;
  createdAt: string;
  updatedAt: string;
  previewUrl: string | null;
  previewStatus: 'ready' | 'building' | 'unavailable';
  authenticityScore: number | null;
  criticScore: number | null;
  wordCount: number | null;
  legalRiskNotes: string[];
  mergeableState: string | null;
}

export interface ActiveGraph2RunInfo {
  id: number;
  workflowName: string;
  status: 'queued' | 'in_progress' | 'completed';
  conclusion: string | null;
  createdAt: string;
  updatedAt?: string;
  htmlUrl: string;
}

export interface MemoryDigestPr {
  prNumber: number;
  prUrl: string;
  title: string;
  body: string;
  branchName: string;
  createdAt: string;
  updatedAt: string;
}

const DEFAULT_REPO = 'digitallyswift-art/settlementcheck';
const GRAPH2_WORKFLOW_FILE = 'graph2-research-publisher.yml';
const GRAPH2_REVISE_WORKFLOW_FILE = 'graph2-revise-draft.yml';

function cleanEnv(val?: string | null): string {
  return (val || '').trim();
}

export function getGithubEditorialConfig(): {
  token: string;
  repo: string;
  canControl: boolean;
} {
  const token =
    cleanEnv(process.env.GITHUB_DISPATCH_TOKEN) || cleanEnv(process.env.GITHUB_TOKEN);
  const repo = cleanEnv(process.env.GITHUB_REPO) || DEFAULT_REPO;
  return {
    token,
    repo,
    canControl: Boolean(token),
  };
}

function githubHeaders(token: string): Record<string, string> {
  return {
    Authorization: `Bearer ${token}`,
    Accept: 'application/vnd.github+json',
    'X-GitHub-Api-Version': '2022-11-28',
    'Content-Type': 'application/json',
  };
}

function extractSlugFromBranchOrTitle(branchName: string, prTitle: string): string {
  // Expected branch format: graph2/new-guide-YYYY-MM-DD-<slug>
  const branchMatch = branchName.match(/^graph2\/new-guide-\d{4}-\d{2}-\d{2}-(.+)$/);
  if (branchMatch?.[1]) {
    return branchMatch[1].replace(/[^a-z0-9-]/gi, '-').toLowerCase();
  }
  const slugMatch = prTitle.match(/\/guides\/([a-z0-9-]+)\/?/i);
  if (slugMatch?.[1]) {
    return slugMatch[1].toLowerCase();
  }
  return branchName
    .replace(/^graph2\//, '')
    .replace(/[^a-z0-9-]/gi, '-')
    .toLowerCase();
}

const ACRONYM_MAP: Record<string, string> = {
  uk: 'UK',
  acas: 'ACAS',
  hmrc: 'HMRC',
  pilon: 'PILON',
  penp: 'PENP',
  tupe: 'TUPE',
  nhs: 'NHS',
  pip: 'PIP',
  sra: 'SRA',
  era: 'ERA',
};

function formatReadableTitle(prTitle: string, slug: string): string {
  const cleaned = prTitle
    .replace(/^feat\(guides\):\s*/i, '')
    .replace(/^content\(guides\):\s*/i, '')
    .replace(/^graph\s*2:\s*/i, '')
    .replace(/\[Graph\s*2[^\]]*\]/gi, '')
    .trim();

  // If the PR title is just `publish "<slug>"`, turn the slug into clean editorial Title Case
  const isRawPublishTitle = /^publish\s+["'`]?[a-z0-9-]+["'`]?$/i.test(cleaned);
  if (cleaned && cleaned.length >= 6 && !isRawPublishTitle) {
    return cleaned;
  }

  return slug
    .split('-')
    .filter(Boolean)
    .map((w) => {
      const lower = w.toLowerCase();
      if (ACRONYM_MAP[lower]) return ACRONYM_MAP[lower];
      return lower[0].toUpperCase() + lower.slice(1);
    })
    .join(' ');
}

function parsePrBodyMetrics(body: string): {
  authenticityScore: number | null;
  criticScore: number | null;
  wordCount: number | null;
  legalRiskNotes: string[];
} {
  const authMatch = body.match(/authenticity[^\d]{0,15}(\d{1,3})/i);
  const criticMatch = body.match(/critic[^\d]{0,15}(\d{1,3})/i);
  const wordsMatch = body.match(/(\d{3,4})\s*words/i);

  const legalRiskNotes: string[] = [];
  const notesSection = body.match(/Legal Review Notes[\s\S]*?(?=\n##|\n---|$)/i);
  if (notesSection) {
    const lines = notesSection[0]
      .split(/\r?\n/)
      .map((l) => l.replace(/^[-*]\s*/, '').trim())
      .filter((l) => l.length > 10 && !/^Legal Review Notes/i.test(l));
    legalRiskNotes.push(...lines.slice(0, 3));
  }

  return {
    authenticityScore: authMatch ? Number(authMatch[1]) : null,
    criticScore: criticMatch ? Number(criticMatch[1]) : null,
    wordCount: wordsMatch ? Number(wordsMatch[1]) : null,
    legalRiskNotes,
  };
}

function normalisePreviewUrl(baseOrigin: string, targetPath: string): string {
  const trimmed = baseOrigin.trim().replace(/\/+$/, '');
  const cleanPath = targetPath.startsWith('/') ? targetPath : `/${targetPath}`;
  return `${trimmed}${cleanPath.endsWith('/') ? cleanPath : `${cleanPath}/`}`;
}

async function resolveVercelPreviewForPr(
  repo: string,
  token: string,
  prNumber: number,
  headSha: string,
  targetPath: string
): Promise<{ previewUrl: string | null; previewStatus: 'ready' | 'building' | 'unavailable' }> {
  const headers = githubHeaders(token);

  // 1. Check GitHub Deployments for the PR head SHA (most authoritative Vercel source)
  try {
    const depRes = await fetch(
      `https://api.github.com/repos/${repo}/deployments?sha=${encodeURIComponent(headSha)}&per_page=5`,
      { headers, cache: 'no-store' }
    );
    if (depRes.ok) {
      const deployments = (await depRes.json()) as Array<{ id: number; environment?: string }>;
      for (const dep of deployments) {
        const statusRes = await fetch(
          `https://api.github.com/repos/${repo}/deployments/${dep.id}/statuses?per_page=5`,
          { headers, cache: 'no-store' }
        );
        if (!statusRes.ok) continue;
        const statuses = (await statusRes.json()) as Array<{
          state?: string;
          environment_url?: string;
          target_url?: string;
        }>;
        const latest = statuses[0];
        if (!latest) continue;
        const envUrl = latest.environment_url || '';
        if (latest.state === 'success' && envUrl.startsWith('https://')) {
          return {
            previewUrl: normalisePreviewUrl(envUrl, targetPath),
            previewStatus: 'ready',
          };
        }
        if (latest.state === 'in_progress' || latest.state === 'queued' || latest.state === 'pending') {
          return {
            previewUrl: envUrl.startsWith('https://')
              ? normalisePreviewUrl(envUrl, targetPath)
              : null,
            previewStatus: 'building',
          };
        }
      }
    }
  } catch {
    // Continue to PR comment fallback
  }

  // 2. Fallback: Check Vercel bot comments on the PR for preview URL
  try {
    const commentsRes = await fetch(
      `https://api.github.com/repos/${repo}/issues/${prNumber}/comments?per_page=15`,
      { headers, cache: 'no-store' }
    );
    if (commentsRes.ok) {
      const comments = (await commentsRes.json()) as Array<{
        user?: { login?: string };
        body?: string;
      }>;
      const vercelComment = comments.find(
        (c) =>
          (c.user?.login || '').toLowerCase().includes('vercel') ||
          (c.body || '').includes('.vercel.app')
      );
      if (vercelComment?.body) {
        const urlMatch = vercelComment.body.match(/https:\/\/[a-z0-9-]+\.vercel\.app/i);
        const isBuilding = /building|queued/i.test(vercelComment.body) && !/ready/i.test(vercelComment.body);
        if (urlMatch?.[0]) {
          return {
            previewUrl: normalisePreviewUrl(urlMatch[0], targetPath),
            previewStatus: isBuilding ? 'building' : 'ready',
          };
        }
        if (isBuilding) {
          return { previewUrl: null, previewStatus: 'building' };
        }
      }
    }
  } catch {
    // Ignore
  }

  return { previewUrl: null, previewStatus: 'unavailable' };
}

export class GithubEditorialService {
  /**
   * Lists open Graph 2 guide PRs (`graph-2-new-guide`) with resolved Vercel Preview URLs.
   */
  public static async listPendingGuideReviews(): Promise<PendingGuideReview[]> {
    const { token, repo, canControl } = getGithubEditorialConfig();
    if (!canControl) return [];

    try {
      const res = await fetch(
        `https://api.github.com/repos/${repo}/pulls?state=open&per_page=15`,
        { headers: githubHeaders(token), cache: 'no-store' }
      );
      if (!res.ok) return [];

      const prs = (await res.json()) as Array<{
        number: number;
        html_url: string;
        title: string;
        body?: string | null;
        created_at: string;
        updated_at: string;
        head: { ref: string; sha: string };
        labels?: Array<{ name?: string }>;
        mergeable_state?: string | null;
      }>;

      const graph2Prs = prs.filter((pr) => {
        const labelNames = (pr.labels || []).map((l) => (l.name || '').toLowerCase());
        return (
          labelNames.includes('graph-2-new-guide') ||
          pr.head.ref.startsWith('graph2/new-guide-')
        );
      });

      const reviews = await Promise.all(
        graph2Prs.map(async (pr): Promise<PendingGuideReview> => {
          const slug = extractSlugFromBranchOrTitle(pr.head.ref, pr.title);
          const targetPath = `/guides/${slug}/`;
          const metrics = parsePrBodyMetrics(pr.body || '');
          const { previewUrl, previewStatus } = await resolveVercelPreviewForPr(
            repo,
            token,
            pr.number,
            pr.head.sha,
            targetPath
          );

          return {
            prNumber: pr.number,
            prUrl: pr.html_url,
            branchName: pr.head.ref,
            headSha: pr.head.sha,
            slug,
            targetPath,
            title: formatReadableTitle(pr.title, slug),
            createdAt: pr.created_at,
            updatedAt: pr.updated_at,
            previewUrl,
            previewStatus,
            authenticityScore: metrics.authenticityScore,
            criticScore: metrics.criticScore,
            wordCount: metrics.wordCount,
            legalRiskNotes: metrics.legalRiskNotes,
            mergeableState: pr.mergeable_state || null,
          };
        })
      );

      return reviews;
    } catch (err) {
      console.error('[GithubEditorialService] listPendingGuideReviews error:', err);
      return [];
    }
  }

  /**
   * Returns the latest active Graph 2 publisher OR revision run if queued or in progress.
   */
  public static async getActiveGraph2Run(): Promise<ActiveGraph2RunInfo | null> {
    const { token, repo, canControl } = getGithubEditorialConfig();
    if (!canControl) return null;

    const workflows = [GRAPH2_REVISE_WORKFLOW_FILE, GRAPH2_WORKFLOW_FILE];
    for (const wf of workflows) {
      try {
        const res = await fetch(
          `https://api.github.com/repos/${repo}/actions/workflows/${wf}/runs?per_page=1`,
          { headers: githubHeaders(token), cache: 'no-store' }
        );
        if (!res.ok) continue;

        const json = (await res.json()) as {
          workflow_runs?: Array<{
            id: number;
            status: string;
            conclusion: string | null;
            created_at: string;
            html_url: string;
          }>;
        };
        const latest = json.workflow_runs?.[0];
        if (latest && (latest.status === 'queued' || latest.status === 'in_progress')) {
          return {
            id: latest.id,
            workflowName: wf === GRAPH2_REVISE_WORKFLOW_FILE ? 'Revise Draft' : 'New Guide Publisher',
            status: latest.status,
            conclusion: latest.conclusion,
            createdAt: latest.created_at,
            htmlUrl: latest.html_url,
          };
        }
      } catch {
        // Continue checking next workflow
      }
    }
    return null;
  }

  /**
   * Lists the latest Graph 2 workflow runs (including completed & failed runs)
   * so failures are never hidden from the Cockpit.
   */
  public static async listRecentGraph2Runs(limit = 8): Promise<ActiveGraph2RunInfo[]> {
    const { token, repo, canControl } = getGithubEditorialConfig();
    if (!canControl) return [];

    const workflows = [
      { file: GRAPH2_WORKFLOW_FILE, label: 'New Guide Publisher' },
      { file: GRAPH2_REVISE_WORKFLOW_FILE, label: 'Revise Draft' },
    ];
    const allRuns: ActiveGraph2RunInfo[] = [];

    for (const wf of workflows) {
      try {
        const res = await fetch(
          `https://api.github.com/repos/${repo}/actions/workflows/${wf.file}/runs?per_page=${Math.min(limit, 10)}`,
          { headers: githubHeaders(token), cache: 'no-store' }
        );
        if (!res.ok) continue;

        const json = (await res.json()) as {
          workflow_runs?: Array<{
            id: number;
            status: 'queued' | 'in_progress' | 'completed';
            conclusion: string | null;
            created_at: string;
            updated_at?: string;
            html_url: string;
          }>;
        };
        for (const r of json.workflow_runs || []) {
          allRuns.push({
            id: r.id,
            workflowName: wf.label,
            status: r.status,
            conclusion: r.conclusion,
            createdAt: r.created_at,
            updatedAt: r.updated_at,
            htmlUrl: r.html_url,
          });
        }
      } catch {
        // Continue
      }
    }

    return allRuns
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
      .slice(0, limit);
  }

  /**
   * Lists open Karpathy `.md` Auto-Digest PRs (`graph-2-memory-digest`).
   */
  public static async listMemoryDigestPrs(): Promise<MemoryDigestPr[]> {
    const { token, repo, canControl } = getGithubEditorialConfig();
    if (!canControl) return [];

    try {
      const res = await fetch(
        `https://api.github.com/repos/${repo}/pulls?state=open&per_page=15`,
        { headers: githubHeaders(token), cache: 'no-store' }
      );
      if (!res.ok) return [];
      const prs = (await res.json()) as Array<{
        number: number;
        html_url: string;
        title: string;
        body?: string | null;
        created_at: string;
        updated_at: string;
        head: { ref: string };
        labels?: Array<{ name?: string }>;
      }>;

      return prs
        .filter((pr) => {
          const labels = (pr.labels || []).map((l) => (l.name || '').toLowerCase());
          return (
            labels.includes('graph-2-memory-digest') ||
            pr.head.ref.startsWith('graph2/memory-digest-')
          );
        })
        .map((pr) => ({
          prNumber: pr.number,
          prUrl: pr.html_url,
          title: pr.title,
          body: pr.body || '',
          branchName: pr.head.ref,
          createdAt: pr.created_at,
          updatedAt: pr.updated_at,
        }));
    } catch {
      return [];
    }
  }

  /**
   * Dispatches a human-in-the-loop AI revision on an existing Graph 2 PR branch.
   */
  public static async dispatchGuideRevision(options: {
    branchName: string;
    slug: string;
    feedback: string;
    rememberInPlaybook?: boolean;
    jobId?: string;
    provider?: string;
  }): Promise<{ ok: boolean; error?: string; statusCode?: number }> {
    const { token, repo, canControl } = getGithubEditorialConfig();
    if (!canControl) {
      return {
        ok: false,
        statusCode: 503,
        error: 'GitHub token (GITHUB_DISPATCH_TOKEN) is not configured on Vercel.',
      };
    }

    try {
      const res = await fetch(
        `https://api.github.com/repos/${repo}/actions/workflows/${GRAPH2_REVISE_WORKFLOW_FILE}/dispatches`,
        {
          method: 'POST',
          headers: githubHeaders(token),
          body: JSON.stringify({
            ref: 'main',
            inputs: {
              branch: options.branchName,
              slug: options.slug,
              feedback: options.feedback.trim().slice(0, 900),
              remember_in_playbook: options.rememberInPlaybook ? 'true' : 'false',
              ...(options.jobId ? { job_id: options.jobId } : {}),
              ...(options.provider ? { provider: options.provider } : {}),
            },
          }),
          cache: 'no-store',
        }
      );

      if (!res.ok) {
        const text = await res.text().catch(() => '');
        return {
          ok: false,
          statusCode: res.status,
          error: `Could not start AI revision (GitHub HTTP ${res.status}): ${text.slice(0, 140)}`,
        };
      }
      return { ok: true };
    } catch (err: any) {
      return {
        ok: false,
        statusCode: 502,
        error: err?.message || 'Network error while starting AI revision.',
      };
    }
  }

  /**
   * Triggers Graph 2 (`graph2-research-publisher.yml`) directly via GitHub workflow_dispatch.
   */
  public static async dispatchGraph2Draft(options?: {
    slug?: string;
    query?: string;
    maxTopics?: number;
    jobId?: string;
    provider?: string;
    resumeThreadId?: string;
    guidance?: string;
  }): Promise<{ ok: boolean; error?: string; statusCode?: number }> {
    const { token, repo, canControl } = getGithubEditorialConfig();
    if (!canControl) {
      return {
        ok: false,
        statusCode: 503,
        error: 'GitHub token (GITHUB_DISPATCH_TOKEN) is not configured on Vercel.',
      };
    }

    const inputs: Record<string, string> = {
      max_topics: String(Math.min(Math.max(1, options?.maxTopics || 1), 2)),
      dry_run: 'false',
    };
    if (options?.slug?.trim()) inputs.slug = options.slug.trim();
    if (options?.query?.trim()) inputs.query = options.query.trim();
    if (options?.jobId?.trim()) inputs.job_id = options.jobId.trim();
    if (options?.provider?.trim()) inputs.provider = options.provider.trim();
    if (options?.resumeThreadId?.trim()) inputs.resume_thread_id = options.resumeThreadId.trim();
    if (options?.guidance?.trim()) inputs.guidance = options.guidance.trim().slice(0, 500);

    try {
      const res = await fetch(
        `https://api.github.com/repos/${repo}/actions/workflows/${GRAPH2_WORKFLOW_FILE}/dispatches`,
        {
          method: 'POST',
          headers: githubHeaders(token),
          body: JSON.stringify({ ref: 'main', inputs }),
          cache: 'no-store',
        }
      );

      if (!res.ok) {
        const text = await res.text().catch(() => '');
        return {
          ok: false,
          statusCode: res.status,
          error: `Could not start Graph 2 run (GitHub HTTP ${res.status}): ${text.slice(0, 140)}`,
        };
      }
      return { ok: true };
    } catch (err: any) {
      return {
        ok: false,
        statusCode: 502,
        error: err?.message || 'Network error while starting Graph 2.',
      };
    }
  }

  /**
   * Approves and squash-merges a Graph 2 guide PR directly from the Cockpit,
   * triggering Vercel production deploy and Loop 2 Day 0 cohort tracking.
   */
  public static async approveAndPublishPr(
    prNumber: number,
    slug: string
  ): Promise<{ ok: boolean; sha?: string; error?: string; statusCode?: number }> {
    const { token, repo, canControl } = getGithubEditorialConfig();
    if (!canControl) {
      return {
        ok: false,
        statusCode: 503,
        error: 'GitHub token (GITHUB_DISPATCH_TOKEN) is not configured on Vercel.',
      };
    }

    try {
      const res = await fetch(
        `https://api.github.com/repos/${repo}/pulls/${prNumber}/merge`,
        {
          method: 'PUT',
          headers: githubHeaders(token),
          body: JSON.stringify({
            merge_method: 'squash',
            commit_title: `feat(guides): publish /guides/${slug}/ (approved in Cockpit)`,
          }),
          cache: 'no-store',
        }
      );

      const data = (await res.json().catch(() => ({}))) as {
        merged?: boolean;
        sha?: string;
        message?: string;
      };

      if (!res.ok || !data.merged) {
        const rawMsg = data.message || `GitHub HTTP ${res.status}`;
        let friendlyError = `Could not publish guide (${rawMsg}).`;
        if (res.status === 403) {
          friendlyError = `GitHub blocked the publish (HTTP 403: ${rawMsg}). Check that GITHUB_DISPATCH_TOKEN on Vercel has "Contents: Read & write" and "Pull requests: Read & write" permissions.`;
        } else if (res.status === 405 || res.status === 409) {
          friendlyError = `GitHub could not merge PR #${prNumber} yet (HTTP ${res.status}: ${rawMsg}). Wait 30 seconds if a check is still running, or inspect PR #${prNumber}.`;
        }
        return {
          ok: false,
          statusCode: res.status,
          error: friendlyError,
        };
      }

      return { ok: true, sha: data.sha };
    } catch (err: any) {
      return {
        ok: false,
        statusCode: 502,
        error: err?.message || 'Network error while publishing guide.',
      };
    }
  }

  /**
   * Rejects and closes a Graph 2 guide PR directly from the Cockpit.
   */
  public static async rejectPr(
    prNumber: number
  ): Promise<{ ok: boolean; error?: string; statusCode?: number }> {
    const { token, repo, canControl } = getGithubEditorialConfig();
    if (!canControl) {
      return {
        ok: false,
        statusCode: 503,
        error: 'GitHub token (GITHUB_DISPATCH_TOKEN) is not configured on Vercel.',
      };
    }

    try {
      const res = await fetch(
        `https://api.github.com/repos/${repo}/pulls/${prNumber}`,
        {
          method: 'PATCH',
          headers: githubHeaders(token),
          body: JSON.stringify({ state: 'closed' }),
          cache: 'no-store',
        }
      );

      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { message?: string };
        return {
          ok: false,
          statusCode: res.status,
          error: data.message || `Could not reject guide draft (GitHub HTTP ${res.status}).`,
        };
      }

      return { ok: true };
    } catch (err: any) {
      return {
        ok: false,
        statusCode: 502,
        error: err?.message || 'Network error while rejecting guide draft.',
      };
    }
  }
}
