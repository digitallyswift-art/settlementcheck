import { Metadata } from 'next';
import { cookies } from 'next/headers';
import { INTRODUCTIONS_OPEN } from '@/lib/introductions';
import PortalClient, { PortalInitialSession } from './PortalClient';
import {
  PORTAL_ACCESS_COOKIE,
  resolvePortalFirmByToken,
} from '@/lib/security/portal-auth';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Partner Solicitor Portal | SettlementCheck',
  description: 'SRA solicitor partner portal for settlement agreement instructions, pre-flight case dossiers, and statutory reference.',
  robots: {
    index: false,
    follow: false,
  },
};

async function resolveServerPortalSession(isDemoRequested: boolean): Promise<PortalInitialSession> {
  if (isDemoRequested) {
    return { authenticated: true, isDemo: true };
  }

  try {
    const cookieStore = cookies();
    const token =
      cookieStore.get(PORTAL_ACCESS_COOKIE)?.value?.trim() ||
      cookieStore.get('supabase-auth-token')?.value?.trim() ||
      '';

    if (!token) {
      return { authenticated: false, isDemo: false };
    }

    const firm = await resolvePortalFirmByToken(token);
    if (!firm) {
      return { authenticated: false, isDemo: false };
    }

    return {
      authenticated: true,
      isDemo: false,
      firmId: firm.firmId,
      firmName: firm.firmName,
      sraNumber: firm.sraNumber,
      email: firm.email,
      officePostcode: firm.officePostcode,
      coverageRadiusMiles: firm.coverageRadiusMiles,
      exclusiveOutwardCodes: firm.exclusiveOutwardCodes,
      territoryLabel: firm.territoryLabel,
    };
  } catch {
    return { authenticated: false, isDemo: false };
  }
}

export default async function PortalPage({
  searchParams,
}: {
  searchParams?: { demo?: string };
}) {
  const isDemoRequested = INTRODUCTIONS_OPEN && searchParams?.demo === 'true';
  const initialSession = await resolveServerPortalSession(isDemoRequested);
  return <PortalClient initialSession={initialSession} />;
}
