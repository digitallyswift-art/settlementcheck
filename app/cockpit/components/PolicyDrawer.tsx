'use client';

import React, { useState } from 'react';
import type { SeoGuardrailPolicyRule } from '@/lib/agentic-engine/types';
import { ShieldIcon, XIcon } from './CockpitIcons';

interface PolicyDrawerProps {
  isOpen: boolean;
  policies: SeoGuardrailPolicyRule[];
  onClose: () => void;
  onPromotePolicy: (rule: {
    scopeType: 'GLOBAL' | 'ROUTE' | 'INTENT';
    scopeValue: string;
    ruleTitle: string;
    constraintDescription: string;
    lockTitleOverwrite: boolean;
  }) => Promise<boolean>;
}

export default function PolicyDrawer({
  isOpen,
  policies,
  onClose,
  onPromotePolicy,
}: PolicyDrawerProps) {
  const [scopeType, setScopeType] = useState<'GLOBAL' | 'ROUTE' | 'INTENT'>('ROUTE');
  const [scopeValue, setScopeValue] = useState('/calculator/');
  const [ruleTitle, setRuleTitle] = useState('');
  const [constraintDescription, setConstraintDescription] = useState('');
  const [lockTitleOverwrite, setLockTitleOverwrite] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ruleTitle.trim() || !constraintDescription.trim()) return;
    setIsSaving(true);
    const ok = await onPromotePolicy({
      scopeType,
      scopeValue: scopeValue.trim() || '*',
      ruleTitle: ruleTitle.trim(),
      constraintDescription: constraintDescription.trim(),
      lockTitleOverwrite,
    });
    setIsSaving(false);
    if (ok) {
      setRuleTitle('');
      setConstraintDescription('');
      setLockTitleOverwrite(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-[#0B1F3A]/60 backdrop-blur-xs flex justify-end">
      <div className="w-full max-w-lg bg-[#F7F4EE] h-full border-l border-[#E5DFD3] shadow-2xl flex flex-col">
        {/* Header */}
        <div className="p-5 bg-[#0B1F3A] text-white flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <ShieldIcon className="w-5 h-5 text-[#F08A68]" />
            <div>
              <span className="font-mono text-[10px] uppercase tracking-[0.08em] text-[#F08A68] block">
                Deterministic Safety Gate
              </span>
              <h2 className="font-serif text-lg font-bold text-white">
                Guardrail Policy Registry ({policies.length})
              </h2>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close policies drawer"
            className="w-9 h-9 rounded-lg bg-white/10 hover:bg-white/20 text-white flex items-center justify-center"
          >
            <XIcon className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {/* Add New Policy Rule */}
          <form onSubmit={handleSubmit} className="bg-white rounded-xl border border-[#E5DFD3] p-4 space-y-3">
            <h3 className="font-serif text-sm font-bold text-[#0B1F3A]">
              Add Guardrail Policy Rule
            </h3>
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[11px] font-semibold text-[#475569] mb-1">
                  Scope Type
                </label>
                <select
                  value={scopeType}
                  onChange={e => setScopeType(e.target.value as 'GLOBAL' | 'ROUTE' | 'INTENT')}
                  className="w-full min-h-[38px] px-2.5 py-1.5 rounded-lg border border-[#E5DFD3] text-xs text-[#0B1F3A] bg-white"
                >
                  <option value="ROUTE">ROUTE</option>
                  <option value="GLOBAL">GLOBAL</option>
                  <option value="INTENT">INTENT</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-[#475569] mb-1">
                  Scope Value
                </label>
                <input
                  type="text"
                  value={scopeValue}
                  onChange={e => setScopeValue(e.target.value)}
                  placeholder="/calculator/ or *"
                  className="w-full min-h-[38px] px-2.5 py-1.5 rounded-lg border border-[#E5DFD3] text-xs font-mono text-[#0B1F3A]"
                />
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-[#475569] mb-1">
                Rule Title
              </label>
              <input
                type="text"
                required
                value={ruleTitle}
                onChange={e => setRuleTitle(e.target.value)}
                placeholder="Preserve statutory calculator anchor"
                className="w-full min-h-[38px] px-2.5 py-1.5 rounded-lg border border-[#E5DFD3] text-xs text-[#0B1F3A]"
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-[#475569] mb-1">
                Constraint Description
              </label>
              <textarea
                rows={2}
                required
                value={constraintDescription}
                onChange={e => setConstraintDescription(e.target.value)}
                placeholder="Describe what LangGraph agents must preserve or avoid"
                className="w-full px-2.5 py-1.5 rounded-lg border border-[#E5DFD3] text-xs text-[#0B1F3A]"
              />
            </div>

            <label className="flex items-center gap-2 text-xs text-[#1E293B]">
              <input
                type="checkbox"
                checked={lockTitleOverwrite}
                onChange={e => setLockTitleOverwrite(e.target.checked)}
                className="rounded border-[#E5DFD3]"
              />
              <span>Lock title overwrite on matching route</span>
            </label>

            <button
              type="submit"
              disabled={isSaving}
              className="w-full min-h-[40px] px-4 py-2 rounded-lg bg-[#D9603B] hover:bg-[#C24D29] text-white text-xs font-semibold transition-colors disabled:opacity-50"
            >
              {isSaving ? 'Saving Rule' : 'Promote Policy Rule'}
            </button>
          </form>

          {/* Existing Rules */}
          <div className="space-y-3">
            {policies.map(rule => (
              <div
                key={rule.id}
                className="bg-white rounded-xl border border-[#E5DFD3] p-4 space-y-2"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-mono text-[10px] font-bold uppercase px-2 py-0.5 rounded bg-[#F7F4EE] border border-[#E5DFD3] text-[#0B1F3A]">
                    {rule.scopeType}: {rule.scopeValue}
                  </span>
                  <span className="font-mono text-[10px] text-[#64748B]">
                    {rule.source.replace(/_/g, ' ')}
                  </span>
                </div>
                <h4 className="text-sm font-semibold text-[#0B1F3A]">{rule.ruleTitle}</h4>
                <p className="text-xs text-[#475569] leading-relaxed">
                  {rule.constraintDescription}
                </p>
                {rule.lockTitleOverwrite && (
                  <span className="inline-block font-mono text-[10px] font-semibold px-2 py-0.5 rounded bg-[#FDF2EE] border border-[#F3C4B5] text-[#D9603B]">
                    Title Overwrite Locked
                  </span>
                )}
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
