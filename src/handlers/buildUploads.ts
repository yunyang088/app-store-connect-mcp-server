import { stat } from 'fs/promises';
import path from 'path';
import { AppStoreConnectClient } from '../services/index.js';
import {
  BuildUploadFileResponse,
  BuildUploadPlatform,
  BuildUploadResponse
} from '../types/index.js';
import { ArgumentError, md5File, uploadFileChunks } from '../utils/index.js';
import { validateRequired } from '../utils/validation.js';

const PLATFORMS: BuildUploadPlatform[] = ['IOS', 'MAC_OS', 'TV_OS', 'VISION_OS'];
function validatePlatform(value: string): asserts value is BuildUploadPlatform {
  if (!PLATFORMS.includes(value as BuildUploadPlatform)) {
    throw new ArgumentError(`Invalid platform: ${value}. Valid values are: ${PLATFORMS.join(', ')}`);
  }
}

function validateFile(filePath: string, platform: BuildUploadPlatform): void {
  if (!path.isAbsolute(filePath)) {
    throw new ArgumentError('filePath must be an absolute path');
  }
  const extension = path.extname(filePath).toLowerCase();
  if (extension !== '.ipa' && extension !== '.pkg') {
    throw new ArgumentError('filePath must point to an .ipa or .pkg file');
  }
  if (platform === 'MAC_OS' && extension !== '.pkg') {
    throw new ArgumentError('MAC_OS builds must use a .pkg file');
  }
  if (platform !== 'MAC_OS' && extension !== '.ipa') {
    throw new ArgumentError(`${platform} builds must use an .ipa file`);
  }
}

export class BuildUploadHandlers {
  constructor(private client: AppStoreConnectClient) {}

  async uploadBuild(args: {
    appId: string;
    filePath: string;
    cfBundleShortVersionString: string;
    cfBundleVersion: string;
    platform?: BuildUploadPlatform;
  }): Promise<Record<string, unknown>> {
    const {
      appId,
      filePath,
      cfBundleShortVersionString,
      cfBundleVersion,
      platform = 'IOS'
    } = args;

    validateRequired(args, ['appId', 'filePath', 'cfBundleShortVersionString', 'cfBundleVersion']);
    validatePlatform(platform);
    validateFile(filePath, platform);

    const fileInfo = await stat(filePath);
    if (!fileInfo.isFile() || fileInfo.size < 1) {
      throw new ArgumentError('filePath must point to a non-empty file');
    }
    if (fileInfo.size > Number.MAX_SAFE_INTEGER) {
      throw new ArgumentError('The build file is too large for App Store Connect API JSON metadata');
    }

    const fileName = path.basename(filePath);
    const uti = path.extname(fileName).toLowerCase() === '.pkg' ? 'com.apple.pkg' : 'com.apple.ipa';

    // The API uses the same JWT credentials as the rest of this service. The private key
    // stays inside AuthService and is never passed through the MCP tool arguments.
    const created = await this.client.post<BuildUploadResponse>('/buildUploads', {
      data: {
        type: 'buildUploads',
        attributes: {
          cfBundleShortVersionString,
          cfBundleVersion,
          platform
        },
        relationships: {
          app: { data: { type: 'apps', id: appId } }
        }
      }
    });

    const buildUploadId = created.data.id;
    const reserved = await this.client.post<BuildUploadFileResponse>('/buildUploadFiles', {
      data: {
        type: 'buildUploadFiles',
        attributes: {
          assetType: 'ASSET',
          fileName,
          fileSize: fileInfo.size,
          uti
        },
        relationships: {
          buildUpload: { data: { type: 'buildUploads', id: buildUploadId } }
        }
      }
    });

    const buildUploadFileId = reserved.data.id;
    await uploadFileChunks(reserved.data.attributes?.uploadOperations ?? [], filePath);

    const checksum = await md5File(filePath);
    const committed = await this.client.patch<BuildUploadFileResponse>(`/buildUploadFiles/${buildUploadFileId}`, {
      data: {
        type: 'buildUploadFiles',
        id: buildUploadFileId,
        attributes: {
          uploaded: true,
          sourceFileChecksums: { file: { hash: checksum, algorithm: 'MD5' } }
        }
      }
    });

    return {
      success: true,
      uploadAccepted: true,
      buildUploadId,
      buildUploadFileId,
      fileName,
      fileSize: fileInfo.size,
      checksum,
      platform,
      cfBundleShortVersionString,
      cfBundleVersion,
      uploaded: committed.data.attributes?.uploaded !== false,
      processingState: 'PENDING_APPLE_PROCESSING'
    };
  }
}
