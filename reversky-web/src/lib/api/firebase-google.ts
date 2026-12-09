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

const REVERSKY_PROJECT_ID = "reversky-595e8";
const REVERSKY_AUTH_DOMAIN = "reversky-595e8.firebaseapp.com";
const REVERSKY_CONFIG_URL = "https://reversky-595e8-web-config.web.app/firebase-web.json";
const LOCAL_PORTAL_ORIGIN = "http://localhost:3000";

const apiKey = process.env.NEXT_PUBLIC_FIREBASE_API_KEY;
const appId = process.env.NEXT_PUBLIC_FIREBASE_APP_ID;
const projectId = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID || REVERSKY_PROJECT_ID;
const authDomain = process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN || projectId + ".firebaseapp.com";

let config = apiKey && appId ? { apiKey, appId, projectId, authDomain } : null;
let pendingConfig: Promise<boolean> | null = null;

/** Load the public Web key for local Docker runs. Explicit environment values take precedence. */
export async function loadGoogleSignInConfig(): Promise<boolean> {
  if (config) return true;
  if (apiKey || appId || projectId !== REVERSKY_PROJECT_ID || authDomain !== REVERSKY_AUTH_DOMAIN ||
      window.location.origin !== LOCAL_PORTAL_ORIGIN) return false;

  pendingConfig ??= fetch(REVERSKY_CONFIG_URL, {
    credentials: "omit",
    redirect: "error",
    signal: AbortSignal.timeout(4_000),
  }).then(async (response) => {
    if (!response.ok) return false;
    const hosted = await response.json() as { apiKey?: unknown; appId?: unknown } | null;
    if (typeof hosted?.apiKey !== "string" || !/^AIza[\w-]{35}$/.test(hosted.apiKey)) return false;
    if (typeof hosted.appId !== "string" || !/^1:\d+:web:[a-f0-9]+$/.test(hosted.appId)) return false;
    config = { apiKey: hosted.apiKey, appId: hosted.appId, projectId, authDomain };
    return true;
  }).catch(() => false).finally(() => {
    pendingConfig = null;
  });

  return pendingConfig;
}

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

// One Firebase app and one Auth instance per page: initializeApp and initializeAuth throw if called twice.
function googleAuth(settings: NonNullable<typeof config>): Auth {
  if (auth) return auth;
  const app = getApps().some((item) => item.name === FIREBASE_APP_NAME)
    ? getApp(FIREBASE_APP_NAME)
    : initializeApp(settings, FIREBASE_APP_NAME);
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
  if (!config) {
    throw new Error("Google sign-in is missing its Firebase Web configuration.");
  }

  const firebaseAuth = googleAuth(config);
  signingIn = true;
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
