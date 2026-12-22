'use client';

import React from 'react';
import Link from 'next/link';

/**
 * Phase 1 route-skeleton placeholder. Each new /cockpit/<segment>/ page
 * renders this until the segment worker in Phase 2 replaces it with real UI.
 *
 * Signals clearly to anyone who navigates here (including the owner) that
 * the route exists but the content is scheduled, not missing or broken.
 */
export default function SegmentPlaceholder({
  segmentLabel,
  pathname,
  phase,
  ownsIn,
}: {
  segmentLabel: string;
  pathname: string;
  phase: 'Phase 2' | 'Phase 3' | 'Phase 4';
  ownsIn?: string;
}) {
  return (
    <section
      className="rounded-2xl border border-[#E5DFD3] bg-white px-6 py-8"
      aria-labelledby="segment-placeholder-heading"
    >
      <span className="inline-block font-mono text-[10px] font-bold uppercase tracking-[0.08em] px-2 py-0.5 rounded bg-[#FDF2EE] text-[#A64120]">
        {phase} · Placeholder
      </span>
      <h1
        id="segment-placeholder-heading"
        className="mt-3 font-serif text-2xl text-[#0B1F3A]"
      >
        {segmentLabel}
      </h1>
      <p className="mt-2 text-sm text-[#475569]">
        This route was created in the Phase 1 cockpit restructure. The
        {phase === 'Phase 2' ? ' segment worker' : phase === 'Phase 3' ? ' outreach graph' : ' integration worker'} replaces it with real content.
      </p>
      <dl className="mt-5 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
        <div className="rounded-lg bg-[#F7F4EE] px-3 py-2">
          <dt className="font-mono text-[10px] uppercase tracking-[0.08em] text-[#64748B]">Path</dt>
          <dd className="font-mono text-[#0B1F3A]">{pathname}</dd>
        </div>
        <div className="rounded-lg bg-[#F7F4EE] px-3 py-2">
          <dt className="font-mono text-[10px] uppercase tracking-[0.08em] text-[#64748B]">Replaced in</dt>
          <dd className="font-mono text-[#0B1F3A]">{phase}</dd>
        </div>
        {ownsIn && (
          <div className="rounded-lg bg-[#F7F4EE] px-3 py-2 sm:col-span-2">
            <dt className="font-mono text-[10px] uppercase tracking-[0.08em] text-[#64748B]">Phase 2 worker owns</dt>
            <dd className="font-mono text-[#0B1F3A] whitespace-pre-wrap">{ownsIn}</dd>
          </div>
        )}
      </dl>
      <p className="mt-5 text-xs text-[#64748B]">
        See{' '}
        <Link
          href="/cockpit/"
          className="underline text-[#D9603B] hover:text-[#A64120]"
        >
          Overview
        </Link>{' '}
        for live actions until this segment is wired.
      </p>
    </section>
  );
}
