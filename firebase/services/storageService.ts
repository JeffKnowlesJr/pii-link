import { storage } from '../firebase';
import { ref, uploadBytes, getDownloadURL, deleteObject } from 'firebase/storage';
import { User } from 'firebase/auth';

export type { FileType, FileInfo } from '../../types/storage';
import type { FileType, FileInfo } from '../../types/storage';

/**
 * Upload a file to Firebase Storage
 * @param file The file to upload
 * @param fileType The type of file being uploaded
 * @param entityId Related entity ID (client, project, invoice, etc.)
 * @param user Current authenticated user
 * @param tenantId Optional tenant ID for multi-tenant structure
 * @returns Promise with the download URL and other file info
 */
export const uploadFile = async (
  file: File, 
  fileType: FileType, 
  entityId: string, 
  user: User,
  tenantId?: string
): Promise<FileInfo> => {
  if (!user) throw new Error('Authentication required to upload files.');
  
  // Create a unique path with user ID, fileType, entityId, and timestamp
  // This ensures organized storage and proper security rules
  const timestamp = new Date().getTime();
  
  // For 'avatar' type, don't use the entityId in the path to avoid duplication
  // since entityId is often the same as the user.uid for user documents
  let filePath: string;
  
  if (tenantId) {
    // Multi-tenant structure: tenantId/userId/fileType/entityId/timestamp_filename
    filePath = fileType === 'avatar'
      ? `${tenantId}/${user.uid}/${fileType}/${timestamp}_${file.name}`
      : `${tenantId}/${user.uid}/${fileType}/${entityId}/${timestamp}_${file.name}`;
  } else {
    // Single-tenant structure: userId/fileType/entityId/timestamp_filename
    filePath = fileType === 'avatar'
      ? `${user.uid}/${fileType}/${timestamp}_${file.name}`
      : `${user.uid}/${fileType}/${entityId}/${timestamp}_${file.name}`;
  }
    
  const storageRef = ref(storage, filePath);
  
  try {
    // Upload the file
    const snapshot = await uploadBytes(storageRef, file);
    const downloadUrl = await getDownloadURL(snapshot.ref);
    
    return {
      fileName: file.name,
      downloadUrl,
      contentType: file.type,
      uploadedAt: new Date(),
      sizeBytes: file.size
    };
  } catch (error) {
    console.error('Error uploading file:', error);
    
    // Provide more specific error messages based on the error type
    if (error instanceof Error) {
      if (error.message.includes('unauthorized')) {
        throw new Error('Permission denied: You do not have permission to upload to this location. Please contact support.');
      } else if (error.message.includes('quota')) {
        throw new Error('Storage quota exceeded. Please delete some files and try again.');
      }
    }
    
    throw new Error('Failed to upload file. Please try again.');
  }
};

/**
 * Get download URL for a file
 * @param filePath Path to the file in storage
 * @param user Current authenticated user
 * @returns Promise with the download URL
 */
export const getFileUrl = async (filePath: string, user: User): Promise<string> => {
  if (!user) throw new Error('Authentication required to access files.');
  
  const storageRef = ref(storage, filePath);
  try {
    return await getDownloadURL(storageRef);
  } catch (error) {
    console.error('Error getting file URL:', error);
    throw new Error('Failed to get file URL.');
  }
};

/**
 * Delete a file from storage
 * @param filePath Path to the file in storage
 * @param user Current authenticated user
 */
export const deleteFile = async (filePath: string, user: User): Promise<void> => {
  if (!user) throw new Error('Authentication required to delete files.');
  
  // Verify user owns this file by checking the path starts with their UID
  if (!filePath.startsWith(`${user.uid}/`)) {
    throw new Error('You do not have permission to delete this file.');
  }
  
  const storageRef = ref(storage, filePath);
  try {
    await deleteObject(storageRef);
  } catch (error) {
    console.error('Error deleting file:', error);
    throw new Error('Failed to delete file.');
  }
};

/**
 * Extract file path from download URL
 * This is useful when you have a download URL and need to delete the file
 * @param downloadUrl The file's download URL
 * @returns The storage path of the file
 */
export const getFilePathFromUrl = (downloadUrl: string): string => {
  try {
    // Extract the path from the URL
    // This is a simplified approach and may need adjustment based on 
    // actual Firebase Storage URL format
    const url = new URL(downloadUrl);
    const pathMatch = url.pathname.match(/\/o\/(.*?)(\?|$)/);
    if (pathMatch && pathMatch[1]) {
      return decodeURIComponent(pathMatch[1]);
    }
    throw new Error('Could not parse file path from URL');
  } catch (error) {
    console.error('Error extracting file path:', error);
    throw new Error('Failed to parse file path from URL.');
  }
}; 