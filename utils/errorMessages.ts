// utils/errorMessages.ts
/**
 * Converts Firebase/Firestore error codes into user-friendly messages
 */
export const getFriendlyErrorMessage = (error: any): string => {
  // If error is already a string, return it
  if (typeof error === 'string') {
    return error;
  }

  // Extract error code from Firebase error
  const errorCode = error?.code || error?.message || '';

  // Map Firebase error codes to user-friendly messages
  const errorMessages: Record<string, string> = {
    // Firestore/Database errors
    'permission-denied': "You don't have permission to do that. Contact your administrator if you need access.",
    'not-found': "That item wasn't found. It may have been deleted.",
    'already-exists': "An item with that information already exists.",
    'resource-exhausted': "Too many requests. Please wait a moment and try again.",
    'failed-precondition': "This action can't be completed right now. Please try again.",
    'aborted': "The operation was interrupted. Please try again.",
    'out-of-range': "The value you entered is out of the acceptable range.",
    'unimplemented': "This feature is not available yet.",
    'internal': "An unexpected error occurred. Please try again.",
    'unavailable': "Connection issue. Please check your internet and try again.",
    'data-loss': "Some data may have been lost. Please contact support.",
    'unauthenticated': "Please sign in again to continue.",
    'deadline-exceeded': "The request took too long. Please try again.",
    'cancelled': "The operation was cancelled.",
    
    // Authentication errors
    'auth/user-not-found': "No account found with that email address.",
    'auth/wrong-password': "Incorrect password. Please try again.",
    'auth/email-already-in-use': "An account with this email already exists.",
    'auth/weak-password': "Password is too weak. Please use a stronger password.",
    'auth/invalid-email': "Please enter a valid email address.",
    'auth/user-disabled': "This account has been disabled. Contact support for help.",
    'auth/too-many-requests': "Too many failed attempts. Please wait a moment and try again.",
    'auth/network-request-failed': "Network error. Please check your connection and try again.",
    'auth/popup-closed-by-user': "Sign-in was cancelled. Please try again if you want to continue.",
    'auth/invalid-credential': "Invalid credentials. Please check your information and try again.",
    
    // Storage errors
    'storage/unauthorized': "You don't have permission to access this file.",
    'storage/canceled': "Upload was cancelled.",
    'storage/unknown': "An error occurred with file storage. Please try again.",
    'storage/object-not-found': "The file wasn't found. It may have been deleted.",
    'storage/bucket-not-found': "Storage is not configured. Please contact support.",
    'storage/quota-exceeded': "Storage quota exceeded. Please contact support.",
    'storage/unauthenticated': "Please sign in to upload files.",
    'storage/retry-limit-exceeded': "Upload failed after multiple attempts. Please try again later.",
    'storage/invalid-checksum': "File upload was corrupted. Please try again.",
  };

  // Check for exact match
  if (errorMessages[errorCode]) {
    return errorMessages[errorCode];
  }

  // Check for partial match (e.g., if error code contains the key)
  for (const [key, message] of Object.entries(errorMessages)) {
    if (errorCode.toLowerCase().includes(key.toLowerCase())) {
      return message;
    }
  }

  // If error has a message property, return it (but clean it up)
  if (error?.message) {
    const message = error.message;
    // Remove "Firebase:" prefix if present
    const cleanedMessage = message.replace(/^Firebase:\s*/i, '');
    // If the message is still technical, provide a generic message
    if (cleanedMessage.includes('FirebaseError') || cleanedMessage.includes('Error:')) {
      return "An unexpected error occurred. Please try again or contact support if the problem persists.";
    }
    return cleanedMessage;
  }

  // Default fallback message
  return "An unexpected error occurred. Please try again or contact support if the problem persists.";
};

/**
 * Logs error details for debugging while showing user-friendly message
 */
export const handleError = (error: any, context?: string): string => {
  // Log full error details for debugging
  if (process.env.NODE_ENV === 'development') {
    console.error(`Error${context ? ` in ${context}` : ''}:`, error);
  }

  // Return user-friendly message
  return getFriendlyErrorMessage(error);
};





