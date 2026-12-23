'use client';

import React, { useEffect, useState } from 'react';

export interface VisualWorkflowStage {
  id: string;
  stepNumber: string;
  title: string;
  subtitle: string;
  kind: 'code' | 'llm' | 'human';
  reads: string;
  writes: string;
  handsOffTo: string;
  plainEnglish: string;
  badgeText?: string;
}

interface VisualWorkflowDiagramProps {
  heading: string;
  subheading: string;
  stages: VisualWorkflowStage[];
  activeStageId?: string | null;
}

const KIND_STYLES: Record<
  VisualWorkflowStage['kind'],
  { label: string; shortLabel: string; pill: string; dot: string }
> = {
  code: {
    label: 'Deterministic code · 0 tokens',
    shortLabel: 'Code · 0 tokens',
    pill: 'bg-[#F7F4EE] text-[#0B1F3A] border-[#DDD5C7]',
    dot: 'bg-[#0B1F3A] text-white',
  },
  llm: {
    label: 'AI model step',
    shortLabel: 'AI',
    pill: 'bg-[#FDF2EE] text-[#A64120] border-[#F3C4B5]',
    dot: 'bg-[#D9603B] text-white',
  },
  human: {
    label: 'Human sign-off',
    shortLabel: 'Human',
    pill: 'bg-[#0B1F3A] text-white border-[#0B1F3A]',
    dot: 'bg-[#0B1F3A] text-white ring-2 ring-[#D9603B]',
  },
};

