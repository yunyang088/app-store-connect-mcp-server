import { readFile } from 'fs/promises';
import path from 'path';
import { AppStoreConnectClient, API_V2_BASE } from '../services/index.js';
import { JsonApiListResponse, JsonApiSingleResponse, UploadOperation } from '../types/index.js';
import { fetchAllPages, sleep, uploadChunks, validateRequired } from '../utils/index.js';

export type VersionImageResource = 'inAppPurchase' | 'subscription';

const IMAGE_CONFIG: Record<VersionImageResource, {
  versionType: string;
  imageType: string;
  imagePath: string;
  versionPath: string;
}> = {
  inAppPurchase: {
    versionType: 'inAppPurchaseVersions',
    imageType: 'inAppPurchaseImages',
    imagePath: 'inAppPurchaseImages',
    versionPath: 'inAppPurchaseVersions'
  },
  subscription: {
    versionType: 'subscriptionVersions',
    imageType: 'subscriptionImages',
    imagePath: 'subscriptionImages',
    versionPath: 'subscriptionVersions'
  }
};

const isPngOrJpeg = (buf: Buffer) =>
  (buf.length >= 8 && buf.readUInt32BE(0) === 0x89504e47 && buf.readUInt32BE(4) === 0x0d0a1a0a) ||
  (buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff);

export class VersionImageHandlers {
  constructor(private client: AppStoreConnectClient) {}

  async listVersionImages(args: { resource: VersionImageResource; versionId: string; limit?: number }) {
    validateRequired(args, ['resource', 'versionId']);
    const config = IMAGE_CONFIG[args.resource];
    return fetchAllPages<JsonApiListResponse>(
      this.client,
      `/${config.versionPath}/${encodeURIComponent(args.versionId)}/images`,
      { limit: Math.min(Math.max(args.limit ?? 200, 1), 200) }
    );
  }

  async getVersionImage(args: { resource: VersionImageResource; imageId: string }) {
    validateRequired(args, ['resource', 'imageId']);
    const config = IMAGE_CONFIG[args.resource];
    return this.client.get<JsonApiSingleResponse>(`${API_V2_BASE}/${config.imagePath}/${encodeURIComponent(args.imageId)}`);
  }

  async uploadVersionImage(args: {
    resource: VersionImageResource;
    versionId: string;
    filePath: string;
    waitForProcessing?: boolean;
  }) {
    validateRequired(args, ['resource', 'versionId', 'filePath']);
    const config = IMAGE_CONFIG[args.resource];
    const buffer = await readFile(args.filePath);
    const fileName = path.basename(args.filePath);
    if (!isPngOrJpeg(buffer)) throw new Error(`${fileName} is not a PNG or JPEG image`);

    const created = await this.client.post<JsonApiSingleResponse>(`${API_V2_BASE}/${config.imagePath}`, {
      data: {
        type: config.imageType,
        attributes: { fileName, fileSize: buffer.length },
        relationships: {
          version: { data: { type: config.versionType, id: args.versionId } }
        }
      }
    });
    const imageId = created.data.id;
    await uploadChunks((created.data.attributes?.uploadOperations ?? []) as UploadOperation[], buffer);

    // v2 promotion image commits accept only `uploaded`; sourceFileChecksum is
    // a field for review screenshots and legacy asset types.
    let result = await this.client.patch<JsonApiSingleResponse>(`${API_V2_BASE}/${config.imagePath}/${imageId}`, {
      data: {
        type: config.imageType,
        id: imageId,
        attributes: { uploaded: true }
      }
    });

    if (args.waitForProcessing !== false) {
      for (let attempt = 0; attempt < 15; attempt++) {
        const state = result.data.attributes?.state ?? result.data.attributes?.assetDeliveryState?.state;
        if (state && !['AWAITING_UPLOAD', 'UPLOAD_COMPLETE', 'PROCESSING'].includes(state)) break;
        await sleep(2000);
        result = await this.getVersionImage({ resource: args.resource, imageId });
      }
    }
    return result;
  }

  async deleteVersionImage(args: { resource: VersionImageResource; imageId: string }) {
    validateRequired(args, ['resource', 'imageId']);
    const config = IMAGE_CONFIG[args.resource];
    await this.client.delete(`${API_V2_BASE}/${config.imagePath}/${encodeURIComponent(args.imageId)}`);
    return { success: true, imageId: args.imageId };
  }
}
