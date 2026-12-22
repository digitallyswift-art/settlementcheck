'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useAuth } from '@/lib/firebase/auth-context';
import type { CockpitJobRecord } from '@/lib/agentic-engine/services/cockpit-jobs-service';
import {
  ChartLineIcon,
  CheckCircleIcon,
  InboxIcon,
  MonitorIcon,
  RefreshIcon,
  ShieldIcon,
  SlidersIcon,
  XIcon,
} from './CockpitIcons';
import {
  SEGMENT_REGISTRY,
  STANDALONE_NAV_ITEMS,
  isSegmentNavItemActive,
  type SegmentNavItem,
} from '@/lib/cockpit/segments/registry';

/**
 * Cockpit shell — desktop sidebar, mobile bottom bar, mobile menu sheet.
 *
 * Phase 1: reads SEGMENT_REGISTRY as the single source of truth. The sidebar
 * groups items by segment heading (SEO / Content / Leads / CRM / Outreach /
 * System) and Overview + Analytics + Map sit above as standalone.
 *
 * Adding a route means editing lib/cockpit/segments/registry.ts; the sidebar
 * picks it up from there.
 */
export default function CockpitShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname() || '/cockpit/';
  const { user, getIdToken, signOut } = useAuth();
  const [activeJob, setActiveJob] = useState<CockpitJobRecord | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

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
          (j: CockpitJobRecord) => j.status === 'QUEUED' || j.status === 'RUNNING'
        );
        setActiveJob(running || null);
      } catch {
        // Non-fatal background indicator
      }
    };

    pollActiveJob();
    const timer = window.setInterval(pollActiveJob, 10000);
    return () => {
      mounted = false;
      window.clearInterval(timer);
    };
  }, [getIdToken]);

  useEffect(() => {
    setMobileMenuOpen(false);
  }, [pathname]);

  // Primary mobile tabs: Overview + first item of each segment that has volume.
  const primaryMobileItems: SegmentNavItem[] = [
    STANDALONE_NAV_ITEMS[0], // Overview
    SEGMENT_REGISTRY.find((s) => s.id === 'leads')?.items[0] ?? STANDALONE_NAV_ITEMS[0],
    SEGMENT_REGISTRY.find((s) => s.id === 'crm')?.items[0] ?? STANDALONE_NAV_ITEMS[0],
    SEGMENT_REGISTRY.find((s) => s.id === 'content')?.items[0] ?? STANDALONE_NAV_ITEMS[0],
  ];

  return (
    <div className="min-h-screen bg-[#F7F4EE] text-[#0B1F3A] flex flex-col lg:flex-row">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:shrink-0 bg-[#0B1F3A] text-white border-r border-white/10 min-h-screen sticky top-0 h-screen">
        <div className="px-5 py-5 border-b border-white/10">
          <Link href="/" className="font-serif text-xl font-bold tracking-tight text-white block">
            SettlementCheck
          </Link>
          <span className="inline-block mt-1 font-mono text-[10px] font-bold uppercase tracking-[0.08em] px-2 py-0.5 rounded bg-[#D9603B] text-white">
            Cockpit v2
          </span>
        </div>

        <nav aria-label="Cockpit navigation" className="flex-1 px-3 py-4 space-y-4 overflow-y-auto">
          <div className="space-y-1">
            {STANDALONE_NAV_ITEMS.map((item) => (
              <SidebarLink key={item.href} item={item} pathname={pathname} />
            ))}
          </div>

          {SEGMENT_REGISTRY.map((segment) => (
            <div key={segment.id} className="space-y-1">
              <div className="px-3.5 pt-1">
                <span className="font-mono text-[10px] font-bold uppercase tracking-[0.12em] text-[#F08A68]">
                  {segment.heading}
                </span>
                <p className="text-[10px] text-[#94A3B8] mt-0.5 leading-tight">
                  {segment.tagline}
                </p>
              </div>
              {segment.items.map((item) => (
                <SidebarLink key={item.href} item={item} pathname={pathname} />
              ))}
            </div>
          ))}
        </nav>

        <div className="p-4 border-t border-white/10 space-y-3">
          {activeJob && (
            <Link
              href={`/cockpit/jobs/${activeJob.id}/`}
              className="block p-3 rounded-xl bg-white/10 hover:bg-white/15 border border-[#D9603B]/60 transition-colors"
            >
              <div className="flex items-center gap-2 text-xs font-semibold text-white">
                <RefreshIcon className="w-3.5 h-3.5 text-[#D9603B] animate-spin shrink-0" />
                <span className="truncate">Running: {activeJob.title}</span>
              </div>
              <span className="block font-mono text-[10px] text-[#FFE8DF] mt-1">
                Step: {activeJob.current_step || 'queued'} → View live
              </span>
            </Link>
          )}

          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="text-[#CBD5E1] truncate">{user?.email || 'Admin'}</span>
            <button
              type="button"
              onClick={signOut}
              className="px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white text-[11px] font-semibold shrink-0"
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
              <RefreshIcon className="w-3 h-3 animate-spin" />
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
            className="lg:hidden fixed inset-0 bg-[#0B1F3A]/40 z-40"
            onClick={() => setMobileMenuOpen(false)}
            aria-hidden="true"
          />
          <div className="lg:hidden fixed inset-x-0 bottom-[60px] bg-[#0B1F3A] text-white border-t border-white/15 px-4 py-4 space-y-4 z-50 rounded-t-2xl shadow-2xl max-h-[75vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-1 border-b border-white/10">
              <span className="font-mono text-[10px] font-bold uppercase tracking-[0.08em] text-[#F08A68]">
                All Cockpit Views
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
            <div className="grid grid-cols-1 gap-1.5">
              {STANDALONE_NAV_ITEMS.map((item) => (
                <MobileSheetLink key={item.href} item={item} pathname={pathname} />
              ))}
            </div>
            {SEGMENT_REGISTRY.map((segment) => (
              <div key={segment.id} className="space-y-1.5">
                <span className="block font-mono text-[10px] font-bold uppercase tracking-[0.12em] text-[#F08A68] px-1">
                  {segment.heading}
                </span>
                <div className="grid grid-cols-1 gap-1.5">
                  {segment.items.map((item) => (
                    <MobileSheetLink key={item.href} item={item} pathname={pathname} />
                  ))}
                </div>
              </div>
            ))}
            <div className="pt-2 border-t border-white/10 flex items-center justify-between text-xs">
              <span className="text-[#94A3B8] truncate">{user?.email || 'Admin'}</span>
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
      <div className="flex-1 min-w-0 flex flex-col pb-28 lg:pb-8">
        <div className="hidden lg:flex items-center justify-between gap-4 bg-white border-b border-[#E5DFD3] px-6 py-3">
          <div className="flex items-center gap-3 text-xs text-[#475569]">
            <span className="inline-flex items-center gap-1.5 font-mono text-[11px] font-semibold px-2.5 py-1 rounded-full bg-[#F7F4EE] border border-[#E5DFD3] text-[#0B1F3A]">
              <ShieldIcon className="w-3.5 h-3.5 text-[#D9603B]" />
              <span>CI Verify Gate: Active</span>
            </span>
            <span className="inline-flex items-center gap-1.5 text-xs">
              <CheckCircleIcon className="w-3.5 h-3.5 text-[#0B1F3A]" />
              <span>Human sign-off required before live publish</span>
            </span>
          </div>

          <div className="flex items-center gap-3">
            {activeJob ? (
              <Link
                href={`/cockpit/jobs/${activeJob.id}/`}
                className="px-3 py-1.5 rounded-full bg-[#FDF2EE] border border-[#F3C4B5] text-[#D9603B] text-xs font-semibold inline-flex items-center gap-1.5"
              >
                <RefreshIcon className="w-3.5 h-3.5 animate-spin" />
                <span>{activeJob.title}</span>
              </Link>
            ) : (
              <span className="font-mono text-[11px] text-[#64748B] inline-flex items-center gap-1.5">
                <ChartLineIcon className="w-3.5 h-3.5" />
                <span>All runners idle</span>
              </span>
            )}
          </div>
        </div>

        <main id="main-content" className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 py-5 sm:py-6">
          {children}
        </main>
      </div>

      {/* Mobile Sticky Bottom Tab Bar */}
      <nav
        aria-label="Mobile cockpit navigation"
        className="lg:hidden fixed bottom-0 inset-x-0 z-40 bg-white border-t border-[#E5DFD3] grid grid-cols-5 px-1 pt-1 pb-[max(0.25rem,env(safe-area-inset-bottom))] shadow-lg"
      >
        {primaryMobileItems.map((item) => {
          const active = isSegmentNavItemActive(pathname, item);
          const TabIcon = iconForHref(item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`min-h-[48px] rounded-lg flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold transition-colors ${
                active ? 'text-[#D9603B] bg-[#FDF2EE]' : 'text-[#475569]'
              }`}
            >
              <TabIcon className="w-4 h-4" />
              <span className="truncate max-w-full px-1">{item.shortLabel}</span>
            </Link>
          );
        })}
        <button
          type="button"
          onClick={() => setMobileMenuOpen((v) => !v)}
          className={`min-h-[48px] rounded-lg flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold ${
            mobileMenuOpen ? 'text-[#D9603B] bg-[#FDF2EE]' : 'text-[#475569]'
          }`}
        >
          {mobileMenuOpen ? <XIcon className="w-4 h-4" /> : <ChartLineIcon className="w-4 h-4" />}
          <span>More</span>
        </button>
      </nav>
    </div>
  );
}

