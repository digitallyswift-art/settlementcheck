'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { useAuth } from '@/lib/firebase/auth-context';
import type { ApiErrorState, CockpitMonitorResponseData } from '../types';
import PerformanceTab from './PerformanceTab';

export default function AnalyticsClient() {
  const { getIdToken } = useAuth();
  const [monitorData, setMonitorData] = useState<CockpitMonitorResponseData | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<ApiErrorState | null>(null);
  const [preset, setPreset] = useState('28d');
  const [startDate, setStartDate] = useState<string | undefined>(undefined);
  const [endDate, setEndDate] = useState<string | undefined>(undefined);

  const loadMonitor = useCallback(
    async (p = preset, s = startDate, e = endDate) => {
      setIsLoading(true);
      setError(null);
      try {
        const token = await getIdToken();
        const headers: Record<string, string> = {};
        if (token) headers['Authorization'] = `Bearer ${token}`;

        const params = new URLSearchParams();
        if (p) params.set('preset', p);
        if (s) params.set('startDate', s);
        if (e) params.set('endDate', e);

        const res = await fetch(`/api/cockpit/monitor/?${params.toString()}`, {
          headers,
          cache: 'no-store',
        });
        const data = (await res.json()) as CockpitMonitorResponseData;
        if (!res.ok || !data.success) {
          setError({
            statusCode: res.status || 500,
            message: data.error || 'Failed to load analytics.',
          });
          return;
        }
        setMonitorData(data);
      } catch (err: any) {
        setError({ statusCode: 500, message: err?.message || 'Network error.' });
      } finally {
        setIsLoading(false);
      }
    },
    [endDate, getIdToken, preset, startDate]
  );

  useEffect(() => {
    loadMonitor();
  }, [loadMonitor]);

  return (
    <div className="space-y-6">
      <div>
        <span className="font-mono text-[10px] font-bold uppercase tracking-[0.08em] text-[#D9603B]">
          GA4, GSC &amp; Conversion Funnel
        </span>
        <h1 className="font-serif text-2xl font-bold text-[#0B1F3A]">Site Analytics</h1>
      </div>

      <PerformanceTab
        monitorData={monitorData}
        isLoadingMonitor={isLoading}
        monitorError={error}
        onSelectDateRange={(p, s, e) => {
          setPreset(p);
          setStartDate(s);
          setEndDate(e);
          loadMonitor(p, s, e);
        }}
        onRetryMonitor={() => loadMonitor(preset, startDate, endDate)}
      />
    </div>
  );
}
