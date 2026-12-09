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

const apiKey = process.env.NEXT_PUBLIC_FIREBASE_API_KEY;
const appId = process.env.NEXT_PUBLIC_FIREBASE_APP_ID;
const projectId = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID || "reversky-595e8";
const authDomain = process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN || projectId + ".firebaseapp.com";

type FirebaseWebConfig = { apiKey: string; appId: string; projectId: string; authDomain: string };

let config: FirebaseWebConfig | null = apiKey && appId ? { apiKey, appId, projectId, authDomain } : null;
let pendingConfig: Promise<boolean> | null = null;

/**
 * True when Firebase accepts a Google popup opened from this page: the same matching the Firebase SDK does
 * (the domain itself or any subdomain of it; an IP address only exactly).
 */
function isAuthorizedHost(domains: string[]): boolean {
  const { protocol, hostname } = window.location;
  if (protocol !== "http:" && protocol !== "https:") return false;
  return domains.some((domain) => {
    if (/^\d{1,3}(?:\.\d{1,3}){3}$/.test(domain)) return hostname === domain;
    const host = hostname.toLowerCase();
    const expected = domain.toLowerCase();
    return host === expected || host.endsWith("." + expected);
  });
}

/**
 * Loads the Firebase Web configuration from the portal (`/api/firebase-config`), which reads it on the
 * server for any origin. Resolves false, and the email forms stay the only option, when it is missing or
 * when this page's domain is not among the project's authorized domains in Firebase.
 */
export async function loadGoogleSignInConfig(): Promise<boolean> {
  if (config) return true;

  pendingConfig ??= fetch("/api/firebase-config")
    .then(async (response) => {
      if (!response.ok) return false;
      const loaded = await response.json() as Partial<FirebaseWebConfig> & { authorizedDomains?: string[] | null };
      if (!loaded.apiKey || !loaded.appId || !loaded.projectId || !loaded.authDomain) return false;
      if (Array.isArray(loaded.authorizedDomains) && !isAuthorizedHost(loaded.authorizedDomains)) return false;
      config = { apiKey: loaded.apiKey, appId: loaded.appId, projectId: loaded.projectId, authDomain: loaded.authDomain };
      return true;
    })
    .catch(() => false)
    .finally(() => {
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
