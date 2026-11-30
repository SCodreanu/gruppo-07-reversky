"use client";

import { initializeApp } from "firebase/app";
import {
  browserPopupRedirectResolver,
  GoogleAuthProvider,
  initializeAuth,
  inMemoryPersistence,
  signInWithPopup,
  signOut,
} from "firebase/auth";

const config = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
};

let signingIn = false;

/** Gets a Firebase ID token for the Reversky login or registration flow.*/
export async function getGoogleFirebaseIdToken(): Promise<string> {
  if (signingIn) throw new Error("Google sign-in is already in progress.");
  if (!config.apiKey || !config.authDomain || !config.projectId || !config.appId) {
    throw new Error("Google sign-in is missing its Firebase Web configuration.");
  }

  signingIn = true;
  try {
    const app = initializeApp(config, "reversky-google");
    const auth = initializeAuth(app, {
      persistence: inMemoryPersistence,
      popupRedirectResolver: browserPopupRedirectResolver,
    });
    const { user } = await signInWithPopup(auth, new GoogleAuthProvider());

    try {
      return await user.getIdToken();
    } finally {
      await signOut(auth);
    }
  } finally {
    signingIn = false;
  }
}
