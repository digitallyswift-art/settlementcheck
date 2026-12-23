'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  getBucketById,
  isTabActive,
  type CockpitBucketId,
} from '@/lib/cockpit/segments/registry';

interface SegmentTabBarProps {
  bucketId: CockpitBucketId;
}

/**
 * Apple-style segmented control bar for multi-view cockpit buckets.
 * Keeps all views for a segment (e.g. SEO Opportunities / Outcomes / Workflow)
 * inside one clear destination with instant tactile press feedback and
 * unambiguous active state.
 */
export default function SegmentTabBar({ bucketId }: SegmentTabBarProps) {
  const pathname = usePathname() || '/cockpit/';
  const bucket = getBucketById(bucketId);

  if (!bucket || bucket.tabs.length === 0) return null;

  return (
    <nav
      aria-label={`${bucket.label} sections`}
      className="mb-5 overflow-x-auto pb-1 -mx-1 px-1"
    >
      <div className="inline-flex items-center gap-1 rounded-xl bg-[#EAE4D8] p-1 border border-[#DDD5C7]">
        {bucket.tabs.map((tab) => {
          const active = isTabActive(pathname, tab);
          return (
            <Link
              key={tab.href}
              href={tab.href}
              aria-current={active ? 'page' : undefined}
              className={`min-h-[36px] px-3.5 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap inline-flex items-center transition-[background-color,color,box-shadow,transform] duration-150 ease-out active:scale-[0.98] motion-reduce:transition-none motion-reduce:active:scale-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#D9603B] focus-visible:outline-offset-2 ${
                active
                  ? 'bg-white text-[#0B1F3A] shadow-sm ring-1 ring-black/5'
                  : 'text-[#475569] hover:text-[#0B1F3A] hover:bg-white/50'
              }`}
            >
              {tab.label}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
