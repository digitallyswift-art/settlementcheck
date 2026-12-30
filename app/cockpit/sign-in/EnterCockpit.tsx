'use client';

import { useEffect, useState } from 'react';
import { ENTERED_AT_KEY, useAuth } from '@/lib/firebase/auth-context';

const LOOP_WINDOW_MS = 15_000;

function openCockpit() {
  if (window.location.pathname.startsWith('/cockpit/sign-in')) window.location.replace('/cockpit/');
  else window.location.reload();
}

export default function EnterCockpit() {
  const { getIdToken } = useAuth();
  const [stuck, setStuck] = useState(false);

  useEffect(() => {
    const enter = async () => {
      // Renews the session cookie, which lasts an hour.
      await getIdToken(true);
      const last = Number(sessionStorage.getItem(ENTERED_AT_KEY) || 0);
      if (Date.now() - last < LOOP_WINDOW_MS) {
        setStuck(true);
        return;
      }
      sessionStorage.setItem(ENTERED_AT_KEY, String(Date.now()));
      openCockpit();
    };
    void enter();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (!stuck) return <p className="text-sm text-muted">Opening the cockpit</p>;
  return (
    <div className="rounded-lg border border-rule bg-card p-5 space-y-3">
      <p className="text-sm text-ink">We could not open that page. Please try again.</p>
      <button
        type="button"
        onClick={openCockpit}
        className="min-h-11 px-4 rounded-md bg-ink text-white text-sm font-semibold"
      >
        Try again
      </button>
    </div>
  );
}
