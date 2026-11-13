import { AppStoreConnectClient } from '../services/index.js';
import { JsonApiListResponse, JsonApiSingleResponse } from '../types/index.js';
import { sanitizeLimit, validateRequired } from '../utils/index.js';

export const REVIEW_PLATFORMS = ['IOS', 'MAC_OS', 'TV_OS', 'VISION_OS'] as const;
export const REVIEW_SUBMISSION_STATES = [
  'READY_FOR_REVIEW', 'WAITING_FOR_REVIEW', 'IN_REVIEW', 'UNRESOLVED_ISSUES',
  'CANCELING', 'COMPLETING', 'COMPLETE'
] as const;
export const REVIEW_ITEM_TYPES = [
  'appStoreVersion',
  'inAppPurchaseVersion',
  'subscriptionVersion',
  'subscriptionGroupVersion'
] as const;

export type ReviewPlatform = typeof REVIEW_PLATFORMS[number];
export type ReviewSubmissionState = typeof REVIEW_SUBMISSION_STATES[number];
export type ReviewItemType = typeof REVIEW_ITEM_TYPES[number];

const itemTypeToVersionType: Record<ReviewItemType, string> = {
  appStoreVersion: 'appStoreVersions',
  inAppPurchaseVersion: 'inAppPurchaseVersions',
  subscriptionVersion: 'subscriptionVersions',
  subscriptionGroupVersion: 'subscriptionGroupVersions'
};

export class ReviewSubmissionHandlers {
  constructor(private client: AppStoreConnectClient) {}

  private async all(url: string, params: Record<string, unknown> = {}): Promise<JsonApiListResponse> {
    const result = await this.client.get<JsonApiListResponse>(url, { limit: 200, ...params });
    let next = result.links?.next;
    for (let page = 1; next; page++) {
      if (page >= 100) throw new Error('Review submission pagination exceeded 100 pages; narrow the filters');
      const nextUrl = new URL(next, 'https://api.appstoreconnect.apple.com');
      if (nextUrl.origin !== 'https://api.appstoreconnect.apple.com' || nextUrl.username || nextUrl.password) {
        throw new Error('Unexpected review submission pagination origin');
      }
      const response = await this.client.get<JsonApiListResponse>(nextUrl.href);
      result.data.push(...response.data);
      if (response.included) result.included = [...(result.included ?? []), ...response.included];
      next = response.links?.next;
    }
    if (result.links) result.links.next = undefined;
    return result;
  }

  async listReviewSubmissions(args: {
    appId: string;
    platform?: ReviewPlatform;
    state?: ReviewSubmissionState;
    limit?: number;
  }) {
    validateRequired(args, ['appId']);
    return this.client.get<JsonApiListResponse>('/reviewSubmissions', {
      limit: sanitizeLimit(args.limit),
      'filter[app]': args.appId,
      ...(args.platform ? { 'filter[platform]': args.platform } : {}),
      ...(args.state ? { 'filter[state]': args.state } : {})
    });
  }

  async getReviewSubmission(args: { reviewSubmissionId: string; include?: string[] }) {
    validateRequired(args, ['reviewSubmissionId']);
    return this.client.get<JsonApiSingleResponse>(`/reviewSubmissions/${encodeURIComponent(args.reviewSubmissionId)}`, {
      ...(args.include?.length ? { include: args.include.join(',') } : {})
    });
  }

  async listReviewSubmissionItems(args: { reviewSubmissionId: string; limit?: number }) {
    validateRequired(args, ['reviewSubmissionId']);
    return this.all(`/reviewSubmissions/${encodeURIComponent(args.reviewSubmissionId)}/items`, {
      limit: sanitizeLimit(args.limit ?? 200)
    });
  }

  async createReviewSubmission(args: { appId: string; platform?: ReviewPlatform }) {
    validateRequired(args, ['appId']);
    return this.client.post<JsonApiSingleResponse>('/reviewSubmissions', {
      data: {
        type: 'reviewSubmissions',
        attributes: { platform: args.platform ?? 'IOS' },
        relationships: { app: { data: { type: 'apps', id: args.appId } } }
      }
    });
  }

  async addReviewSubmissionItem(args: { reviewSubmissionId: string; itemType: ReviewItemType; itemId: string }) {
    validateRequired(args, ['reviewSubmissionId', 'itemType', 'itemId']);
    const type = itemTypeToVersionType[args.itemType];
    return this.client.post<JsonApiSingleResponse>('/reviewSubmissionItems', {
      data: {
        type: 'reviewSubmissionItems',
        relationships: {
          reviewSubmission: { data: { type: 'reviewSubmissions', id: args.reviewSubmissionId } },
          [args.itemType]: { data: { type, id: args.itemId } }
        }
      }
    });
  }

  async removeReviewSubmissionItem(args: { reviewSubmissionItemId: string }) {
    validateRequired(args, ['reviewSubmissionItemId']);
    await this.client.delete(`/reviewSubmissionItems/${encodeURIComponent(args.reviewSubmissionItemId)}`);
    return { success: true, reviewSubmissionItemId: args.reviewSubmissionItemId };
  }

  async submitReviewSubmission(args: { reviewSubmissionId: string }) {
    validateRequired(args, ['reviewSubmissionId']);
    return this.client.patch<JsonApiSingleResponse>(`/reviewSubmissions/${encodeURIComponent(args.reviewSubmissionId)}`, {
      data: {
        type: 'reviewSubmissions',
        id: args.reviewSubmissionId,
        attributes: { submitted: true }
      }
    });
  }

  /**
   * Add one version to an existing draft submission, or create a draft submission,
   * then submit it. The item is checked first so retries are safe.
   */
  async submitVersionForReview(args: {
    appId: string;
    versionId: string;
    itemType: ReviewItemType;
    platform?: ReviewPlatform;
  }) {
    validateRequired(args, ['appId', 'versionId', 'itemType']);
    const platform = args.platform ?? 'IOS';
    const open = await this.listReviewSubmissions({ appId: args.appId, platform, state: 'READY_FOR_REVIEW', limit: 200 });
    let reviewSubmissionId = open.data[0]?.id;
    if (!reviewSubmissionId) {
      const created = await this.createReviewSubmission({ appId: args.appId, platform });
      reviewSubmissionId = created.data.id;
    }

    const items = await this.listReviewSubmissionItems({ reviewSubmissionId, limit: 200 });
    const alreadyAdded = items.data.some((item) => item.relationships?.[args.itemType]?.data?.id === args.versionId);
    if (!alreadyAdded) {
      await this.addReviewSubmissionItem({
        reviewSubmissionId,
        itemType: args.itemType,
        itemId: args.versionId
      });
    }

    const submitted = await this.submitReviewSubmission({ reviewSubmissionId });
    return {
      reviewSubmissionId,
      state: submitted.data.attributes?.state,
      submittedDate: submitted.data.attributes?.submittedDate,
      itemType: args.itemType,
      versionId: args.versionId
    };
  }
}
