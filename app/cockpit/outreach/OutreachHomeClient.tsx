'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import CockpitKpiStrip from '@/app/cockpit/components/CockpitKpiStrip';
import { CheckCircleIcon, ShieldIcon } from '@/app/cockpit/components/CockpitIcons';

interface ProspectRow {
  id: string;
  firm_name: string;
  sra_number: string;
  stage: string;
  postcode_areas: string[];
  fit_score: number | null;
  contact_email: string | null;
  updated_at: string;
}

const STAGE_LABEL: Record<string, string> = {
  new: 'New prospect',
  researching: 'Checking SRA details',
  ineligible: 'Not eligible',
  drafted: 'Draft ready',
  awaiting_approval: 'Awaiting your approval',
  approved: 'Approved to send',
  sent: 'Email sent',
  replied: 'Replied',
  followed_up: 'Followed up',
  applied: 'Applied to panel',
  closed: 'Closed',
};

export default function OutreachHomeClient() {
  const [rows, setRows] = useState<ProspectRow[]>([]);
  const [sendEnabled, setSendEnabled] = useState<boolean>(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let aborted = false;
    async function load() {
      try {
        const res = await fetch('/api/cockpit/outreach/prospects/');
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = (await res.json()) as {
          prospects: ProspectRow[];
          sendEnabled: string;
        };
        if (!aborted) {
          setRows(data.prospects ?? []);
          setSendEnabled(data.sendEnabled === 'true');
        }
      } catch (err) {
        if (!aborted) setError(err instanceof Error ? err.message : 'Load error');
      } finally {
        if (!aborted) setLoading(false);
      }
    }
    void load();
    return () => {
      aborted = true;
    };
  }, []);

  if (loading) {
    return (
      <div className="space-y-4">
        <div className="h-24 rounded-2xl bg-white border border-[#E5DFD3] animate-pulse" />
        <div className="h-48 rounded-2xl bg-white border border-[#E5DFD3] animate-pulse" />
      </div>
    );
  }
  if (error) {
    return (
      <div className="rounded-xl border border-[#F3C4B5] bg-[#FDF2EE] px-4 py-3 text-xs text-[#A64120]">
        Could not load prospects: {error}
      </div>
    );
  }

  const awaiting = rows.filter((r) => r.stage === 'awaiting_approval').length;
  const approvedOrSent = rows.filter((r) => r.stage === 'approved' || r.stage === 'sent').length;
  const replied = rows.filter((r) => r.stage === 'replied').length;
  const applied = rows.filter((r) => r.stage === 'applied').length;

  return (
    <div className="space-y-6">
      <header className="space-y-1">
        <span className="font-mono text-[10px] font-bold uppercase tracking-[0.1em] text-[#A64120]">
          Outreach · Solicitor Recruitment
        </span>
        <h1 className="font-serif text-2xl sm:text-3xl font-bold tracking-[-0.02em] text-[#0B1F3A]">
          Prospect Firms
        </h1>
        <p className="text-xs sm:text-sm text-[#475569]">
          SRA-regulated UK employment law firms matched to postcode areas where you need panel coverage. Every email waits for your approval before sending.
        </p>
      </header>

      {/* Clear Safe-Mode vs Live Sending Banner */}
      <div
        className={`rounded-2xl border px-4 py-3.5 flex items-start gap-3 text-xs ${
          sendEnabled
            ? 'bg-white border-[#0B1F3A]/20 text-[#0B1F3A]'
            : 'bg-[#FDF2EE] border-[#F3C4B5] text-[#0B1F3A]'
        }`}
      >
        {sendEnabled ? (
          <CheckCircleIcon className="w-4 h-4 text-[#0B1F3A] shrink-0 mt-0.5" />
        ) : (
          <ShieldIcon className="w-4 h-4 text-[#A64120] shrink-0 mt-0.5" />
        )}
        <div>
          <strong className="block font-semibold">
            {sendEnabled
              ? 'Live sending is active'
              : 'Safe Mode is active (drafts only)'}
          </strong>
          <p className="text-[#475569] mt-0.5">
            {sendEnabled
              ? 'Approved prospect emails will be sent automatically after you sign them off.'
              : 'No outreach emails will leave the system while Safe Mode is on. You can review and approve drafts safely.'}
          </p>
        </div>
      </div>

      <CockpitKpiStrip
        ariaLabel="Outreach summary"
        items={[
          {
            label: 'Awaiting approval',
            value: awaiting,
            hint: awaiting === 0 ? 'Nothing waiting' : 'Ready for your sign-off',
            accent: awaiting > 0,
          },
          {
            label: 'Approved / Sent',
            value: approvedOrSent,
            hint: 'Queued or delivered invitations',
          },
          {
            label: 'Replied',
            value: replied,
            hint: 'Firms in conversation',
          },
          {
            label: 'Applied to panel',
            value: applied,
            hint: 'Submitted /for-solicitors/ form',
            href: '/cockpit/crm/',
          },
        ]}
      />

      <section className="rounded-2xl border border-[#E5DFD3] bg-white overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-[#F7F4EE] border-b border-[#E5DFD3] font-mono text-[10px] uppercase text-[#64748B]">
              <tr>
                <th className="px-4 py-3 text-left">Firm</th>
                <th className="px-4 py-3 text-left">Stage</th>
                <th className="px-4 py-3 text-left">Postcodes</th>
                <th className="px-4 py-3 text-right">Fit score</th>
                <th className="px-4 py-3 text-left">Updated</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EFEAE0]">
              {rows.map((r) => (
                <tr key={r.id} className="hover:bg-[#F7F4EE]/50 transition-colors">
                  <td className="px-4 py-3">
                    <Link
                      href={`/cockpit/outreach/prospects/${r.id}/`}
                      className="font-semibold text-[#0B1F3A] hover:text-[#A64120] underline"
                    >
                      {r.firm_name}
                    </Link>
                    <div className="font-mono text-[10px] text-[#64748B] mt-0.5">
                      SRA {r.sra_number}
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={`inline-block text-[10px] font-semibold px-2.5 py-0.5 rounded-full border ${
                        r.stage === 'awaiting_approval'
                          ? 'bg-[#FDF2EE] text-[#A64120] border-[#F3C4B5]'
                          : 'bg-[#F7F4EE] text-[#0B1F3A] border-[#E5DFD3]'
                      }`}
                    >
                      {STAGE_LABEL[r.stage] ?? r.stage}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-[#475569]">
                    {(r.postcode_areas ?? []).join(', ') || '–'}
                  </td>
                  <td className="px-4 py-3 text-right font-mono tabular-nums font-semibold text-[#0B1F3A]">
                    {r.fit_score ?? '–'}
                  </td>
                  <td className="px-4 py-3 text-[#64748B]">
                    {new Date(r.updated_at).toLocaleDateString('en-GB', {
                      day: '2-digit',
                      month: 'short',
                    })}
                  </td>
                </tr>
              ))}
              {rows.length === 0 && (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-[#64748B]">
                    No prospect firms yet. Prospects appear automatically when unmatched employee enquiries highlight an uncovered postcode area.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
