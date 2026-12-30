'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useAuth } from '@/lib/firebase/auth-context';
import type { CockpitJobRecord } from '@/lib/agentic-engine/services/cockpit-jobs-service';
import {
  ChartLineIcon,
  CheckCircleIcon,
  EditIcon,
  ExternalLinkIcon,
  GlobeIcon,
  InboxIcon,
  MonitorIcon,
  RefreshIcon,
  ShieldIcon,
  SlidersIcon,
  XIcon,
} from './CockpitIcons';
import { INTRODUCTIONS_OPEN } from '@/lib/introductions';
import { useCockpitRole } from './CockpitAccess';
import {
  COCKPIT_BUCKETS,
  bucketHrefFor,
  isBucketActive,
  isBucketPaused,
  type CockpitBucket,
  type CockpitBucketId,
  type SegmentId,
} from '@/lib/cockpit/segments/registry';

interface OverviewBadgePayload {
  cards?: Array<{ segment: SegmentId; count: number }>;
}

/**
 * Cockpit shell — 8-bucket desktop sidebar, translucent sticky status bar,
 * mobile bottom tab bar and menu sheet.
 *
 * One Bucket = One Sidebar Destination (zero vertical overflow on desktop).
 * Sub-views live inside each bucket's SegmentTabBar.
 */
