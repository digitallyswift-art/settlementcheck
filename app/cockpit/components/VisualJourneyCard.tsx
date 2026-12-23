'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import VisualWorkflowDiagram, {
  type VisualWorkflowStage,
} from '@/app/cockpit/components/VisualWorkflowDiagram';
import {
  ChartLineIcon,
  CheckCircleIcon,
  ChevronDownIcon,
  ChevronUpIcon,
  EditIcon,
  ShieldIcon,
} from '@/app/cockpit/components/CockpitIcons';

export interface JourneyStep {
  number: string;
  title: string;
  shortCue: string;
  actor: 'Automatic' | 'AI + Safety rules' | 'You decide';
  highlight?: boolean;
  whatHappens: string;
  whyItProtectsYou: string;
  realExample: string;
  technicalNodes: string;
  cta?: { label: string; href: string };
}

export interface BucketConnection {
  direction: string;
  title: string;
  detail: string;
  href: string;
}

interface VisualJourneyCardProps {
  eyebrow?: string;
  heading: string;
  scheduleNote?: string;
  steps: JourneyStep[];
  connections?: BucketConnection[];
  connectionsHeading?: string;
  technicalDiagram?: {
    toggleLabel?: string;
    heading: string;
    subheading: string;
    stages: VisualWorkflowStage[];
  };
}

/**
 * Shared 4-step plain-English visual journey with interactive What / Why / Example
 * inspector, cross-bucket connection cards, and a collapsible technical pipeline.
 */
export default function VisualJourneyCard({
  eyebrow = 'Step-by-step · Tap any stage',
  heading,
  scheduleNote,
  steps,
  connections,
  connectionsHeading = 'How this connects to the rest of your cockpit',
  technicalDiagram,
}: VisualJourneyCardProps) {
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [showTechnical, setShowTechnical] = useState(false);

  const current = steps[selectedIndex] || steps[0];

  return (
    <div className="space-y-6">
      <section className="rounded-2xl bg-white border border-[#E5DFD3] p-5 sm:p-6 space-y-6 shadow-[0_1px_2px_rgba(11,31,58,0.03)]">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <span className="font-mono text-[10px] font-bold uppercase tracking-[0.1em] text-[#A64120]">
              {eyebrow}
            </span>
            <h2 className="font-serif text-xl font-bold tracking-[-0.01em] text-[#0B1F3A] mt-0.5">
              {heading}
            </h2>
          </div>
          {scheduleNote && (
            <span className="text-xs text-[#64748B] font-medium">{scheduleNote}</span>
          )}
        </div>

        {/* Connected Horizontal Timeline */}
        <div className="relative">
          <div
            aria-hidden="true"
            className="hidden lg:block absolute top-6 left-[12%] right-[12%] h-[2px] bg-[#E5DFD3]"
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 relative z-10">
            {steps.map((step, idx) => {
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
                        active || step.highlight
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
        {current && (
          <div
            aria-live="polite"
            className="rounded-2xl bg-[#F7F4EE] border border-[#E5DFD3] p-5 space-y-4"
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-[#E5DFD3]">
              <div className="flex items-center gap-2.5">
                <span className="w-6 h-6 rounded-full bg-[#0B1F3A] text-white font-serif text-xs font-bold inline-flex items-center justify-center shrink-0">
                  {current.number}
                </span>
                <h3 className="font-serif text-lg font-bold text-[#0B1F3A]">{current.title}</h3>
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
                <strong className="text-[#475569]">Behind the scenes:</strong>{' '}
                {current.technicalNodes}
              </span>
              {current.cta && (
                <Link
                  href={current.cta.href}
                  className="min-h-[38px] px-4 py-1.5 rounded-xl bg-[#D9603B] hover:bg-[#C24D29] text-white text-xs font-semibold inline-flex items-center self-start sm:self-auto transition-colors"
                >
                  {current.cta.label}
                </Link>
              )}
            </div>
          </div>
        )}
      </section>

      {/* Optional Cross-Bucket Connections */}
      {connections && connections.length > 0 && (
        <section className="rounded-2xl bg-white border border-[#E5DFD3] p-5 space-y-3">
          <h2 className="font-serif text-base font-bold text-[#0B1F3A]">{connectionsHeading}</h2>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
            {connections.map((conn) => (
              <Link
                key={`${conn.direction}-${conn.title}`}
                href={conn.href}
                className="rounded-xl bg-[#F7F4EE] hover:bg-[#EFEAE0] border border-[#E5DFD3] p-3.5 transition-colors block"
              >
                <span className="font-mono text-[10px] font-bold uppercase tracking-[0.08em] text-[#A64120] block">
                  {conn.direction}
                </span>
                <strong className="text-[#0B1F3A] block mt-1">{conn.title}</strong>
                <span className="text-[#475569] block mt-0.5">{conn.detail}</span>
              </Link>
            ))}
          </div>
        </section>
      )}

      {/* Collapsible Master-Detail Technical Pipeline */}
      {technicalDiagram && (
        <div className="rounded-2xl bg-white/80 border border-[#E5DFD3] px-5 py-3.5">
          <button
            type="button"
            onClick={() => setShowTechnical((v) => !v)}
            className="w-full flex items-center justify-between gap-2 text-left text-xs font-semibold text-[#475569] hover:text-[#0B1F3A]"
          >
            <span>
              {showTechnical
                ? `Hide ${technicalDiagram.toggleLabel || `technical pipeline (${technicalDiagram.stages.length} engineering nodes)`}`
                : `View ${technicalDiagram.toggleLabel || `technical pipeline (${technicalDiagram.stages.length} engineering nodes)`}`}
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
                heading={technicalDiagram.heading}
                subheading={technicalDiagram.subheading}
                stages={technicalDiagram.stages}
              />
            </div>
          )}
        </div>
      )}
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
