export type FileType =
  | 'receipt'
  | 'contract'
  | 'clientDocument'
  | 'projectDocument'
  | 'invoice'
  | 'avatar'
  | 'userDocument';

export interface FileInfo {
  fileName: string;
  downloadUrl: string;
  contentType: string;
  uploadedAt: Date;
  sizeBytes: number;
}
