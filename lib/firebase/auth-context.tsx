'use client';

import React, { createContext, useContext, useEffect, useRef, useState } from 'react';
import {
  signInWithEmailAndPassword,
  signOut as firebaseSignOut,
  onAuthStateChanged,
  GoogleAuthProvider,
  sendEmailVerification,
  signInWithPopup,
  User,
} from 'firebase/auth';
import { auth, isFirebaseConfigured } from './config';

interface AuthUser {
  uid: string;
  email: string | null;
  displayName: string | null;
  emailVerified: boolean;
  isDevAuth?: boolean;
}

interface AuthContextType {
  user: AuthUser | null;
  loading: boolean;
  isConfigured: boolean;
  signInWithEmail: (email: string, pass: string) => Promise<{ success: boolean; error?: string }>;
  signInWithGoogle: () => Promise<{ success: boolean; error?: string }>;
  sendVerificationEmail: () => Promise<{ success: boolean; error?: string }>;
  signInWithDevPasskey: (passkey: string) => Promise<{ success: boolean; error?: string }>;
  getIdToken: (forceRefresh?: boolean) => Promise<string | null>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType>({
  user: null,
  loading: true,
  isConfigured: false,
  signInWithEmail: async () => ({ success: false }),
  signInWithGoogle: async () => ({ success: false }),
  sendVerificationEmail: async () => ({ success: false }),
  signInWithDevPasskey: async () => ({ success: false }),
  getIdToken: async () => null,
  signOut: async () => {},
});

const DEV_AUTH_STORAGE_KEY = 'sc_cockpit_dev_passkey';
const IS_DEV = process.env.NODE_ENV === 'development';

const SIGN_IN_ERRORS: Record<string, string> = {
  'auth/invalid-credential': 'That email address and password do not match. Please check them and try again.',
  'auth/wrong-password': 'That email address and password do not match. Please check them and try again.',
  'auth/user-not-found': 'That email address and password do not match. Please check them and try again.',
  'auth/too-many-requests': 'Too many attempts. Please wait a few minutes and try again.',
  'auth/network-request-failed': 'We could not reach the sign-in service. Please check your connection and try again.',
  'auth/popup-closed-by-user': 'The Google window closed before you finished. Please try again.',
  'auth/cancelled-popup-request': 'The Google window closed before you finished. Please try again.',
  'auth/popup-blocked': 'Your browser blocked the Google window. Allow pop-ups for this site and try again.',
  'auth/unauthorized-domain':
    'Google sign-in is not switched on for this web address yet. The owner needs to add it to the authorised domains in Firebase.',
};

/** Plain wording for the person signing in. The code goes to the console for whoever is debugging. */
function signInError(err: any): string {
  console.error('[cockpit sign-in]', err?.code || err);
  return SIGN_IN_ERRORS[err?.code] || 'We could not sign you in. Please try again.';
}

function toAuthUser(fbUser: User): AuthUser {
  return {
    uid: fbUser.uid,
    email: fbUser.email,
    displayName: fbUser.displayName,
    emailVerified: fbUser.emailVerified,
  };
}

function writeSessionCookie(token: string, maxAge = 3600) {
  const secureFlag = window.location.protocol === 'https:' ? '; Secure' : '';
  document.cookie = `sc_cockpit_auth=${token}; path=/; max-age=${maxAge}; SameSite=Lax${secureFlag}`;
}

/** Set while EnterCockpit reloads, to stop a loop. */
export const ENTERED_AT_KEY = 'sc_cockpit_entered_at';

function endSession() {
  sessionStorage.removeItem(DEV_AUTH_STORAGE_KEY);
  sessionStorage.removeItem(ENTERED_AT_KEY);
  writeSessionCookie('', 0);
}

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const fbUserRef = useRef<User | null>(null);
  const cachedTokenRef = useRef<string | null>(null);
  const lastUidRef = useRef<string | null>(null);

  const syncFirebaseTokenCookie = async (fbUser: User, forceRefresh = false): Promise<string | null> => {
    try {
      const token = await fbUser.getIdToken(forceRefresh);
      cachedTokenRef.current = token;
      if (token) writeSessionCookie(token);
      return token;
    } catch (err) {
      console.warn('Failed to sync Firebase ID token:', err);
      return null;
    }
  };

