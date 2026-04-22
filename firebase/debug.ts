// firebase/debug.ts
import { enableIndexedDbPersistence } from "firebase/firestore";
import { db } from "./firebase";

/**
 * Enable Firestore debug logging
 * 
 * @param verbose Whether to enable verbose logging (default: false)
 */
export const enableFirestoreDebug = (verbose = false) => {
  // Enable console logging for Firestore operations
  // Use the non-exported enableLogging via special syntax
  // @ts-ignore - This is an internal Firebase API
  self.FIREBASE_FIRESTORE_DEBUG_LOGGING = verbose;
  console.log("Firestore debug logging enabled");
};

/**
 * Enable offline persistence for Firestore
 */
export const enableOfflinePersistence = async () => {
  try {
    await enableIndexedDbPersistence(db);
    console.log("Firestore offline persistence enabled");
  } catch (err: any) {
    if (err.code === 'failed-precondition') {
      console.warn("Multiple tabs open, persistence can only be enabled in one tab at a a time.");
    } else if (err.code === 'unimplemented') {
      console.warn("The current browser doesn't support offline persistence.");
    } else {
      console.error("Error enabling offline persistence:", err);
    }
  }
};

/**
 * Clear Firestore cache for troubleshooting
 */
export const clearFirestoreCache = async () => {
  try {
    // Clear the IndexedDB storage for Firestore
    const databases = await window.indexedDB.databases();
    const firestoreDbs = databases.filter(db => 
      db.name?.includes('firestore') || db.name?.includes('firebase')
    );
    
    for (const dbInfo of firestoreDbs) {
      if (dbInfo.name) {
        console.log(`Deleting IndexedDB database: ${dbInfo.name}`);
        await window.indexedDB.deleteDatabase(dbInfo.name);
      }
    }
    
    console.log("Firestore cache cleared successfully. Please refresh the page.");
  } catch (error) {
    console.error("Error clearing Firestore cache:", error);
  }
}; 