export default function VisualWorkflowDiagram({
  heading,
  subheading,
  stages,
  activeStageId = null,
}: VisualWorkflowDiagramProps) {
  const [selectedId, setSelectedId] = useState<string>(activeStageId || stages[0]?.id || '');

  useEffect(() => {
    if (activeStageId) {
      setSelectedId(activeStageId);
    }
  }, [activeStageId]);

  const currentSelected = stages.find((s) => s.id === selectedId) || stages[0];
  const selectedIndex = Math.max(
    0,
    stages.findIndex((s) => s.id === currentSelected?.id),
  );

  return (
    <section className="rounded-2xl bg-white border border-[#E5DFD3] p-5 sm:p-6 space-y-5">
      {/* Header + Legend */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 border-b border-[#EFEAE0] pb-4">
        <div className="space-y-0.5">
          <span className="font-mono text-[10px] font-bold uppercase tracking-[0.1em] text-[#A64120]">
            Technical Pipeline · {stages.length} Nodes
          </span>
          <h2 className="font-serif text-lg sm:text-xl font-bold tracking-[-0.01em] text-[#0B1F3A]">
            {heading}
          </h2>
          <p className="text-xs text-[#475569]">{subheading}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-[10px] font-mono shrink-0">
          <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-[#F7F4EE] border border-[#DDD5C7] text-[#0B1F3A]">
            <span className="w-1.5 h-1.5 rounded-full bg-[#0B1F3A]" />
            Code (0 tokens)
          </span>
          <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-[#FDF2EE] border border-[#F3C4B5] text-[#A64120]">
            <span className="w-1.5 h-1.5 rounded-full bg-[#D9603B]" />
            AI step
          </span>
        </div>
      </div>

      {/* Master-Detail Split: Left Connected Vertical Rail | Right Sticky Inspector */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left: Connected Vertical Pipeline Rail */}
        <ol className="lg:col-span-5 relative space-y-2" aria-label="Pipeline stages">
          {/* Continuous vertical rail line */}
          <div
            aria-hidden="true"
            className="absolute left-[19px] top-5 bottom-5 w-[2px] bg-[#E5DFD3]"
          />

          {stages.map((stage, idx) => {
            const isRunning = activeStageId === stage.id;
            const isSelected = currentSelected?.id === stage.id;
            const kind = KIND_STYLES[stage.kind];

            return (
              <li key={stage.id} className="relative">
                <button
                  type="button"
                  onClick={() => setSelectedId(stage.id)}
                  aria-current={isSelected ? 'step' : undefined}
                  className={`w-full text-left pl-11 pr-3.5 py-3 rounded-xl border transition-[background-color,border-color,box-shadow,transform] duration-150 ease-out active:scale-[0.99] motion-reduce:transition-none motion-reduce:active:scale-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#D9603B] focus-visible:outline-offset-2 ${
                    isRunning
                      ? 'bg-[#FDF2EE] border-[#D9603B] ring-2 ring-[#D9603B]/25 shadow-sm'
                      : isSelected
                      ? 'bg-[#0B1F3A] text-white border-[#0B1F3A] shadow-sm'
                      : 'bg-[#F7F4EE]/70 text-[#0B1F3A] border-[#E5DFD3] hover:bg-[#F7F4EE] hover:border-[#0B1F3A]/30'
                  }`}
                >
                  {/* Step node dot positioned on the vertical rail */}
                  <span
                    aria-hidden="true"
                    className={`absolute left-2.5 top-1/2 -translate-y-1/2 w-5 h-5 rounded-full font-mono text-[10px] font-bold inline-flex items-center justify-center transition-colors ${
                      isRunning
                        ? 'bg-[#D9603B] text-white'
                        : isSelected
                        ? 'bg-[#D9603B] text-white'
                        : 'bg-white text-[#0B1F3A] border-2 border-[#CBD5E1]'
                    }`}
                  >
                    {idx + 1}
                  </span>

                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`font-mono text-[10px] font-semibold uppercase tracking-[0.04em] whitespace-nowrap ${
                        isRunning
                          ? 'text-[#A64120]'
                          : isSelected
                          ? 'text-[#F08A68]'
                          : 'text-[#64748B]'
                      }`}
                    >
                      {stage.stepNumber}
                    </span>

                    <span
                      className={`font-mono text-[10px] font-semibold px-2 py-0.5 rounded-full border whitespace-nowrap shrink-0 ${
                        isSelected && !isRunning
                          ? 'bg-white/15 text-white border-white/20'
                          : kind.pill
                      }`}
                    >
                      {kind.shortLabel}
                    </span>
                  </div>

                  <p className="text-xs sm:text-[13px] font-bold leading-snug mt-1">
                    {stage.title}
                  </p>
                  <p
                    className={`text-[11px] leading-snug mt-0.5 ${
                      isSelected && !isRunning ? 'text-[#CBD5E1]' : 'text-[#475569]'
                    }`}
                  >
                    {stage.subtitle}
                  </p>
                </button>
              </li>
            );
          })}
        </ol>

        {/* Right: Sticky Stage Inspector */}
        {currentSelected && (
          <div
            aria-live="polite"
            className="lg:col-span-7 lg:sticky lg:top-20 rounded-2xl bg-[#F7F4EE] border border-[#E5DFD3] p-5 space-y-4"
          >
            <div className="flex flex-wrap items-start justify-between gap-2 pb-3 border-b border-[#E5DFD3]">
              <div>
                <span className="font-mono text-[10px] font-bold uppercase tracking-[0.08em] text-[#64748B]">
                  Node {selectedIndex + 1} of {stages.length} · {currentSelected.stepNumber}
                </span>
                <h3 className="font-serif text-lg font-bold text-[#0B1F3A] mt-0.5">
                  {currentSelected.title}
                </h3>
              </div>

              <span
                className={`font-mono text-[10px] font-semibold px-2.5 py-1 rounded-full border whitespace-nowrap ${
                  KIND_STYLES[currentSelected.kind].pill
                }`}
              >
                {KIND_STYLES[currentSelected.kind].label}
              </span>
            </div>

            <p className="text-xs sm:text-sm text-[#0B1F3A] leading-relaxed">
              {currentSelected.plainEnglish}
            </p>

            {/* Input -> Output -> Next Step Flow */}
            <div className="space-y-2.5 pt-1">
              <div className="rounded-xl bg-white border border-[#E5DFD3] p-3.5">
                <span className="block font-mono text-[10px] font-bold uppercase tracking-[0.08em] text-[#64748B]">
                  Input (Reads)
                </span>
                <span className="block text-xs font-medium text-[#0B1F3A] mt-1">
                  {currentSelected.reads}
                </span>
              </div>

              <div className="rounded-xl bg-white border border-[#E5DFD3] p-3.5">
                <span className="block font-mono text-[10px] font-bold uppercase tracking-[0.08em] text-[#64748B]">
                  Output (Produces)
                </span>
                <span className="block text-xs font-medium text-[#0B1F3A] mt-1">
                  {currentSelected.writes}
                </span>
              </div>

              <div className="rounded-xl bg-white border border-[#F3C4B5] p-3.5">
                <span className="block font-mono text-[10px] font-bold uppercase tracking-[0.08em] text-[#A64120]">
                  Next step (Hands off to)
                </span>
                <span className="block text-xs font-semibold text-[#A64120] mt-1">
                  {currentSelected.handsOffTo}
                </span>
              </div>
            </div>

            {/* Quick Prev / Next Stepper Controls */}
            <div className="flex items-center justify-between pt-2 border-t border-[#E5DFD3]">
              <button
                type="button"
                disabled={selectedIndex === 0}
                onClick={() => setSelectedId(stages[selectedIndex - 1].id)}
                className="min-h-[36px] px-3 py-1.5 rounded-lg border border-[#E5DFD3] bg-white hover:bg-[#EFEAE0] text-[#0B1F3A] text-xs font-semibold disabled:opacity-40 transition-colors"
              >
                ← Previous node
              </button>
              <button
                type="button"
                disabled={selectedIndex >= stages.length - 1}
                onClick={() => setSelectedId(stages[selectedIndex + 1].id)}
                className="min-h-[36px] px-3 py-1.5 rounded-lg border border-[#E5DFD3] bg-white hover:bg-[#EFEAE0] text-[#0B1F3A] text-xs font-semibold disabled:opacity-40 transition-colors"
              >
                Next node →
              </button>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
