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
    pill: 'bg-paper text-ink border-rule',
  },
  llm: {
    label: 'AI Agent',
    pill: 'bg-coral/10 text-coral-ink border-coral/30',
  },
  human: {
    label: 'Human Control',
    pill: 'bg-ink text-white border-ink',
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
    <section className="rounded-2xl bg-card border border-rule p-4 sm:p-5 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2 border-b border-paper-2 pb-3">
        <div>
          <span className="font-mono text-[10px] font-bold uppercase tracking-eyebrow text-coral">
            Interactive Workflow Map · Tap any stage to inspect
          </span>
          <h2 className="font-serif text-lg font-bold text-ink">{heading}</h2>
          <p className="text-xs text-muted mt-0.5">{subheading}</p>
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
                  ? 'bg-coral/10 border-coral ring-2 ring-coral/30 shadow-md'
                  : isSelected
                  ? 'bg-ink text-white border-ink shadow-sm'
                  : 'bg-paper text-ink border-rule hover:border-coral/60'
              }`}
            >
              <div className="space-y-1">
                <div className="flex items-center justify-between gap-1.5">
                  <span
                    className={`font-mono text-[10px] font-bold ${
                      isRunning
                        ? 'text-coral'
                        : isSelected
                        ? 'text-coral-onDark'
                        : 'text-muted'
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
                    isSelected && !isRunning ? 'text-paper-2' : 'text-muted'
                  }`}
                >
                  {stage.subtitle}
                </p>
              </div>

              {stage.badgeText && (
                <span
                  className={`font-mono text-[10px] font-semibold ${
                    isSelected && !isRunning ? 'text-coral-onDark' : 'text-coral'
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
        <div className="rounded-xl bg-paper border border-rule p-4 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-xs font-bold text-ink">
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
          <p className="text-xs text-ink leading-relaxed">{currentSelected.plainEnglish}</p>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-1 text-[11px]">
            <div className="p-2 rounded-lg bg-card border border-rule">
              <span className="block font-mono text-[9px] uppercase text-muted">Reads</span>
              <span className="font-medium text-ink">{currentSelected.reads}</span>
            </div>
            <div className="p-2 rounded-lg bg-card border border-rule">
              <span className="block font-mono text-[9px] uppercase text-muted">Produces</span>
              <span className="font-medium text-ink">{currentSelected.writes}</span>
            </div>
            <div className="p-2 rounded-lg bg-card border border-rule">
              <span className="block font-mono text-[9px] uppercase text-muted">Hands Off To</span>
              <span className="font-medium text-coral">{currentSelected.handsOffTo}</span>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
