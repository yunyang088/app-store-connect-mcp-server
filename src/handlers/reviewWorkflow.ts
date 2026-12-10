import { stat } from 'node:fs/promises';
import path from 'node:path';
import axios from 'axios';
import { API_V2_BASE, type AppStoreConnectClient } from '../services/index.js';
import type { ApiErrorResponse, AppStoreReviewDetailAttributes, JsonApiListResponse, JsonApiSingleResponse, UploadOperation } from '../types/index.js';
import { ArgumentError, md5File, sanitizeLimit, uploadFileChunks, validateRequired } from '../utils/index.js';

export const PHASED_RELEASE_STATES = ['INACTIVE', 'ACTIVE', 'PAUSED', 'COMPLETE'] as const;
export const BETA_REVIEW_STATES = ['WAITING_FOR_REVIEW', 'IN_REVIEW', 'REJECTED', 'APPROVED'] as const;
type PhasedReleaseState = typeof PHASED_RELEASE_STATES[number];
type BetaReviewState = typeof BETA_REVIEW_STATES[number];

const attachmentFields = {
  'fields[appStoreReviewAttachments]': 'fileName,fileSize,sourceFileChecksum,assetDeliveryState,appStoreReviewDetail'
};

export class ReviewWorkflowHandlers {
  constructor(private client: AppStoreConnectClient) {}

  private createRelated(type: string, relationship: string, relatedType: string, relatedId: string, attributes?: object) {
    return this.client.post<JsonApiSingleResponse>(`/${type}`, {
      data: {
        type,
        ...(attributes && { attributes }),
        relationships: { [relationship]: { data: { type: relatedType, id: relatedId } } }
      }
    });
  }

  private updateAttributes(type: string, id: string, attributes: object) {
    return this.client.patch<JsonApiSingleResponse>(`/${type}/${encodeURIComponent(id)}`, {
      data: { type, id, attributes }
    });
  }

  async listAppStoreReviewAttachments(args: { appStoreReviewDetailId: string; limit?: number }) {
    validateRequired(args, ['appStoreReviewDetailId']);
    return this.client.get<JsonApiListResponse>(
      `/appStoreReviewDetails/${encodeURIComponent(args.appStoreReviewDetailId)}/appStoreReviewAttachments`,
      { ...attachmentFields, limit: sanitizeLimit(args.limit) }
    );
  }

  async getAppStoreReviewAttachment(args: { attachmentId: string }) {
    validateRequired(args, ['attachmentId']);
    return this.client.get<JsonApiSingleResponse>(
      `/appStoreReviewAttachments/${encodeURIComponent(args.attachmentId)}`, attachmentFields
    );
  }

  async uploadAppStoreReviewAttachment(args: { appStoreReviewDetailId: string; filePath: string }) {
    const { appStoreReviewDetailId, filePath } = args;
    validateRequired(args, ['appStoreReviewDetailId', 'filePath']);
    if (!path.isAbsolute(filePath)) throw new ArgumentError('filePath must be an absolute path');
    const fileInfo = await stat(filePath);
    if (!fileInfo.isFile() || fileInfo.size < 1) throw new ArgumentError('filePath must point to a non-empty file');
    const sourceFileChecksum = await md5File(filePath);
    const reserved = await this.createRelated(
      'appStoreReviewAttachments', 'appStoreReviewDetail', 'appStoreReviewDetails', appStoreReviewDetailId,
      { fileName: path.basename(filePath), fileSize: fileInfo.size }
    );
    const id = reserved.data.id;
    const operations: UploadOperation[] | undefined = reserved.data.attributes?.uploadOperations;
    if (!operations?.length) throw new Error(`Attachment ${id} was reserved without upload operations. Check its state before retrying.`);

    try {
      await uploadFileChunks(operations, filePath);
    } catch (error) {
      throw new Error(`File transfer failed for attachment ${id}. Check its state before retrying.`, { cause: error });
    }

    const committed = await this.updateAttributes('appStoreReviewAttachments', id, { uploaded: true, sourceFileChecksum })
      .catch((error: unknown) => {
        const detail = axios.isAxiosError<ApiErrorResponse>(error) ? error.response?.data?.errors?.[0]?.detail : undefined;
        throw new Error(`Commit failed for attachment ${id}. Check its state before retrying.${detail ? ` ${detail}` : ''}`, { cause: error });
      });
    if (committed.data.attributes) delete committed.data.attributes.uploadOperations;
    return committed;
  }