  useEffect(() => {
    // 1. If Firebase is active and initialized
    if (isFirebaseConfigured && auth) {
      const unsubscribe = onAuthStateChanged(auth, async (fbUser: User | null) => {
        fbUserRef.current = fbUser;
        const previousUid = lastUidRef.current;
        lastUidRef.current = fbUser?.uid ?? null;
        if (previousUid && previousUid !== lastUidRef.current) {
          // The account changed here or in another tab. Pages already loaded belong to the last person,
          // so start again with a full load.
          if (fbUser) await syncFirebaseTokenCookie(fbUser);
          else endSession();
          window.location.replace('/cockpit/');
          return;
        }
        if (fbUser) {
          await syncFirebaseTokenCookie(fbUser);
          setUser(toAuthUser(fbUser));
        } else {
          cachedTokenRef.current = null;
          // Check if dev fallback is stored
          checkDevSession();
        }
        setLoading(false);
      });
      return () => unsubscribe();
    } else {
      // 2. Dev mode session check
      checkDevSession();
      setLoading(false);
    }
  }, []);

  const startDevSession = (passkey: string) => {
    cachedTokenRef.current = passkey;
    writeSessionCookie(passkey);
    setUser({
      uid: 'dev-admin-uid',
      email: 'admin@settlementcheck.co.uk',
      displayName: 'Site Administrator',
      emailVerified: true,
      isDevAuth: true,
    });
  };

  const checkDevSession = () => {
    const passkey = IS_DEV ? sessionStorage.getItem(DEV_AUTH_STORAGE_KEY) : null;
    if (passkey) startDevSession(passkey);
    else setUser(null);
  };

  const signInWithEmail = async (email: string, pass: string) => {
    if (!isFirebaseConfigured || !auth) {
      return { success: false, error: 'Firebase is not yet configured with project API credentials.' };
    }
    try {
      const cred = await signInWithEmailAndPassword(auth, email, pass);
      fbUserRef.current = cred.user;
      await syncFirebaseTokenCookie(cred.user);
      setUser(toAuthUser(cred.user));
      return { success: true };
    } catch (err: any) {
      return { success: false, error: signInError(err) };
    }
  };

  const signInWithGoogle = async () => {
    if (!isFirebaseConfigured || !auth) {
      return { success: false, error: 'Firebase is not yet configured with project API credentials.' };
    }
    try {
      const provider = new GoogleAuthProvider();
      const cred = await signInWithPopup(auth, provider);
      fbUserRef.current = cred.user;
      await syncFirebaseTokenCookie(cred.user);
      setUser(toAuthUser(cred.user));
      return { success: true };
    } catch (err: any) {
      return { success: false, error: signInError(err) };
    }
  };

  const sendVerificationEmail = async () => {
    if (!auth?.currentUser) return { success: false, error: 'Please sign in again.' };
    try {
      await sendEmailVerification(auth.currentUser);
      return { success: true };
    } catch (err: any) {
      console.error('[cockpit sign-in]', err?.code || err);
      return { success: false, error: 'We could not send that email. Please wait a few minutes and try again.' };
    }
  };

  // Local development only. The server compares the passkey with DEV_PASSKEY; nothing is checked here.
  const signInWithDevPasskey = async (passkey: string) => {
    if (!IS_DEV) return { success: false, error: 'Please sign in with your email address or Google.' };
    const clean = passkey.trim();
    const res = await fetch('/api/cockpit/me/', {
      headers: { Authorization: `Bearer ${clean}` },
      cache: 'no-store',
    });
    if (!res.ok) return { success: false, error: 'That passkey does not match DEV_PASSKEY in .env.local.' };
    sessionStorage.setItem(DEV_AUTH_STORAGE_KEY, clean);
    startDevSession(clean);
    return { success: true };
  };

  const getIdToken = async (forceRefresh = false): Promise<string | null> => {
    const activeFbUser = auth?.currentUser || fbUserRef.current;
    if (activeFbUser) {
      const token = await syncFirebaseTokenCookie(activeFbUser, forceRefresh);
      if (token) return token;
    }
    return cachedTokenRef.current;
  };

  const signOut = async () => {
    fbUserRef.current = null;
    cachedTokenRef.current = null;
    endSession();
    if (auth && isFirebaseConfigured) {
      try {
        await firebaseSignOut(auth);
      } catch (e) {
        console.warn('Firebase signout error', e);
      }
    }
    // A full load drops everything the last person's pages kept in memory.
    window.location.replace('/cockpit/');
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        isConfigured: isFirebaseConfigured,
        signInWithEmail,
        signInWithGoogle,
        sendVerificationEmail,
        signInWithDevPasskey,
        getIdToken,
        signOut,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => useContext(AuthContext);
