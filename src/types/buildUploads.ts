export type BuildUploadPlatform = 'IOS' | 'MAC_OS' | 'TV_OS' | 'VISION_OS';
export type BuildUploadState = 'AWAITING_UPLOAD' | 'PROCESSING' | 'COMPLETE' | 'FAILED';

export interface BuildUploadStateDetail {
  code?: string;
  message?: string;
  [key: string]: unknown;
}

export interface BuildUploadAttributes {
  cfBundleShortVersionString?: string;
  cfBundleVersion?: string;
  platform?: BuildUploadPlatform;
  uploadedDate?: string;
  state?: {
    state?: BuildUploadState | string;
    errors?: BuildUploadStateDetail[];
    warnings?: BuildUploadStateDetail[];
    [key: string]: unknown;
  };
  [key: string]: unknown;
}

export interface BuildUploadResource {
  id: string;
  type: 'buildUploads';
  attributes?: BuildUploadAttributes;
}

export interface BuildUploadResponse {
  data: BuildUploadResource;
}

export interface BuildUploadFileAttributes {
  assetType?: 'ASSET' | 'ASSET_DESCRIPTION' | 'ASSET_SPI';
  fileName?: string;
  fileSize?: number;
  uti?: string;
  uploaded?: boolean;
  sourceFileChecksums?: { file?: { hash: string; algorithm: string } };
  uploadOperations?: Array<{
    method: string;
    url: string;
    length: number;
    offset: number;
    requestHeaders?: Array<{ name: string; value: string }>;
    partNumber?: number;
    entityTag?: string;
  }>;
  [key: string]: unknown;
}

export interface BuildUploadFileResource {
  id: string;
  type: 'buildUploadFiles';
  attributes?: BuildUploadFileAttributes;
}

export interface BuildUploadFileResponse {
  data: BuildUploadFileResource;
}

export interface BuildResource {
  id: string;
  type: 'builds';
  attributes?: {
    version?: string;
    processingState?: string;
    uploadedDate?: string;
    expired?: boolean;
    [key: string]: unknown;
  };
  relationships?: {
    preReleaseVersion?: { data?: { id: string; type: 'preReleaseVersions' } };
  };
}

export interface BuildListResponse {
  data: BuildResource[];
  included?: Array<{ id: string; type: string; attributes?: { version?: string; platform?: string } }>;
}
