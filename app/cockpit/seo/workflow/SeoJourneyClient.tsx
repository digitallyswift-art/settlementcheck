'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import VisualWorkflowDiagram, { type VisualWorkflowStage } from '@/app/cockpit/components/VisualWorkflowDiagram';
import {
  ChartLineIcon,
  CheckCircleIcon,
  ChevronDownIcon,
  ChevronUpIcon,
  EditIcon,
  ShieldIcon,
} from '@/app/cockpit/components/CockpitIcons';

interface JourneyStep {
  number: string;
  title: string;
  shortCue: string;
  actor: 'Automatic' | 'AI + Safety rules' | 'You decide';
  highlight?: boolean;
  whatHappens: string;
  whyItProtectsYou: string;
  realExample: string;
  technicalNodes: string;
}

const JOURNEY_STEPS: JourneyStep[] = [
  {
    number: '1',
    title: 'Find quick wins',
    shortCue: 'Checks Google daily for pages close to page 1.',
    actor: 'Automatic',
    whatHappens:
      'Every morning at 03:30 UTC, SettlementCheck checks the last 28 days of Google Search Console data to spot existing pages ranking just below the top results or getting fewer clicks than expected.',
    whyItProtectsYou:
      'Only real search demand is considered, with no guesswork and no wasted AI calls. Searches with no matching page are automatically sent to your Content Topic Queue instead.',
    realExample:
      'Google shows your calculator page sitting at position #11 with 840 monthly views and a 1.2% click rate, so it is flagged as a quick win.',
    technicalNodes: 'Step 1 (Pull & cluster GSC data) · Step 2 (Opportunity fan-out)',
  },
  {
    number: '2',
    title: 'Draft & double-check',
    shortCue: 'Writes a clearer title or FAQ, then tries to poke holes in it.',
    actor: 'AI + Safety rules',
    whatHappens:
      'An AI writer reads your actual live page first, then drafts a sharper Google title, description, or helpful FAQ. Next, hard-coded safety rules check UK legal figures and Google length limits, and a second "devil\'s advocate" AI reviewer challenges the draft.',
    whyItProtectsYou:
      'Reading the live page prevents duplicate headings or FAQs. Hard rules enforce April 2026 statutory caps and pixel budgets, and the second reviewer catches weak or risky edits before you ever see them.',
    realExample:
      'Drafts a tighter 54-character Google title and one new FAQ, verifies the £751/week statutory cap is untouched, and passes the independent critic check.',
    technicalNodes: 'Step 2a (Strategist writer) · Step 2b (Safety gate) · Step 2c (Adversarial critic)',
  },
  {
    number: '3',
    title: 'Rate safety & queue',
    shortCue: 'Labels each idea by risk level and queues it for review.',
    actor: 'Automatic',
    whatHappens:
      'Each suggestion is sorted into Safe change, Standard review, or Core money page (protecting your homepage and calculators), packaged with a Before vs After preview, and saved to your Opportunities tab.',
    whyItProtectsYou:
      'High-value calculator and landing pages are automatically flagged as Core money pages so they never get bundled into one-click batch approvals.',
    realExample:
      'A minor guide FAQ is tagged "Safe change", while a calculator title update is tagged "Core money page" for individual review.',
    technicalNodes: 'Step 2d (HITL risk gate) · Step 2e (Finalise package) · Step 3 (Aggregate & stage)',
  },
  {
    number: '4',
    title: 'Your approval & 14-day trial',
    shortCue: 'Nothing goes live until you click Approve, with one-click undo.',
    actor: 'You decide',
    highlight: true,
    whatHappens:
      'You review the visual Google preview in Opportunities and choose Approve & Test (14 days), Edit, or Decline. Approved changes run a 14-day trial watched against live Google Search Console data.',
    whyItProtectsYou:
      'You have final sign-off on every word. If clicks or rankings dip during the 14-day trial, the watchdog alerts you so you can revert to the previous version in one click.',
    realExample:
      'You approve the clearer title. After 14 days, clicks rise from 1.2% to 2.6% and the update is marked a confirmed win in Outcomes.',
    technicalNodes: 'Human Sign-Off (/cockpit/seo/) · 14-day Canary & Watchdog (/cockpit/seo/outcomes/)',
  },
];

