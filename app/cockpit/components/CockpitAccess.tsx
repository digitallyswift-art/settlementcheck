'use client';

import { createContext, useContext } from 'react';
import type { CockpitRole } from '@/lib/security/cockpit-access';

const CockpitAccessContext = createContext<CockpitRole>('viewer');

export const CockpitAccessProvider = CockpitAccessContext.Provider;

/** The signed-in person's role, for hiding what they cannot use. The server enforces it. */
export const useCockpitRole = () => useContext(CockpitAccessContext);
