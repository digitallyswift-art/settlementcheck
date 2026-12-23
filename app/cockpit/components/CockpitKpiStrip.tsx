'use client';

import React from 'react';
import Link from 'next/link';

export interface CockpitKpiItem {
  label: string;
  value: string | number;
  hint: string;
  accent?: boolean;
  href?: string;
}

interface CockpitKpiStripProps {
  items: CockpitKpiItem[];
  ariaLabel?: string;
}

/**
 * Shared 2-to-4 tile visual KPI strip for Cockpit bucket headers.
 * Uses tabular-nums, WCAG AA coral accent (#A64120) for attention states,
 * and concise plain-English hints.
 */
export default function CockpitKpiStrip({
  items,
  ariaLabel = 'Section summary',
}: CockpitKpiStripProps) {
  const colClass =
    items.length <= 2
      ? 'grid-cols-2'
      : items.length === 3
      ? 'grid-cols-1 sm:grid-cols-3'
      : 'grid-cols-2 lg:grid-cols-4';

  return (
    <section className={`grid ${colClass} gap-3`} aria-label={ariaLabel}>
      {items.map((item) => {
        const content = (
          <div
            className={`rounded-2xl bg-white border p-4 space-y-1 transition-colors ${
              item.accent
                ? 'border-[#D9603B]/45'
                : 'border-[#E5DFD3]'
            } ${item.href ? 'hover:border-[#D9603B]' : ''}`}
          >
            <span className="block font-mono text-[10px] font-bold uppercase tracking-[0.08em] text-[#64748B]">
              {item.label}
            </span>
            <span
              className={`block font-serif text-2xl sm:text-3xl font-bold tabular-nums leading-tight ${
                item.accent ? 'text-[#A64120]' : 'text-[#0B1F3A]'
              }`}
            >
              {item.value}
            </span>
            <span className="block text-[11px] text-[#64748B]">{item.hint}</span>
          </div>
        );

        return item.href ? (
          <Link
            key={item.label}
            href={item.href}
            className="block rounded-2xl focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#D9603B] focus-visible:outline-offset-2"
          >
            {content}
          </Link>
        ) : (
          <div key={item.label}>{content}</div>
        );
      })}
    </section>
  );
}
