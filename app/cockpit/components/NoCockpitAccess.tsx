'use client';

import { useState } from 'react';
import { useAuth } from '@/lib/firebase/auth-context';

/** Signed in, but the server did not grant a cockpit role. Says why and what to do next. */
export default function NoCockpitAccess({ reason }: { reason: 'denied' | 'error' }) {
  const { user, signOut, sendVerificationEmail } = useAuth();
  const [note, setNote] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const needsVerifying = reason === 'denied' && user?.emailVerified === false;

  const sendLink = async () => {
    setSending(true);
    const res = await sendVerificationEmail();
    setNote(res.success ? 'Sent. Open the link in that email, then sign in again.' : res.error || null);
    setSending(false);
  };

  const heading =
    reason === 'error'
      ? 'We could not check your access'
      : needsVerifying
        ? 'Confirm your email address'
        : 'This account does not have access';
  const message =
    reason === 'error'
      ? 'Something went wrong on our side. Please try again in a moment.'
      : needsVerifying
        ? 'We need to know this email address is yours before we can open the cockpit.'
        : 'Ask the owner to invite this email address, or sign in with the one they invited.';

  return (
    <div className="min-h-screen bg-paper flex items-center justify-center p-4 font-sans">
      <section className="max-w-md w-full bg-card rounded-lg border border-rule p-6 sm:p-8 space-y-4">
        <h1 className="font-serif text-2xl font-bold text-ink">{heading}</h1>
        {user?.email && (
          <p className="text-sm text-muted">
            Signed in as <strong className="text-ink">{user.email}</strong>.
          </p>
        )}
        <p className="text-sm text-muted">{message}</p>
        {note && (
          <p role="status" className="text-sm text-ink">
            {note}
          </p>
        )}
        <div className="flex flex-wrap gap-3">
          {needsVerifying && (
            <button
              type="button"
              onClick={sendLink}
              disabled={sending}
              className="min-h-11 px-4 rounded-md bg-ink text-white text-sm font-semibold disabled:opacity-50"
            >
              {sending ? 'Sending' : 'Send me a confirmation email'}
            </button>
          )}
          {reason === 'error' && (
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="min-h-11 px-4 rounded-md bg-ink text-white text-sm font-semibold"
            >
              Try again
            </button>
          )}
          <button
            type="button"
            onClick={signOut}
            className="min-h-11 px-4 rounded-md border border-rule-strong text-ink text-sm font-semibold"
          >
            Use a different account
          </button>
        </div>
      </section>
    </div>
  );
}
