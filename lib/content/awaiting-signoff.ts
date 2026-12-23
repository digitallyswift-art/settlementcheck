/**
 * Content segment count helper.
 *
 * Reads the exact same GitHub editorial source used by /cockpit/content/
 * (via /api/cockpit/workflow-map/ -> GithubEditorialService.listPendingGuideReviews)
 * so the Overview Action Inbox never drifts from the Content Sign-Off queue.
 */
import { GithubEditorialService } from '@/lib/agentic-engine/services/github-editorial-service';

export async function countContentAwaitingSignOff(): Promise<number> {
  const pending = await GithubEditorialService.listPendingGuideReviews();
  return pending.length;
}
