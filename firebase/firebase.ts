// firebase/firebase.ts
import { initializeApp, getApps, getApp } from "firebase/app";
import { getAuth, connectAuthEmulator } from "firebase/auth";
import { getFirestore, connectFirestoreEmulator } from "firebase/firestore";
import { getStorage, connectStorageEmulator } from "firebase/storage";
import { getFunctions, connectFunctionsEmulator } from "firebase/functions";
import { getAnalytics, isSupported, Analytics } from "firebase/analytics";
import { firebaseConfig } from './config';

// Initialize Firebase
const app = !getApps().length ? initializeApp(firebaseConfig) : getApp();
const auth = getAuth(app);
const db = getFirestore(app);
const storage = getStorage(app);
const functions = getFunctions(app);

// Analytics: only initialise in the browser (static export; no SSR)
let analytics: Analytics | null = null;
if (typeof window !== 'undefined') {
  isSupported().then(supported => {
    if (supported) {
      analytics = getAnalytics(app);
    }
  }).catch(() => { /* analytics is non-critical */ });
}

// Connect to emulators if in development and not already connected
if (process.env.NODE_ENV === 'development' && typeof window !== 'undefined') {
  // Check if we've already connected (to avoid errors on hot reload)
  const isEmulatorConnected = localStorage.getItem('firebase-emulator-connected');
  
  if (!isEmulatorConnected) {
    try {
      // Uncomment these lines to use emulators locally
      // connectAuthEmulator(auth, 'http://localhost:9099', { disableWarnings: true });
      // connectFirestoreEmulator(db, 'localhost', 8080);
      // connectStorageEmulator(storage, 'localhost', 9199);
      // connectFunctionsEmulator(functions, 'localhost', 5001);
      
      localStorage.setItem('firebase-emulator-connected', 'true');
    } catch (error) {
      console.warn('Failed to connect to Firebase emulators:', error);
    }
  }
}

export { app, auth, db, storage, functions, analytics };