interface SeoJourneyClientProps {
  technicalHeading: string;
  technicalSubheading: string;
  technicalStages: VisualWorkflowStage[];
}

export default function SeoJourneyClient({
  technicalHeading,
  technicalSubheading,
  technicalStages,
}: SeoJourneyClientProps) {
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [showTechnical, setShowTechnical] = useState(false);

  const current = JOURNEY_STEPS[selectedIndex];

  return (
    <div className="space-y-6">
      {/* Main 4-Step Visual Journey Card */}
      <section className="rounded-2xl bg-white border border-[#E5DFD3] p-5 sm:p-6 space-y-6 shadow-[0_1px_2px_rgba(11,31,58,0.03)]">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <span className="font-mono text-[10px] font-bold uppercase tracking-[0.1em] text-[#A64120]">
              Step-by-step · Tap any stage
            </span>
            <h2 className="font-serif text-xl font-bold tracking-[-0.01em] text-[#0B1F3A] mt-0.5">
              From Google search data to your approval
            </h2>
          </div>
          <span className="text-xs text-[#64748B] font-medium">
            Runs automatically every day at 03:30 UTC
          </span>
        </div>

        {/* Connected 4-Step Horizontal Timeline */}
        <div className="relative">
          {/* Desktop connecting line behind step circles */}
          <div
            aria-hidden="true"
            className="hidden lg:block absolute top-6 left-[12%] right-[12%] h-[2px] bg-[#E5DFD3]"
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 relative z-10">
            {JOURNEY_STEPS.map((step, idx) => {
              const active = idx === selectedIndex;
              const StepIcon = iconForStep(idx);

              return (
                <button
                  key={step.number}
                  type="button"
                  onClick={() => setSelectedIndex(idx)}
                  aria-pressed={active}
                  className={`text-left rounded-2xl p-4 border transition-[background-color,border-color,box-shadow,transform] duration-150 ease-out active:scale-[0.985] motion-reduce:transition-none motion-reduce:active:scale-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#D9603B] focus-visible:outline-offset-2 ${
                    active
                      ? 'bg-[#0B1F3A] text-white border-[#0B1F3A] shadow-md'
                      : step.highlight
                      ? 'bg-[#FDF2EE] text-[#0B1F3A] border-[#F3C4B5] hover:border-[#D9603B]'
                      : 'bg-[#F7F4EE] text-[#0B1F3A] border-[#E5DFD3] hover:border-[#0B1F3A]/40'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`w-8 h-8 rounded-full font-serif text-sm font-bold inline-flex items-center justify-center shrink-0 ${
                        active
                          ? 'bg-[#D9603B] text-white'
                          : step.highlight
                          ? 'bg-[#D9603B] text-white'
                          : 'bg-white text-[#0B1F3A] border border-[#E5DFD3]'
                      }`}
                    >
                      {step.number}
                    </span>

                    <span
                      className={`text-[10px] font-semibold px-2.5 py-0.5 rounded-full whitespace-nowrap ${
                        active
                          ? 'bg-white/15 text-white'
                          : step.highlight
                          ? 'bg-white text-[#A64120] border border-[#F3C4B5]'
                          : 'bg-white text-[#475569] border border-[#E5DFD3]'
                      }`}
                    >
                      {step.actor}
                    </span>
                  </div>

                  <div className="mt-3 flex items-center gap-1.5">
                    <StepIcon
                      className={`w-4 h-4 shrink-0 ${
                        active
                          ? 'text-[#F08A68]'
                          : step.highlight
                          ? 'text-[#A64120]'
                          : 'text-[#64748B]'
                      }`}
                    />
                    <span className="font-serif text-base font-bold leading-snug">
                      {step.title}
                    </span>
                  </div>

                  <p
                    className={`mt-1.5 text-xs leading-relaxed ${
                      active ? 'text-[#CBD5E1]' : 'text-[#475569]'
                    }`}
                  >
                    {step.shortCue}
                  </p>
                </button>
              );
            })}
          </div>
        </div>

        {/* Selected Stage Detail — What · Why · Real Example */}
        <div
          aria-live="polite"
          className="rounded-2xl bg-[#F7F4EE] border border-[#E5DFD3] p-5 space-y-4"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-[#E5DFD3]">
            <div className="flex items-center gap-2.5">
              <span className="w-6 h-6 rounded-full bg-[#0B1F3A] text-white font-serif text-xs font-bold inline-flex items-center justify-center shrink-0">
                {current.number}
              </span>
              <h3 className="font-serif text-lg font-bold text-[#0B1F3A]">
                {current.title}
              </h3>
            </div>
            <span className="text-xs font-semibold text-[#A64120] bg-[#FDF2EE] border border-[#F3C4B5] px-2.5 py-1 rounded-full self-start sm:self-auto">
              Handled by: {current.actor}
            </span>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-3.5">
            <div className="rounded-xl bg-white border border-[#E5DFD3] p-4 space-y-1.5">
              <span className="block font-mono text-[10px] font-bold uppercase tracking-[0.08em] text-[#64748B]">
                What happens
              </span>
              <p className="text-xs sm:text-[13px] text-[#0B1F3A] leading-relaxed">
                {current.whatHappens}
              </p>
            </div>

            <div className="rounded-xl bg-white border border-[#E5DFD3] p-4 space-y-1.5">
              <span className="block font-mono text-[10px] font-bold uppercase tracking-[0.08em] text-[#A64120]">
                Why it protects you
              </span>
              <p className="text-xs sm:text-[13px] text-[#0B1F3A] leading-relaxed">
                {current.whyItProtectsYou}
              </p>
            </div>

            <div className="rounded-xl bg-white border border-[#E5DFD3] p-4 space-y-1.5">
              <span className="block font-mono text-[10px] font-bold uppercase tracking-[0.08em] text-[#64748B]">
                Real example
              </span>
              <p className="text-xs sm:text-[13px] text-[#475569] leading-relaxed italic">
                &ldquo;{current.realExample}&rdquo;
              </p>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-1 text-xs">
            <span className="text-[#64748B]">
              <strong className="text-[#475569]">Behind the scenes:</strong> {current.technicalNodes}
            </span>
            {current.number === '4' && (
              <Link
                href="/cockpit/seo/"
                className="min-h-[38px] px-4 py-1.5 rounded-xl bg-[#D9603B] hover:bg-[#C24D29] text-white text-xs font-semibold inline-flex items-center self-start sm:self-auto transition-colors"
              >
                Review Opportunities now →
              </Link>
            )}
          </div>
        </div>
      </section>

      {/* Collapsible Developer / Technical 8-Node Graph */}
      <div className="rounded-2xl bg-white/80 border border-[#E5DFD3] px-5 py-3.5">
        <button
          type="button"
          onClick={() => setShowTechnical((v) => !v)}
          className="w-full flex items-center justify-between gap-2 text-left text-xs font-semibold text-[#475569] hover:text-[#0B1F3A]"
        >
          <span>
            {showTechnical
              ? 'Hide technical pipeline (8 engineering nodes)'
              : 'View technical pipeline (8 engineering nodes)'}
          </span>
          {showTechnical ? (
            <ChevronUpIcon className="w-4 h-4 shrink-0" />
          ) : (
            <ChevronDownIcon className="w-4 h-4 shrink-0" />
          )}
        </button>

        {showTechnical && (
          <div className="mt-4 pt-4 border-t border-[#E5DFD3]">
            <VisualWorkflowDiagram
              heading={technicalHeading}
              subheading={technicalSubheading}
              stages={technicalStages}
            />
          </div>
        )}
      </div>
    </div>
  );
}

function iconForStep(idx: number) {
  switch (idx) {
    case 0:
      return ChartLineIcon;
    case 1:
      return EditIcon;
    case 2:
      return ShieldIcon;
    default:
      return CheckCircleIcon;
  }
}
