'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import type { CockpitJobRecord } from '@/lib/agentic-engine/services/cockpit-jobs-service';
import LiveJobTracePanel from './LiveJobTracePanel';

export default function JobDetailClient({ jobId }: { jobId: string }) {
  const [job, setJob] = useState<CockpitJobRecord | null>(null);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-1">
          <Link href="/cockpit/" className="text-xs font-semibold text-[#D9603B] hover:underline">
            ← Back to Overview
          </Link>
          <h1 className="font-serif text-2xl font-bold text-[#0B1F3A]">Live Job Inspector</h1>
        </div>

        {job?.slug && (
          <Link
            href={`/cockpit/guides/draft/${job.slug}/`}
            className="min-h-[40px] px-4 py-2 rounded-xl bg-[#0B1F3A] text-white text-xs font-semibold inline-flex items-center"
          >
            Open Guide Workspace →
          </Link>
        )}
      </div>

      <LiveJobTracePanel jobId={jobId} onJobUpdated={(updated) => setJob(updated)} />

      {job && (
        <section className="rounded-2xl bg-white border border-[#E5DFD3] p-4 sm:p-5 space-y-2">
          <h2 className="font-serif text-base font-bold text-[#0B1F3A]">Job Metadata</h2>
          <pre className="text-[11px] font-mono text-[#475569] bg-[#F7F4EE] p-3.5 rounded-xl border border-[#E5DFD3] overflow-x-auto">
            {JSON.stringify(
              {
                id: job.id,
                job_type: job.job_type,
                slug: job.slug,
                branch_name: job.branch_name,
                pr_number: job.pr_number,
                provider_requested: job.provider_requested,
                provider_used: job.provider_used,
                created_at: job.created_at,
                completed_at: job.completed_at,
                metadata: job.metadata,
              },
              null,
              2
            )}
          </pre>
        </section>
      )}
    </div>
  );
}