function SidebarLink({ item, pathname }: { item: SegmentNavItem; pathname: string }) {
  const active = isSegmentNavItemActive(pathname, item);
  return (
    <Link
      href={item.href}
      className={`block px-3.5 py-2.5 rounded-xl transition-colors ${
        active
          ? 'bg-[#D9603B] text-white shadow-sm'
          : 'text-[#CBD5E1] hover:bg-white/10 hover:text-white'
      }`}
    >
      <span className="block text-sm font-semibold leading-tight">{item.label}</span>
      <span
        className={`block text-[11px] mt-0.5 ${
          active ? 'text-[#FFE8DF]' : 'text-[#94A3B8]'
        }`}
      >
        {item.description}
      </span>
    </Link>
  );
}

function MobileSheetLink({ item, pathname }: { item: SegmentNavItem; pathname: string }) {
  const active = isSegmentNavItemActive(pathname, item);
  return (
    <Link
      href={item.href}
      className={`px-3 py-2.5 rounded-lg text-xs font-semibold flex items-center justify-between ${
        active ? 'bg-[#D9603B] text-white' : 'bg-white/5 text-[#E2E8F0]'
      }`}
    >
      <span>{item.label}</span>
      <span className="text-[10px] opacity-80 ml-2 truncate">{item.description}</span>
    </Link>
  );
}

function iconForHref(href: string) {
  if (href === '/cockpit/') return MonitorIcon;
  if (href.startsWith('/cockpit/leads/')) return InboxIcon;
  if (href.startsWith('/cockpit/crm/') || href.startsWith('/cockpit/firms/')) return ShieldIcon;
  if (href.startsWith('/cockpit/content/')) return SlidersIcon;
  return ChartLineIcon;
}