  async deleteAppStoreReviewAttachment(args: { attachmentId: string }) {
    validateRequired(args, ['attachmentId']);
    await this.client.delete(`/appStoreReviewAttachments/${encodeURIComponent(args.attachmentId)}`);
    return { success: true, attachmentId: args.attachmentId };
  }

  async getInAppPurchaseReviewScreenshot(args: { inAppPurchaseId: string }) {
    validateRequired(args, ['inAppPurchaseId']);
    return this.client.get<JsonApiSingleResponse>(
      `${API_V2_BASE}/inAppPurchases/${encodeURIComponent(args.inAppPurchaseId)}/appStoreReviewScreenshot`,
      { 'fields[inAppPurchaseAppStoreReviewScreenshots]': 'fileName,fileSize,sourceFileChecksum,imageAsset,assetDeliveryState' }
    );
  }

  async deleteInAppPurchaseReviewScreenshot(args: { screenshotId: string }) {
    validateRequired(args, ['screenshotId']);
    await this.client.delete(`/inAppPurchaseAppStoreReviewScreenshots/${encodeURIComponent(args.screenshotId)}`);
    return { success: true, screenshotId: args.screenshotId };
  }

  async getAppClipReviewDetail(args: { appClipDefaultExperienceId: string }) {
    validateRequired(args, ['appClipDefaultExperienceId']);
    return this.client.get<JsonApiSingleResponse>(
      `/appClipDefaultExperiences/${encodeURIComponent(args.appClipDefaultExperienceId)}/appClipAppStoreReviewDetail`
    );
  }

  async createAppClipReviewDetail(args: { appClipDefaultExperienceId: string; invocationUrls: string[] }) {
    validateRequired(args, ['appClipDefaultExperienceId', 'invocationUrls']);
    return this.createRelated(
      'appClipAppStoreReviewDetails', 'appClipDefaultExperience', 'appClipDefaultExperiences', args.appClipDefaultExperienceId,
      { invocationUrls: args.invocationUrls }
    );
  }

  async updateAppClipReviewDetail(args: { appClipAppStoreReviewDetailId: string; invocationUrls: string[] }) {
    validateRequired(args, ['appClipAppStoreReviewDetailId', 'invocationUrls']);
    return this.updateAttributes('appClipAppStoreReviewDetails', args.appClipAppStoreReviewDetailId, {
      invocationUrls: args.invocationUrls
    });
  }

  async getBetaAppReviewDetail(args: { appId: string }) {
    validateRequired(args, ['appId']);
    return this.client.get<JsonApiSingleResponse>(`/apps/${encodeURIComponent(args.appId)}/betaAppReviewDetail`);
  }

  async updateBetaAppReviewDetail({ betaAppReviewDetailId, ...attributes }: { betaAppReviewDetailId: string } & AppStoreReviewDetailAttributes) {
    validateRequired({ betaAppReviewDetailId }, ['betaAppReviewDetailId']);
    if (!Object.keys(attributes).length) throw new ArgumentError('Provide at least one TestFlight review detail field to update');
    return this.updateAttributes('betaAppReviewDetails', betaAppReviewDetailId, attributes);
  }

  async listBetaAppReviewSubmissions(args: { buildId: string; state?: BetaReviewState; limit?: number }) {
    validateRequired(args, ['buildId']);
    return this.client.get<JsonApiListResponse>('/betaAppReviewSubmissions', {
      'filter[build]': args.buildId,
      ...(args.state && { 'filter[betaReviewState]': args.state }),
      limit: sanitizeLimit(args.limit)
    });
  }

