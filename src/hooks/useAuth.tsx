import React, { createContext, useContext, useEffect, useState } from 'react';
import {
  GoogleAuthProvider,
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut as firebaseSignOut,
  updateProfile,
  type User as FirebaseUser,
} from 'firebase/auth';
import { doc, getDoc, setDoc } from 'firebase/firestore';
import { auth, db, testConnection } from '../services/firebase';
import type { UserAccount, UserRole } from '../types';

const BOOTSTRAPPED_ADMIN_EMAIL = 'kowser.dev@gmail.com';
const DEMO_ROLE_STORAGE_KEY = 'mts_demo_role';

export interface AuthState {
  ready: boolean;
  isDemoMode: boolean;
  firebaseUser: FirebaseUser | null;
  account: UserAccount | null;
  role: UserRole | null;
  isAuthenticated: boolean;
  canWrite: boolean; // admin or staff
  isAdmin: boolean;
  authError: string | null;
  signInWithGoogle: () => Promise<void>;
  signInWithEmail: (email: string, password: string) => Promise<void>;
  registerWithEmail: (name: string, email: string, password: string) => Promise<void>;
  enterDemoMode: (role: UserRole) => void;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [ready, setReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [account, setAccount] = useState<UserAccount | null>(null);
  const [demoRole, setDemoRole] = useState<UserRole | null>(() => {
    const saved = localStorage.getItem(DEMO_ROLE_STORAGE_KEY);
    return saved === 'admin' || saved === 'staff' || saved === 'viewer' ? saved : null;
  });
  const [authError, setAuthError] = useState<string | null>(null);

  useEffect(() => {
    testConnection();
    const unsub = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      if (user) {
        localStorage.removeItem(DEMO_ROLE_STORAGE_KEY);
        setDemoRole(null);
        try {
          const userRef = doc(db, 'users', user.uid);
          const snap = await getDoc(userRef);
          if (snap.exists()) {
            const existing = snap.data() as UserAccount;
            if (existing.disabled) {
              setAuthError('আপনার অ্যাকাউন্টটি অ্যাডমিন কর্তৃক নিষ্ক্রিয় করা হয়েছে।');
              setAccount(null);
            } else {
              setAccount(existing);
              setAuthError(null);
            }
          } else {
            const isBootstrapAdmin =
              user.email?.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL && user.emailVerified;
            const newAccount: UserAccount = {
              uid: user.uid,
              email: user.email || '',
              displayName: user.displayName || user.email?.split('@')[0] || 'ব্যবহারকারী',
              role: isBootstrapAdmin ? 'admin' : 'viewer',
              disabled: false,
              createdAt: new Date().toISOString(),
              updatedAt: new Date().toISOString(),
            };
            await setDoc(userRef, newAccount);
            setAccount(newAccount);
            setAuthError(null);
          }
        } catch (err) {
          console.error('Error loading user profile:', err);
          // Graceful fallback if user is bootstrapped admin
          const isBootstrapAdmin =
            user.email?.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL && user.emailVerified;
          setAccount({
            uid: user.uid,
            email: user.email || '',
            displayName: user.displayName || 'ব্যবহারকারী',
            role: isBootstrapAdmin ? 'admin' : 'viewer',
            disabled: false,
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
          });
        }
      } else {
        setAccount(null);
      }
      setReady(true);
    });
    return () => unsub();
  }, []);

  const signInWithGoogle = async () => {
    setAuthError(null);
    const provider = new GoogleAuthProvider();
    await signInWithPopup(auth, provider);
  };

  const signInWithEmail = async (email: string, password: string) => {
    setAuthError(null);
    await signInWithEmailAndPassword(auth, email.trim(), password);
  };

  const registerWithEmail = async (name: string, email: string, password: string) => {
    setAuthError(null);
    const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
    await updateProfile(cred.user, { displayName: name.trim() });
  };

  const enterDemoMode = (role: UserRole) => {
    localStorage.setItem(DEMO_ROLE_STORAGE_KEY, role);
    setDemoRole(role);
    setAuthError(null);
  };

  const signOut = async () => {
    localStorage.removeItem(DEMO_ROLE_STORAGE_KEY);
    setDemoRole(null);
    if (firebaseUser) {
      await firebaseSignOut(auth);
    }
    setAccount(null);
  };

  const isDemoMode = !firebaseUser && demoRole !== null;
  const effectiveAccount: UserAccount | null = firebaseUser
    ? account
    : demoRole
    ? {
        uid: `demo_${demoRole}`,
        email: `${demoRole}@madrasatussunnah.demo`,
        displayName:
          demoRole === 'admin'
            ? 'মুফতি আবদুস সালাম (অ্যাডমিন)'
            : demoRole === 'staff'
            ? 'মোঃ তারেকুল ইসলাম (অফিস)'
            : 'মোঃ হানিফ (গেট গার্ড)',
        role: demoRole,
        disabled: false,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      }
    : null;

  const effectiveRole = effectiveAccount?.role ?? null;
  const isAuthenticated = Boolean(effectiveAccount && !effectiveAccount.disabled);

  return (
    <AuthContext.Provider
      value={{
        ready,
        isDemoMode,
        firebaseUser,
        account: effectiveAccount,
        role: effectiveRole,
        isAuthenticated,
        canWrite: effectiveRole === 'admin' || effectiveRole === 'staff',
        isAdmin: effectiveRole === 'admin',
        authError,
        signInWithGoogle,
        signInWithEmail,
        registerWithEmail,
        enterDemoMode,
        signOut,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