export default function CockpitShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname() || '/cockpit/';
  const { user, getIdToken, signOut } = useAuth();
  const role = useCockpitRole();
  const isViewer = role === 'viewer';
  const [activeJob, setActiveJob] = useState<CockpitJobRecord | null>(null);
  const [badgeCounts, setBadgeCounts] = useState<Partial<Record<SegmentId, number>>>({});
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Poll active runner job for the status strip
  useEffect(() => {
    let mounted = true;
    const pollActiveJob = async () => {
      try {
        const token = await getIdToken();
        const headers: Record<string, string> = {};
        if (token) headers['Authorization'] = `Bearer ${token}`;
        const res = await fetch('/api/cockpit/jobs/?limit=5', { headers, cache: 'no-store' });
        if (!res.ok) return;
        const data = await res.json();
        if (!mounted || !Array.isArray(data.jobs)) return;
        const running = data.jobs.find(
          (j: CockpitJobRecord) => j.status === 'QUEUED' || j.status === 'RUNNING',
        );
        setActiveJob(running || null);
      } catch {
        // Non-fatal background indicator
      }
    };

    pollActiveJob();
    const timer = window.setInterval(pollActiveJob, 15000);
    return () => {
      mounted = false;
      window.clearInterval(timer);
    };
  }, [getIdToken]);

  // Poll pending action counts for sidebar badges
  useEffect(() => {
    let mounted = true;
    const loadCounts = async () => {
      try {
        const res = await fetch('/api/cockpit/overview/', { cache: 'no-store' });
        if (!res.ok) return;
        const payload = (await res.json()) as OverviewBadgePayload;
        if (!mounted || !Array.isArray(payload.cards)) return;
        const next: Partial<Record<SegmentId, number>> = {};
        for (const c of payload.cards) {
          next[c.segment] = c.count;
        }
        setBadgeCounts(next);
      } catch {
        // Non-fatal badge indicator
      }
    };

    loadCounts();
    const timer = window.setInterval(loadCounts, 60000);
    return () => {
      mounted = false;
      window.clearInterval(timer);
    };
  }, []);

  useEffect(() => {
    setMobileMenuOpen(false);
  }, [pathname]);

  const totalPending = Object.values(badgeCounts).reduce((sum, n) => sum + (n ?? 0), 0);

  const primaryMobileBuckets: CockpitBucket[] = [
    COCKPIT_BUCKETS[0], // Inbox
    COCKPIT_BUCKETS[2], // SEO
    COCKPIT_BUCKETS[4], // Leads
    COCKPIT_BUCKETS[INTRODUCTIONS_OPEN ? 5 : 3], // CRM, or Content while CRM is paused
  ];

  return (
    <div className="min-h-screen bg-[#F7F4EE] text-[#0B1F3A] flex flex-col lg:flex-row">
      {/* Desktop Sidebar — 8 scannable buckets, zero scrollbars */}
      <aside className="hidden lg:flex lg:flex-col lg:w-60 lg:shrink-0 bg-[#0B1F3A] text-white border-r border-white/10 min-h-screen sticky top-0 h-screen">
        <div className="px-5 py-5 border-b border-white/10">
          <Link
            href="/"
            className="font-serif text-xl font-bold tracking-[-0.02em] text-white block focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#D9603B] focus-visible:outline-offset-2 rounded"
          >
            SettlementCheck
          </Link>
          <span className="inline-block mt-1.5 font-mono text-[10px] font-bold uppercase tracking-[0.1em] px-2 py-0.5 rounded bg-[#D9603B] text-white">
            {isViewer ? 'Read-only' : 'Owner Cockpit'}
          </span>
        </div>

        <nav aria-label="Cockpit navigation" className="flex-1 px-3 py-4 space-y-1">
          {COCKPIT_BUCKETS.map((bucket, idx) => {
            const active = isBucketActive(pathname, bucket);
            const Icon = iconForBucket(bucket.id);
            const count =
              bucket.id === 'overview'
                ? totalPending
                : bucket.countSegment
                ? badgeCounts[bucket.countSegment] ?? 0
                : 0;

            return (
              <React.Fragment key={bucket.id}>
                {idx === 2 && <div className="my-2.5 border-t border-white/10" aria-hidden="true" />}
                {idx === 7 && <div className="my-2.5 border-t border-white/10" aria-hidden="true" />}
                <Link
                  href={bucketHrefFor(bucket, role)}
                  aria-current={active ? 'page' : undefined}
                  className={`group flex items-center justify-between gap-2.5 px-3 py-2.5 rounded-xl text-sm font-semibold transition-[background-color,color,transform] duration-150 ease-out active:scale-[0.985] motion-reduce:transition-none motion-reduce:active:scale-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#D9603B] focus-visible:outline-offset-2 ${
                    active
                      ? 'bg-[#D9603B] text-white shadow-sm'
                      : 'text-[#CBD5E1] hover:bg-white/10 hover:text-white'
                  }`}
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <Icon
                      className={`w-4 h-4 shrink-0 ${
                        active ? 'text-white' : 'text-[#94A3B8] group-hover:text-white'
                      }`}
                    />
                    <span className="truncate">{bucket.label}</span>
                  </span>
                  {isBucketPaused(bucket) && (
                    <span className="font-mono text-[10px] uppercase tracking-wider text-[#CBD5E1] shrink-0">
                      Paused
                    </span>
                  )}
                  {count > 0 && (
                    <span
                      aria-label={`${count} pending`}
                      className={`font-mono text-[11px] font-bold tabular-nums px-2 py-0.5 rounded-full shrink-0 ${
                        active
                          ? 'bg-white/20 text-white'
                          : 'bg-[#D9603B] text-white'
                      }`}
                    >
                      {count}
                    </span>
                  )}
                </Link>
              </React.Fragment>
            );
          })}
        </nav>

        <div className="p-4 border-t border-white/10 space-y-3">
          {activeJob && (
            <Link
              href={`/cockpit/jobs/${activeJob.id}/`}
              className="block p-3 rounded-xl bg-white/10 hover:bg-white/15 border border-[#D9603B]/60 transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#D9603B] focus-visible:outline-offset-2"
            >
              <div className="flex items-center gap-2 text-xs font-semibold text-white">
                <RefreshIcon className="w-3.5 h-3.5 text-[#D9603B] animate-spin motion-reduce:animate-none shrink-0" />
                <span className="truncate">Running: {activeJob.title}</span>
              </div>
              <span className="block font-mono text-[10px] text-[#FFE8DF] mt-1">
                Step: {activeJob.current_step || 'queued'}
              </span>
            </Link>
          )}

          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="text-[#CBD5E1] truncate" title={user?.email || 'Signed in'}>
              {user?.email || 'Signed in'}
            </span>
            <button
              type="button"
              onClick={signOut}
              className="px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white text-[11px] font-semibold shrink-0 transition-colors active:scale-[0.97] motion-reduce:active:scale-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#D9603B] focus-visible:outline-offset-2"
            >
              Sign Out
            </button>
          </div>
        </div>
      </aside>

      {/* Mobile Top Bar */}
      <header className="lg:hidden bg-[#0B1F3A] text-white px-4 py-3 flex items-center justify-between gap-3 sticky top-0 z-40 shadow-sm">
        <div className="flex items-center gap-2 min-w-0">
          <Link href="/cockpit/" className="font-serif text-lg font-bold tracking-tight truncate">
            SettlementCheck
          </Link>
          <span className="font-mono text-[10px] font-bold uppercase px-1.5 py-0.5 rounded bg-[#D9603B] text-white shrink-0">
            Cockpit
          </span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {activeJob && (
            <Link
              href={`/cockpit/jobs/${activeJob.id}/`}
              className="px-2.5 py-1.5 rounded-full bg-[#D9603B] text-white text-[11px] font-semibold inline-flex items-center gap-1.5"
            >
              <RefreshIcon className="w-3 h-3 animate-spin motion-reduce:animate-none" />
              <span>Live Job</span>
            </Link>
          )}
          <button
            type="button"
            onClick={() => setMobileMenuOpen((v) => !v)}
            className="min-h-[40px] px-3 py-1.5 rounded-lg bg-white/10 text-xs font-semibold"
          >
            {mobileMenuOpen ? 'Close' : 'Menu'}
          </button>
        </div>
      </header>

      {/* Mobile Bottom Sheet Menu */}
      {mobileMenuOpen && (
        <>
          <div
            className="lg:hidden fixed inset-0 bg-[#0B1F3A]/40 backdrop-blur-[2px] z-40"
            onClick={() => setMobileMenuOpen(false)}
            aria-hidden="true"
          />
          <div className="lg:hidden fixed inset-x-0 bottom-[60px] bg-[#0B1F3A] text-white border-t border-white/15 px-4 py-4 space-y-3 z-50 rounded-t-2xl shadow-2xl max-h-[75vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-2 border-b border-white/10">
              <span className="font-mono text-[10px] font-bold uppercase tracking-[0.08em] text-[#F08A68]">
                Cockpit Sections
              </span>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="p-1.5 rounded-lg bg-white/10 text-white"
                aria-label="Close menu"
              >
                <XIcon className="w-4 h-4" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2">
              {COCKPIT_BUCKETS.map((bucket) => {
                const active = isBucketActive(pathname, bucket);
                const count =
                  bucket.id === 'overview'
                    ? totalPending
                    : bucket.countSegment
                    ? badgeCounts[bucket.countSegment] ?? 0
                    : 0;
                return (
                  <Link
                    key={bucket.id}
                    href={bucketHrefFor(bucket, role)}
                    className={`px-3 py-2.5 rounded-xl text-xs font-semibold flex items-center justify-between ${
                      active ? 'bg-[#D9603B] text-white' : 'bg-white/5 text-[#E2E8F0]'
                    }`}
                  >
                    <span>{bucket.label}</span>
                    {isBucketPaused(bucket) && <span className="font-mono text-[10px] uppercase">Paused</span>}
                    {count > 0 && (
                      <span className="font-mono text-[10px] font-bold tabular-nums px-1.5 py-0.5 rounded-full bg-white/20">
                        {count}
                      </span>
                    )}
                  </Link>
                );
              })}
            </div>
            <div className="pt-2 border-t border-white/10 flex items-center justify-between text-xs">
              <span className="text-[#94A3B8] truncate">{user?.email || 'Signed in'}</span>
              <button
                type="button"
                onClick={signOut}
                className="px-3 py-1.5 rounded-lg bg-white/10 text-white font-semibold"
              >
                Sign Out
              </button>
            </div>
          </div>
        </>
      )}

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col pb-28 lg:pb-10">
        {/* Translucent sticky status bar (Apple material hierarchy) */}
        <div className="hidden lg:flex items-center justify-between gap-4 sticky top-0 z-30 bg-[#F7F4EE]/85 backdrop-blur-md border-b border-[#E5DFD3]/90 px-6 py-2.5 supports-[backdrop-filter]:bg-[#F7F4EE]/75">
          <div className="flex items-center gap-3 text-xs text-[#475569]">
            <Link
              href="/cockpit/system/"
              title="View CI verification gate and runner health"
              className="inline-flex items-center gap-1.5 font-mono text-[11px] font-semibold px-2.5 py-1 rounded-full bg-white/90 hover:bg-white border border-[#E5DFD3] text-[#0B1F3A] transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#D9603B] focus-visible:outline-offset-2"
            >
              <ShieldIcon className="w-3.5 h-3.5 text-[#A64120]" />
              <span>CI Verify Gate: Active</span>
            </Link>
            <span className="inline-flex items-center gap-1.5 text-xs text-[#475569]">
              <CheckCircleIcon className="w-3.5 h-3.5 text-[#0B1F3A]" />
              <span>Human sign-off required before live publish</span>
            </span>
          </div>

          <div className="flex items-center gap-3">
            {activeJob ? (
              <Link
                href={`/cockpit/jobs/${activeJob.id}/`}
                className="px-3 py-1.5 rounded-full bg-[#FDF2EE] hover:bg-[#FCE6DE] border border-[#F3C4B5] text-[#A64120] text-xs font-semibold inline-flex items-center gap-1.5 transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#D9603B] focus-visible:outline-offset-2"
              >
                <RefreshIcon className="w-3.5 h-3.5 animate-spin motion-reduce:animate-none" />
                <span>{activeJob.title}</span>
              </Link>
            ) : (
              <Link
                href="/cockpit/system/"
                className="font-mono text-[11px] text-[#475569] hover:text-[#0B1F3A] inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full hover:bg-white/80 transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#D9603B] focus-visible:outline-offset-2"
              >
                <ChartLineIcon className="w-3.5 h-3.5" />
                <span>All runners idle</span>
              </Link>
            )}
          </div>
        </div>

        <main id="main-content" className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 py-5 sm:py-7">
          {isViewer && (
            <p role="note" className="mb-5 rounded-lg border border-rule bg-card px-4 py-3 text-sm text-muted">
              <strong className="text-ink">You have read-only access.</strong> You can look around, but
              buttons that change something will not work. Personal details are hidden.
            </p>
          )}
          {children}
        </main>
      </div>

      {/* Mobile Sticky Bottom Tab Bar */}
      <nav
        aria-label="Mobile cockpit navigation"
        className="lg:hidden fixed bottom-0 inset-x-0 z-40 bg-white/95 backdrop-blur-md border-t border-[#E5DFD3] grid grid-cols-5 px-1 pt-1 pb-[max(0.25rem,env(safe-area-inset-bottom))] shadow-lg"
      >
        {primaryMobileBuckets.map((bucket) => {
          const active = isBucketActive(pathname, bucket);
          const TabIcon = iconForBucket(bucket.id);
          return (
            <Link
              key={bucket.id}
              href={bucketHrefFor(bucket, role)}
              aria-current={active ? 'page' : undefined}
              className={`min-h-[48px] rounded-lg flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold transition-colors ${
                active ? 'text-[#A64120] bg-[#FDF2EE]' : 'text-[#475569]'
              }`}
            >
              <TabIcon className="w-4 h-4" />
              <span className="truncate max-w-full px-1">{bucket.shortLabel}</span>
            </Link>
          );
        })}
        <button
          type="button"
          onClick={() => setMobileMenuOpen((v) => !v)}
          className={`min-h-[48px] rounded-lg flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold ${
            mobileMenuOpen ? 'text-[#A64120] bg-[#FDF2EE]' : 'text-[#475569]'
          }`}
        >
          {mobileMenuOpen ? <XIcon className="w-4 h-4" /> : <SlidersIcon className="w-4 h-4" />}
          <span>More</span>
        </button>
      </nav>
    </div>
  );
}

function iconForBucket(id: CockpitBucketId) {
  switch (id) {
    case 'overview':
      return InboxIcon;
    case 'analytics':
      return ChartLineIcon;
    case 'seo':
      return GlobeIcon;
    case 'content':
      return EditIcon;
    case 'leads':
      return MonitorIcon;
    case 'crm':
      return ShieldIcon;
    case 'outreach':
      return ExternalLinkIcon;
    case 'system':
      return SlidersIcon;
  }
}