  async getBetaAppReviewSubmission(args: { betaAppReviewSubmissionId: string }) {
    validateRequired(args, ['betaAppReviewSubmissionId']);
    return this.client.get<JsonApiSingleResponse>(`/betaAppReviewSubmissions/${encodeURIComponent(args.betaAppReviewSubmissionId)}`);
  }

  async submitBuildForBetaReview(args: { buildId: string }) {
    validateRequired(args, ['buildId']);
    return this.createRelated('betaAppReviewSubmissions', 'build', 'builds', args.buildId);
  }

  async listBetaBuildLocalizations(args: { buildId: string; limit?: number }) {
    validateRequired(args, ['buildId']);
    return this.client.get<JsonApiListResponse>(
      `/builds/${encodeURIComponent(args.buildId)}/betaBuildLocalizations`, { limit: sanitizeLimit(args.limit) }
    );
  }

  async createBetaBuildLocalization(args: { buildId: string; locale: string; whatsNew: string }) {
    validateRequired(args, ['buildId', 'locale', 'whatsNew']);
    return this.createRelated('betaBuildLocalizations', 'build', 'builds', args.buildId, {
      locale: args.locale,
      whatsNew: args.whatsNew
    });
  }

  async updateBetaBuildLocalization(args: { betaBuildLocalizationId: string; whatsNew: string }) {
    validateRequired(args, ['betaBuildLocalizationId', 'whatsNew']);
    return this.updateAttributes('betaBuildLocalizations', args.betaBuildLocalizationId, { whatsNew: args.whatsNew });
  }

  async addBuildToBetaGroups(args: { buildId: string; groupIds: string[] }) {
    validateRequired(args, ['buildId', 'groupIds']);
    await this.client.post(`/builds/${encodeURIComponent(args.buildId)}/relationships/betaGroups`, {
      data: args.groupIds.map(id => ({ type: 'betaGroups', id }))
    });
    return { buildId: args.buildId, groupIds: args.groupIds };
  }

  async releaseAppStoreVersion(args: { appStoreVersionId: string }) {
    validateRequired(args, ['appStoreVersionId']);
    return this.createRelated('appStoreVersionReleaseRequests', 'appStoreVersion', 'appStoreVersions', args.appStoreVersionId);
  }

  async getAppStoreVersion(args: { appStoreVersionId: string; includeBuild?: boolean }) {
    validateRequired(args, ['appStoreVersionId']);
    return this.client.get<JsonApiSingleResponse>(`/appStoreVersions/${encodeURIComponent(args.appStoreVersionId)}`,
      args.includeBuild ? { include: 'build' } : undefined);
  }

  async getAppStoreVersionPhasedRelease(args: { appStoreVersionId: string }) {
    validateRequired(args, ['appStoreVersionId']);
    return this.client.get<JsonApiSingleResponse>(
      `/appStoreVersions/${encodeURIComponent(args.appStoreVersionId)}/appStoreVersionPhasedRelease`
    );
  }

  async createAppStoreVersionPhasedRelease(args: { appStoreVersionId: string }) {
    validateRequired(args, ['appStoreVersionId']);
    return this.createRelated(
      'appStoreVersionPhasedReleases', 'appStoreVersion', 'appStoreVersions', args.appStoreVersionId
    );
  }

  async updateAppStoreVersionPhasedRelease(args: { phasedReleaseId: string; state: PhasedReleaseState }) {
    validateRequired(args, ['phasedReleaseId', 'state']);
    return this.updateAttributes('appStoreVersionPhasedReleases', args.phasedReleaseId, { phasedReleaseState: args.state });
  }

  async deleteAppStoreVersionPhasedRelease(args: { phasedReleaseId: string }) {
    validateRequired(args, ['phasedReleaseId']);
    await this.client.delete(`/appStoreVersionPhasedReleases/${encodeURIComponent(args.phasedReleaseId)}`);
    return { success: true, phasedReleaseId: args.phasedReleaseId };
  }
}
