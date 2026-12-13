'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { useAuth } from '@/lib/firebase/auth-context';
import type { Graph2MemoryFileDetail } from '@/lib/agentic-engine/services/graph2-memory-service';
import type { MemoryDigestPr } from '@/lib/agentic-engine/services/github-editorial-service';
import { ExternalLinkIcon, RefreshIcon } from './CockpitIcons';

export default function MemoryVaultClient() {
  const { getIdToken } = useAuth();
  const [files, setFiles] = useState<Graph2MemoryFileDetail[]>([]);
  const [digestPrs, setDigestPrs] = useState<MemoryDigestPr[]>([]);
  const [totalTokens, setTotalTokens] = useState(0);
  const [activePromptMaxTokens, setActivePromptMaxTokens] = useState(400);
  const [selectedKey, setSelectedKey] = useState<string>('program');
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyPr, setBusyPr] = useState<number | null>(null);
  const [banner, setBanner] = useState<string | null>(null);

  const loadMemory = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const token = await getIdToken();
      const headers: Record<string, string> = {};
      if (token) headers['Authorization'] = `Bearer ${token}`;
      const res = await fetch(`/api/cockpit/memory/?_t=${Date.now()}`, {
        headers,
        cache: 'no-store',
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setFiles(data.files || []);
        setDigestPrs(data.digestPrs || []);
        setTotalTokens(data.totalTokens || 0);
        setActivePromptMaxTokens(data.activePromptMaxTokens || 400);
      } else {
        setError(data.error || `Failed to load memory vault (HTTP ${res.status}).`);
      }
    } catch (err: any) {
      setError(err?.message || 'Network error loading memory vault.');
    } finally {
      setIsLoading(false);
    }
  }, [getIdToken]);

  useEffect(() => {
    loadMemory();
  }, [loadMemory]);

  const handleDigestAction = async (prNumber: number, action: 'merge_digest' | 'reject_digest') => {
    setBusyPr(prNumber);
    setBanner(null);
    try {
      const token = await getIdToken();
      const res = await fetch('/api/cockpit/memory/', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ prNumber, action }),
      });
      const data = await res.json();
      setBanner(data.message || data.error || 'Action completed.');
      await loadMemory();
    } finally {
      setBusyPr(null);
    }
  };

  const selectedFile = files.find((f) => f.key === selectedKey) || files[0] || null;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <span className="font-mono text-[10px] font-bold uppercase tracking-[0.08em] text-[#D9603B]">
            Karpathy Living Markdown Memory · On-Demand Filtered Mode
          </span>
          <h1 className="font-serif text-2xl font-bold text-[#0B1F3A]">Memory Vault</h1>
          <p className="text-xs sm:text-sm text-[#475569] mt-0.5">
            Stored on disk as {totalTokens.toLocaleString()} tokens, but prompts only inject ≤{' '}
            {activePromptMaxTokens} tag-matched tokens on demand.
          </p>
        </div>

        <button
          type="button"
          onClick={loadMemory}
          disabled={isLoading}
          className="min-h-[40px] px-3.5 py-2 rounded-xl bg-white border border-[#E5DFD3] text-xs font-semibold text-[#0B1F3A] inline-flex items-center gap-1.5 self-start"
        >
          <RefreshIcon className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
          <span>Refresh</span>
        </button>
      </div>

      {error && (
        <div className="p-4 rounded-xl bg-[#F4E1DC] border border-[#A8341F]/30 text-xs text-[#A8341F] font-semibold flex items-center justify-between gap-2">
          <span>{error}</span>
          <button
            type="button"
            onClick={loadMemory}
            className="px-3 py-1 rounded-lg bg-white border border-[#A8341F]/30 text-[#A8341F] text-xs font-semibold shrink-0"
          >
            Retry
          </button>
        </div>
      )}

      {banner && (
        <div className="p-3.5 rounded-xl bg-[#FDF2EE] border border-[#F3C4B5] text-xs font-semibold text-[#0B1F3A]">
          {banner}
        </div>
      )}

      {/* Pending Auto-Digest PRs */}
      {digestPrs.length > 0 && (
        <section className="rounded-2xl bg-white border-2 border-[#D9603B]/30 p-4 sm:p-5 space-y-3">
          <h2 className="font-serif text-lg font-bold text-[#0B1F3A]">
            Proposed Memory Updates ({digestPrs.length})
          </h2>
          <div className="space-y-3">
            {digestPrs.map((pr) => (
              <div
                key={pr.prNumber}
                className="p-4 rounded-xl bg-[#F7F4EE] border border-[#E5DFD3] space-y-2.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-bold text-[#0B1F3A]">
                    PR #{pr.prNumber}: {pr.title}
                  </span>
                  <a
                    href={pr.prUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-xs font-semibold text-[#D9603B] hover:underline inline-flex items-center gap-1"
                  >
                    <span>View Diff</span>
                    <ExternalLinkIcon className="w-3 h-3" />
                  </a>
                </div>
                <pre className="text-[11px] text-[#475569] whitespace-pre-wrap bg-white p-3 rounded-lg border border-[#E5DFD3] max-h-40 overflow-y-auto">
                  {pr.body}
                </pre>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={busyPr === pr.prNumber}
                    onClick={() => handleDigestAction(pr.prNumber, 'merge_digest')}
                    className="min-h-[38px] px-3.5 py-1.5 rounded-lg bg-[#0B1F3A] text-white text-xs font-semibold disabled:opacity-40"
                  >
                    Approve &amp; Merge Lesson
                  </button>
                  <button
                    type="button"
                    disabled={busyPr === pr.prNumber}
                    onClick={() => handleDigestAction(pr.prNumber, 'reject_digest')}
                    className="min-h-[38px] px-3 py-1.5 rounded-lg bg-white border border-[#E5DFD3] text-[#64748B] text-xs font-semibold disabled:opacity-40"
                  >
                    Discard
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* 6 Memory Files + Reader */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div className="space-y-2.5">
          {files.map((file) => {
            const isSelected = selectedFile?.key === file.key;
            return (
              <button
                key={file.key}
                type="button"
                onClick={() => setSelectedKey(file.key)}
                className={`w-full text-left p-3.5 rounded-xl border transition-colors space-y-1.5 ${
                  isSelected
                    ? 'bg-[#0B1F3A] text-white border-[#0B1F3A]'
                    : 'bg-white text-[#0B1F3A] border-[#E5DFD3] hover:border-[#D9603B]'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-xs font-bold truncate">{file.filename}</span>
                  <span
                    className={`font-mono text-[9px] font-bold px-1.5 py-0.5 rounded uppercase shrink-0 ${
                      file.injectionPolicy === 'ARCHIVE_ONLY'
                        ? 'bg-[#EFEAE0] text-[#475569]'
                        : isSelected
                        ? 'bg-[#D9603B] text-white'
                        : 'bg-[#FDF2EE] text-[#D9603B]'
                    }`}
                  >
                    {file.injectionPolicy === 'ARCHIVE_ONLY' ? 'Archive · 0 tok' : 'Filtered'}
                  </span>
                </div>
                <p className={`text-[11px] ${isSelected ? 'text-[#CBD5E1]' : 'text-[#475569]'}`}>
                  {file.title} · {file.tokens}/{file.maxTokens} tok
                </p>
              </button>
            );
          })}
        </div>

        <div className="lg:col-span-2 rounded-2xl bg-white border border-[#E5DFD3] p-4 sm:p-5 space-y-3">
          {selectedFile ? (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#EFEAE0] pb-3">
                <div>
                  <h2 className="font-serif text-lg font-bold text-[#0B1F3A]">
                    {selectedFile.title}
                  </h2>
                  <p className="font-mono text-[11px] text-[#64748B]">
                    data/agent-memory/graph2/{selectedFile.filename} ·{' '}
                    {selectedFile.governance === 'HUMAN_ONLY' ? 'Human Lock' : 'Auto-Digest PR'}
                  </p>
                </div>
                <span className="font-mono text-xs px-2.5 py-1 rounded bg-[#F7F4EE] border border-[#E5DFD3] text-[#0B1F3A]">
                  {selectedFile.tokens} tokens on disk
                </span>
              </div>
              <pre className="text-xs text-[#1E293B] whitespace-pre-wrap font-sans leading-relaxed bg-[#F7F4EE] p-4 rounded-xl border border-[#E5DFD3] max-h-[540px] overflow-y-auto">
                {selectedFile.content || 'File is currently empty.'}
              </pre>
            </>
          ) : (
            <p className="text-xs text-[#64748B]">Select a memory file to inspect its contents.</p>
          )}
        </div>
      </div>
    </div>
  );
}
