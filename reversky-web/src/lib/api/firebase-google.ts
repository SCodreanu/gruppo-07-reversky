"use client";

import { FirebaseError, getApp, getApps, initializeApp } from "firebase/app";
import {
  browserPopupRedirectResolver,
  GoogleAuthProvider,
  initializeAuth,
  inMemoryPersistence,
  signInWithPopup,
  signOut,
  type Auth,
} from "firebase/auth";

const FIREBASE_APP_NAME = "reversky-google";

/** Reversky's Firebase project. The project id and auth domain are public; Spring checks tokens against the same id. */
const DEFAULT_PROJECT_ID = "reversky-595e8";

const config = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN || `${DEFAULT_PROJECT_ID}.firebaseapp.com`,
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID || DEFAULT_PROJECT_ID,
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
};

/** Thrown when the person closes the Google popup: callers stay silent instead of showing an error. */
export class GoogleSignInCancelledError extends Error {
  constructor() {
    super("Google sign-in was cancelled.");
    this.name = "GoogleSignInCancelledError";
  }
}

/** Thrown when the browser blocks the Google popup: callers ask the person to allow pop-ups. */
export class GoogleSignInPopupBlockedError extends Error {
  constructor() {
    super("The browser blocked the Google sign-in popup.");
    this.name = "GoogleSignInPopupBlockedError";
  }
}

const CANCELLED_CODES = new Set([
  "auth/popup-closed-by-user",
  "auth/cancelled-popup-request",
  "auth/user-cancelled",
]);

let auth: Auth | null = null;
let signingIn = false;

/** True when the build has the Firebase Web values, so the Google buttons can be shown. */
export function isGoogleSignInConfigured(): boolean {
  return Boolean(config.apiKey && config.appId);
}

// One Firebase app and one Auth instance per page: initializeApp and initializeAuth throw if called twice.
function googleAuth(): Auth {
  if (auth) return auth;
  const app = getApps().some((item) => item.name === FIREBASE_APP_NAME)
    ? getApp(FIREBASE_APP_NAME)
    : initializeApp(config, FIREBASE_APP_NAME);
  auth = initializeAuth(app, {
    persistence: inMemoryPersistence,
    popupRedirectResolver: browserPopupRedirectResolver,
  });
  return auth;
}

export type GoogleSignInResult = {
  /** Firebase ID token for `/api/auth/google*`, valid for one hour. */
  idToken: string;
  /** Email of the Google account, shown when the person still has to create the Reversky account. */
  email: string | null;
};

/**
 * Opens the Google popup and returns a Firebase ID token for the Reversky API (`/api/auth/google*`).
 * The Firebase session is signed out right away: Reversky keeps its own session in cookies.
 * Keep the token in memory only, never in storage or logs.
 */
export async function signInWithGoogle(): Promise<GoogleSignInResult> {
  if (signingIn) throw new Error("Google sign-in is already in progress.");
  if (!isGoogleSignInConfigured()) {
    throw new Error("Google sign-in is missing its Firebase Web configuration.");
  }

  signingIn = true;
  const firebaseAuth = googleAuth();
  try {
    const provider = new GoogleAuthProvider();
    provider.setCustomParameters({ prompt: "select_account" });
    const { user } = await signInWithPopup(firebaseAuth, provider);
    return { idToken: await user.getIdToken(), email: user.email };
  } catch (error) {
    if (error instanceof FirebaseError && CANCELLED_CODES.has(error.code)) throw new GoogleSignInCancelledError();
    if (error instanceof FirebaseError && error.code === "auth/popup-blocked") throw new GoogleSignInPopupBlockedError();
    throw error;
  } finally {
    await signOut(firebaseAuth).catch(() => undefined);
    signingIn = false;
  }
}
