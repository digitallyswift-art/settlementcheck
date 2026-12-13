'use client';

import React from 'react';
import { AuthProvider } from '@/lib/firebase/auth-context';
import CockpitAuthGate from './CockpitAuthGate';
import CockpitShell from './CockpitShell';

export default function CockpitClientLayout({ children }: { children: React.ReactNode }) {
  return (
    <AuthProvider>
      <CockpitAuthGate>
        <CockpitShell>{children}</CockpitShell>
      </CockpitAuthGate>
    </AuthProvider>
  );
}
