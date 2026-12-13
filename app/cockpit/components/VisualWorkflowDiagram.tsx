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

const KIND_STYLES: Record<VisualWorkflowStage['kind'], { label: string; pill: string }> = {
  code: {
    label: 'Pure Code · 0 Tokens',
    pill: 'bg-[#F7F4EE] text-[#0B1F3A] border-[#E5DFD3]',
  },
  llm: {
    label: 'AI Agent',
    pill: 'bg-[#FDF2EE] text-[#D9603B] border-[#F3C4B5]',
  },
  human: {
    label: 'Human Control',
    pill: 'bg-[#0B1F3A] text-white border-[#0B1F3A]',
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

  return (
    <section className="rounded-2xl bg-white border border-[#E5DFD3] p-4 sm:p-5 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2 border-b border-[#EFEAE0] pb-3">
        <div>
          <span className="font-mono text-[10px] font-bold uppercase tracking-[0.08em] text-[#D9603B]">
            Interactive Workflow Map · Tap any stage to inspect
          </span>
          <h2 className="font-serif text-lg font-bold text-[#0B1F3A]">{heading}</h2>
          <p className="text-xs text-[#475569] mt-0.5">{subheading}</p>
        </div>
      </div>

      {/* Responsive Flow Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-5 gap-2.5">
        {stages.map((stage, idx) => {
          const isRunning = activeStageId === stage.id;
          const isSelected = currentSelected?.id === stage.id;
          const kind = KIND_STYLES[stage.kind];

          return (
            <button
              key={stage.id}
              type="button"
              onClick={() => setSelectedId(stage.id)}
              className={`relative text-left p-3.5 rounded-xl border transition-all flex flex-col justify-between gap-2.5 min-h-[112px] ${
                isRunning
                  ? 'bg-[#FDF2EE] border-[#D9603B] ring-2 ring-[#D9603B]/30 shadow-md'
                  : isSelected
                  ? 'bg-[#0B1F3A] text-white border-[#0B1F3A] shadow-sm'
                  : 'bg-[#F7F4EE] text-[#0B1F3A] border-[#E5DFD3] hover:border-[#D9603B]/60'
              }`}
            >
              <div className="space-y-1">
                <div className="flex items-center justify-between gap-1.5">
                  <span
                    className={`font-mono text-[10px] font-bold ${
                      isRunning
                        ? 'text-[#D9603B]'
                        : isSelected
                        ? 'text-[#F08A68]'
                        : 'text-[#64748B]'
                    }`}
                  >
                    {stage.stepNumber}
                    {idx < stages.length - 1 ? ' →' : ''}
                  </span>
                  <span
                    className={`font-mono text-[9px] font-semibold px-1.5 py-0.5 rounded border ${
                      isSelected && !isRunning
                        ? 'bg-white/10 text-white border-white/20'
                        : kind.pill
                    }`}
                  >
                    {kind.label}
                  </span>
                </div>
                <h3 className="text-xs font-bold leading-snug">{stage.title}</h3>
                <p
                  className={`text-[11px] leading-snug ${
                    isSelected && !isRunning ? 'text-[#CBD5E1]' : 'text-[#475569]'
                  }`}
                >
                  {stage.subtitle}
                </p>
              </div>

              {stage.badgeText && (
                <span
                  className={`font-mono text-[10px] font-semibold ${
                    isSelected && !isRunning ? 'text-[#FFE8DF]' : 'text-[#D9603B]'
                  }`}
                >
                  {stage.badgeText}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Plain-English Stage Explainer */}
      {currentSelected && (
        <div className="rounded-xl bg-[#F7F4EE] border border-[#E5DFD3] p-4 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-xs font-bold text-[#0B1F3A]">
              Stage {currentSelected.stepNumber}: {currentSelected.title}
            </h3>
            <span
              className={`font-mono text-[10px] font-semibold px-2 py-0.5 rounded border ${
                KIND_STYLES[currentSelected.kind].pill
              }`}
            >
              {KIND_STYLES[currentSelected.kind].label}
            </span>
          </div>
          <p className="text-xs text-[#1E293B] leading-relaxed">{currentSelected.plainEnglish}</p>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-1 text-[11px]">
            <div className="p-2 rounded-lg bg-white border border-[#E5DFD3]">
              <span className="block font-mono text-[9px] uppercase text-[#64748B]">Reads</span>
              <span className="font-medium text-[#0B1F3A]">{currentSelected.reads}</span>
            </div>
            <div className="p-2 rounded-lg bg-white border border-[#E5DFD3]">
              <span className="block font-mono text-[9px] uppercase text-[#64748B]">Produces</span>
              <span className="font-medium text-[#0B1F3A]">{currentSelected.writes}</span>
            </div>
            <div className="p-2 rounded-lg bg-white border border-[#E5DFD3]">
              <span className="block font-mono text-[9px] uppercase text-[#64748B]">Hands Off To</span>
              <span className="font-medium text-[#D9603B]">{currentSelected.handsOffTo}</span>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
