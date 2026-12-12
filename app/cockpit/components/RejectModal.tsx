'use client';

import React, { useState } from 'react';
import { XIcon } from './CockpitIcons';

interface RejectModalProps {
  pkg: any;
  onClose: () => void;
  onConfirmReject: (
    packageId: string,
    reason: string,
    promotePolicyRule?: {
      scopeType: 'ROUTE';
      scopeValue: string;
      ruleTitle: string;
      constraintDescription: string;
      lockTitleOverwrite: boolean;
    }
  ) => Promise<void>;
}

export default function RejectModal({ pkg, onClose, onConfirmReject }: RejectModalProps) {
  const [selectedTag, setSelectedTag] = useState('Tone / Brand mismatch');
  const [customNote, setCustomNote] = useState('');
  const [promotePolicy, setPromotePolicy] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const tags = [
    'Tone / Brand mismatch',
    'Prefer statutory redundancy focus over tax',
    'Search query intent mismatch',
    'Duplicate / Page already settled',
    'Protect existing live title',
    'Other reason',
  ];

  const routePath =
    (pkg?.targetCanonicalUrl || '/').replace('https://settlementcheck.co.uk', '') || '/';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    const fullReason = customNote.trim() ? `${selectedTag}: ${customNote.trim()}` : selectedTag;
    const rule = promotePolicy
      ? {
          scopeType: 'ROUTE' as const,
          scopeValue: routePath,
          ruleTitle: `Admin rejection rule: ${selectedTag}`,
          constraintDescription: `${fullReason} (query: "${pkg.query}")`,
          lockTitleOverwrite: selectedTag === 'Protect existing live title',
        }
      : undefined;
    await onConfirmReject(pkg.id, fullReason, rule);
    setIsSubmitting(false);
  };

  return (
    <div className="fixed inset-0 z-50 bg-[#0B1F3A]/60 backdrop-blur-sm flex items-center justify-center p-3 sm:p-6 overflow-y-auto font-sans">
      <div className="bg-white rounded-2xl max-w-lg w-full border border-[#E5DFD3] shadow-2xl overflow-hidden my-8">
        <div className="p-5 border-b border-[#E5DFD3] bg-[#0B1F3A] text-white flex items-center justify-between">
          <div>
            <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-[#F08A68] block">
              Human-in-the-Loop Rejection
            </span>
            <h2 className="text-lg font-serif font-bold text-white">
              Reject &amp; Log Guardrail Feedback
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition-colors"
          >
            <XIcon className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 sm:p-6 space-y-4 text-[#0B1F3A]">
          <div className="space-y-1">
            <span className="text-xs font-semibold text-[#64748B] block">Target Query &amp; Route</span>
            <p className="text-sm font-bold font-serif">&ldquo;{pkg.query}&rdquo;</p>
            <span className="font-mono text-xs text-[#D9603B] block">{routePath}</span>
          </div>

          <div className="space-y-2">
            <label className="text-xs font-semibold text-[#0B1F3A] block">
              Reason for Rejection
            </label>
            <div className="flex flex-wrap gap-1.5">
              {tags.map(tag => (
                <button
                  type="button"
                  key={tag}
                  onClick={() => setSelectedTag(tag)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-all border ${
                    selectedTag === tag
                      ? 'bg-[#0B1F3A] text-white border-[#0B1F3A]'
                      : 'bg-[#F7F4EE] text-[#1E293B] border-[#E5DFD3] hover:bg-[#EFEAE0]'
                  }`}
                >
                  {tag}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-[#0B1F3A] block">
              Additional Feedback for Autonomous Agents (Optional)
            </label>
            <textarea
              rows={2}
              value={customNote}
              onChange={e => setCustomNote(e.target.value)}
              placeholder="Example: Keep title focused on redundancy payout instead of legal fees"
              className="w-full px-3 py-2 rounded-lg border border-[#E5DFD3] text-xs text-[#0B1F3A] focus:outline-none focus:ring-2 focus:ring-[#D9603B]"
            />
          </div>

          <label className="flex items-start gap-2.5 p-3 rounded-lg bg-[#F7F4EE] border border-[#E5DFD3] text-xs text-[#1E293B]">
            <input
              type="checkbox"
              checked={promotePolicy}
              onChange={e => setPromotePolicy(e.target.checked)}
              className="mt-0.5 rounded border-[#E5DFD3]"
            />
            <span>
              <strong className="block text-[#0B1F3A]">Promote as Route Guardrail Policy Rule</strong>
              <span className="text-[#475569]">
                Prevents LangGraph agents from proposing the same pattern on {routePath} in future runs.
              </span>
            </span>
          </label>

          <div className="flex items-center justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              className="px-4 py-2 rounded-lg border border-[#E5DFD3] bg-white hover:bg-[#F7F4EE] text-xs font-semibold text-[#0B1F3A]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="px-5 py-2 rounded-lg bg-[#A8341F] hover:bg-[#8E2B19] text-white text-xs font-semibold disabled:opacity-50"
            >
              {isSubmitting ? 'Rejecting' : 'Confirm Rejection'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
