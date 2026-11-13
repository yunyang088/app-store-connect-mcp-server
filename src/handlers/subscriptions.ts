import axios from 'axios';
import { readFile } from 'fs/promises';
import { createHash } from 'crypto';
import path from 'path';
import { AppStoreConnectClient, API_V2_BASE } from '../services/index.js';
import { ReviewSubmissionHandlers } from './reviewSubmissions.js';
import type { JsonApiListResponse, JsonApiSingleResponse, UploadOperation } from '../types/index.js';
import {
  SUBSCRIPTION_PERIODS, SUBSCRIPTION_PLAN_TYPES, SUBSCRIPTION_OFFER_MODES,
  SUBSCRIPTION_OFFER_DURATIONS, SUBSCRIPTION_STATES, SUBSCRIPTION_VERSION_STATES,
  type SubscriptionAttributes, type SubscriptionPlanType, type SubscriptionOfferAttributes,
  type SubscriptionOfferPrice
} from '../types/subscriptions.js';
import { validateRequired, validateEnum, sanitizeLimit, resolveTerritoryIds, uploadChunks, sleep } from '../utils/index.js';

const ref = (type: string, id: string) => ({ data: { type, id } });
const endpoint = (type: string, id: string) => `/${type}/${encodeURIComponent(id)}`;
const attributes = (args: object, fields: string[]) => Object.fromEntries(
  Object.entries(args).filter(([key, value]) => fields.includes(key) && value !== undefined)
);

function requireChanges(value: object): void {
  if (!Object.keys(value).length) throw new Error('Provide at least one field to update');
}

function positiveInteger(value: number, field: string): void {
  if (!Number.isInteger(value) || value < 1) throw new Error(`${field} must be a positive integer`);
}

function date(value: string | null | undefined, field: string): void {
  if (value === undefined || value === null) return;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || !Number.isFinite(Date.parse(value)) || new Date(value).toISOString().slice(0, 10) !== value) {
    throw new Error(`${field} must be a valid YYYY-MM-DD date`);
  }
}

export class SubscriptionHandlers {
  private reviewSubmissions: ReviewSubmissionHandlers;

  constructor(private client: AppStoreConnectClient) {
    this.reviewSubmissions = new ReviewSubmissionHandlers(client);
  }

  private async all(url: string, params: Record<string, unknown> = {}): Promise<JsonApiListResponse> {
    const result = await this.client.get<JsonApiListResponse>(url, { limit: 200, ...params });
    let next = result.links?.next;
    // Prices and territory sets must never use a silently truncated response.
    for (let page = 1; next; page++) {
      if (page >= 100) throw new Error('Subscription pagination exceeded 100 pages; narrow the filters');
      const nextUrl = new URL(next, 'https://api.appstoreconnect.apple.com');
      if (nextUrl.origin !== 'https://api.appstoreconnect.apple.com' || nextUrl.username || nextUrl.password) {
        throw new Error('Unexpected subscription pagination origin');
      }
      const response = await this.client.get<JsonApiListResponse>(nextUrl.href);
      result.data.push(...response.data);
      if (response.included) result.included = [...(result.included ?? []), ...response.included];
      next = response.links?.next;
    }
    if (result.links) result.links.next = undefined;
    return result;
  }

  private create(type: string, values: object, relationships: object, included?: object[], url = `/${type}`) {
    return this.client.post<JsonApiSingleResponse>(url, {
      data: { type, ...(Object.keys(values).length ? { attributes: values } : {}), relationships },
      ...(included ? { included } : {})
    });
  }

  private update(type: string, id: string, values: object, url = endpoint(type, id)) {
    requireChanges(values);
    return this.client.patch<JsonApiSingleResponse>(url, { data: { type, id, attributes: values } });
  }

  private async remove(type: string, id: string, url = endpoint(type, id)) {
    await this.client.delete(url);
    return { success: true, id };
  }

  async listSubscriptionGroups(args: { appId: string; referenceName?: string; limit?: number }) {
    validateRequired(args, ['appId']);
    return this.client.get<JsonApiListResponse>(`${endpoint('apps', args.appId)}/subscriptionGroups`, {
      limit: sanitizeLimit(args.limit),
      ...(args.referenceName ? { 'filter[referenceName]': args.referenceName } : {})
    });
  }

  async getSubscriptionGroup(args: { subscriptionGroupId: string }) {
    validateRequired(args, ['subscriptionGroupId']);
    return this.client.get<JsonApiSingleResponse>(endpoint('subscriptionGroups', args.subscriptionGroupId));
  }

  async createSubscriptionGroup(args: { appId: string; referenceName: string }) {
    validateRequired(args, ['appId', 'referenceName']);
    return this.create('subscriptionGroups', { referenceName: args.referenceName }, { app: ref('apps', args.appId) });
  }

  async updateSubscriptionGroup(args: { subscriptionGroupId: string; referenceName: string }) {
    validateRequired(args, ['subscriptionGroupId', 'referenceName']);
    return this.update('subscriptionGroups', args.subscriptionGroupId, { referenceName: args.referenceName });
  }

  async deleteSubscriptionGroup(args: { subscriptionGroupId: string }) {
    validateRequired(args, ['subscriptionGroupId']);
    return this.remove('subscriptionGroups', args.subscriptionGroupId);
  }

  async listSubscriptionGroupVersions(args: { subscriptionGroupId: string; state?: string }) {
    validateRequired(args, ['subscriptionGroupId']);
    validateEnum(args.state, SUBSCRIPTION_VERSION_STATES, 'state');
    return this.all(`${endpoint('subscriptionGroups', args.subscriptionGroupId)}/versions`, args.state ? { 'filter[state]': args.state } : {});
  }

  async createSubscriptionGroupVersion(args: { subscriptionGroupId: string }) {
    validateRequired(args, ['subscriptionGroupId']);
    return this.create('subscriptionGroupVersions', {}, { subscriptionGroup: ref('subscriptionGroups', args.subscriptionGroupId) });
  }

  async listSubscriptionGroupLocalizations(args: { subscriptionGroupVersionId: string }) {
    validateRequired(args, ['subscriptionGroupVersionId']);
    return this.all(`${endpoint('subscriptionGroupVersions', args.subscriptionGroupVersionId)}/localizations`);
  }

  async createSubscriptionGroupLocalization(args: { subscriptionGroupVersionId: string; locale: string; name: string; customAppName?: string | null }) {
    validateRequired(args, ['subscriptionGroupVersionId', 'locale', 'name']);
    return this.create('subscriptionGroupLocalizations', attributes(args, ['locale', 'name', 'customAppName']), {
      version: ref('subscriptionGroupVersions', args.subscriptionGroupVersionId)
    }, undefined, `${API_V2_BASE}/subscriptionGroupLocalizations`);
  }

  async updateSubscriptionGroupLocalization(args: { localizationId: string; name?: string; customAppName?: string | null }) {
    validateRequired(args, ['localizationId']);
    return this.update('subscriptionGroupLocalizations', args.localizationId, attributes(args, ['name', 'customAppName']), `${API_V2_BASE}${endpoint('subscriptionGroupLocalizations', args.localizationId)}`);
  }

  async deleteSubscriptionGroupLocalization(args: { localizationId: string }) {
    validateRequired(args, ['localizationId']);
    return this.remove('subscriptionGroupLocalizations', args.localizationId, `${API_V2_BASE}${endpoint('subscriptionGroupLocalizations', args.localizationId)}`);
  }

  async listSubscriptions(args: { subscriptionGroupId: string; productId?: string; name?: string; state?: string; limit?: number }) {
    validateRequired(args, ['subscriptionGroupId']);
    validateEnum(args.state, SUBSCRIPTION_STATES, 'state');
    return this.client.get<JsonApiListResponse>(`${endpoint('subscriptionGroups', args.subscriptionGroupId)}/subscriptions`, {
      limit: sanitizeLimit(args.limit),
      ...Object.fromEntries(['productId', 'name', 'state'].filter(k => args[k as keyof typeof args]).map(k => [`filter[${k}]`, args[k as keyof typeof args]]))
    });
  }

  async getSubscription(args: { subscriptionId: string }) {
    validateRequired(args, ['subscriptionId']);
    return this.client.get<JsonApiSingleResponse>(endpoint('subscriptions', args.subscriptionId));
  }

  private subscriptionAttributes(args: SubscriptionAttributes) {
    validateEnum(args.subscriptionPeriod, SUBSCRIPTION_PERIODS, 'subscriptionPeriod');
    if (args.groupLevel !== undefined) positiveInteger(args.groupLevel, 'groupLevel');
    if (args.familySharable !== undefined && typeof args.familySharable !== 'boolean') throw new Error('familySharable must be a boolean');
    return attributes(args, ['name', 'subscriptionPeriod', 'reviewNote', 'familySharable', 'groupLevel']);
  }

  async createSubscription(args: SubscriptionAttributes & { subscriptionGroupId: string; name: string; productId: string }) {
    validateRequired(args, ['subscriptionGroupId', 'name', 'productId']);
    return this.create('subscriptions', { ...this.subscriptionAttributes(args), productId: args.productId }, { group: ref('subscriptionGroups', args.subscriptionGroupId) });
  }

  async updateSubscription(args: SubscriptionAttributes & { subscriptionId: string }) {
    validateRequired(args, ['subscriptionId']);
    return this.update('subscriptions', args.subscriptionId, this.subscriptionAttributes(args));
  }

  async deleteSubscription(args: { subscriptionId: string }) {
    validateRequired(args, ['subscriptionId']);
    return this.remove('subscriptions', args.subscriptionId);
  }

  async listSubscriptionVersions(args: { subscriptionId: string; state?: string }) {
    validateRequired(args, ['subscriptionId']);
    validateEnum(args.state, SUBSCRIPTION_VERSION_STATES, 'state');
    return this.all(`${endpoint('subscriptions', args.subscriptionId)}/versions`, args.state ? { 'filter[state]': args.state } : {});
  }

  async createSubscriptionVersion(args: { subscriptionId: string }) {
    validateRequired(args, ['subscriptionId']);
    return this.create('subscriptionVersions', {}, { subscription: ref('subscriptions', args.subscriptionId) });
  }

  async listSubscriptionLocalizations(args: { subscriptionVersionId: string }) {
    validateRequired(args, ['subscriptionVersionId']);
    return this.all(`${endpoint('subscriptionVersions', args.subscriptionVersionId)}/localizations`);
  }

  async createSubscriptionLocalization(args: { subscriptionVersionId: string; locale: string; name: string; description?: string | null }) {
    validateRequired(args, ['subscriptionVersionId', 'locale', 'name']);
    return this.create('subscriptionLocalizations', attributes(args, ['locale', 'name', 'description']), {
      version: ref('subscriptionVersions', args.subscriptionVersionId)
    }, undefined, `${API_V2_BASE}/subscriptionLocalizations`);
  }

  async updateSubscriptionLocalization(args: { localizationId: string; name?: string; description?: string | null }) {
    validateRequired(args, ['localizationId']);
    return this.update('subscriptionLocalizations', args.localizationId, attributes(args, ['name', 'description']), `${API_V2_BASE}${endpoint('subscriptionLocalizations', args.localizationId)}`);
  }

  async deleteSubscriptionLocalization(args: { localizationId: string }) {
    validateRequired(args, ['localizationId']);
    return this.remove('subscriptionLocalizations', args.localizationId, `${API_V2_BASE}${endpoint('subscriptionLocalizations', args.localizationId)}`);
  }

  async listSubscriptionPricePoints(args: { subscriptionId: string; territory: string; customerPrice?: string; planType?: SubscriptionPlanType }) {
    validateRequired(args, ['subscriptionId', 'territory']);
    validateEnum(args.planType, SUBSCRIPTION_PLAN_TYPES, 'planType');
    if (args.customerPrice !== undefined && (!/^\d+(?:\.\d+)?$/.test(args.customerPrice) || !Number.isFinite(Number(args.customerPrice)))) throw new Error('customerPrice must be a non-negative decimal string');
    const result = await this.all(`${endpoint('subscriptions', args.subscriptionId)}/pricePoints`, {
      'filter[territory]': args.territory, include: 'territory', limit: 8000,
      ...(args.planType ? { 'filter[planType]': args.planType } : {})
    });
    if (args.customerPrice !== undefined) result.data = result.data.filter(p => Number(p.attributes?.customerPrice) === Number(args.customerPrice));
    return result;
  }

  async listSubscriptionPriceEqualizations(args: { pricePointId: string; territory?: string; planType?: SubscriptionPlanType; upfrontPricePointId?: string }) {
    validateRequired(args, ['pricePointId']);
    validateEnum(args.planType, SUBSCRIPTION_PLAN_TYPES, 'planType');
    if (Boolean(args.planType) !== Boolean(args.upfrontPricePointId)) throw new Error('Provide planType and upfrontPricePointId together for adjusted equalizations');
    return this.all(`${endpoint('subscriptionPricePoints', args.pricePointId)}/${args.planType ? 'adjustedEqualizations' : 'equalizations'}`, {
      include: 'territory', limit: 8000,
      ...(args.territory ? { 'filter[territory]': args.territory } : {}),
      ...(args.planType ? { 'filter[planType]': args.planType, 'filter[upfrontPricePointId]': args.upfrontPricePointId } : {})
    });
  }

  async listSubscriptionPrices(args: { subscriptionId: string; territory?: string; planType?: SubscriptionPlanType }) {
    validateRequired(args, ['subscriptionId']);
    validateEnum(args.planType, SUBSCRIPTION_PLAN_TYPES, 'planType');
    return this.all(`${endpoint('subscriptions', args.subscriptionId)}/prices`, {
      include: 'subscriptionPricePoint,territory',
      ...(args.territory ? { 'filter[territory]': args.territory } : {}),
      ...(args.planType ? { 'filter[planType]': args.planType } : {})
    });
  }

  private async checkPricePoint(pricePointId: string, territoryId: string): Promise<void> {
    const point = await this.client.get<JsonApiSingleResponse>(endpoint('subscriptionPricePoints', pricePointId));
    if (point.data.relationships?.territory?.data?.id !== territoryId) throw new Error('The subscription price point does not match the selected territory');
  }

  async setSubscriptionPrice(args: { subscriptionId: string; pricePointId: string; territoryId: string; startDate?: string | null; preserveCurrentPrice?: boolean; planType?: SubscriptionPlanType }) {
    validateRequired(args, ['subscriptionId', 'pricePointId', 'territoryId']);
    date(args.startDate, 'startDate');
    validateEnum(args.planType, SUBSCRIPTION_PLAN_TYPES, 'planType');
    if (args.preserveCurrentPrice !== undefined && typeof args.preserveCurrentPrice !== 'boolean') throw new Error('preserveCurrentPrice must be a boolean');
    await this.checkPricePoint(args.pricePointId, args.territoryId);
    return this.create('subscriptionPrices', { startDate: args.startDate ?? null, ...attributes(args, ['preserveCurrentPrice', 'planType']) }, {
      subscription: ref('subscriptions', args.subscriptionId),
      territory: ref('territories', args.territoryId),
      subscriptionPricePoint: ref('subscriptionPricePoints', args.pricePointId)
    });
  }

  async deleteSubscriptionPrice(args: { subscriptionPriceId: string }) {
    validateRequired(args, ['subscriptionPriceId']);
    return this.remove('subscriptionPrices', args.subscriptionPriceId);
  }

  async getSubscriptionAvailability(args: { subscriptionId: string }) {
    validateRequired(args, ['subscriptionId']);
    const result = await this.all(`${endpoint('subscriptions', args.subscriptionId)}/planAvailabilities`);
    for (const plan of result.data) {
      const territories = await this.all(`${endpoint('subscriptionPlanAvailabilities', plan.id)}/availableTerritories`);
      plan.relationships = { ...plan.relationships, availableTerritories: { data: territories.data.map(t => ({ type: 'territories', id: t.id })) } };
    }
    return result;
  }

  async setSubscriptionAvailability(args: { subscriptionId: string; planType: SubscriptionPlanType; availableInNewTerritories: boolean; territoryIds?: string[]; excludeTerritoryIds?: string[] }) {
    validateRequired(args, ['subscriptionId', 'planType']);
    validateEnum(args.planType, SUBSCRIPTION_PLAN_TYPES, 'planType');
    if (typeof args.availableInNewTerritories !== 'boolean') throw new Error('availableInNewTerritories must be a boolean');
    const ids = [...new Set(await resolveTerritoryIds(this.client, args.territoryIds, args.excludeTerritoryIds))];
    const existing = await this.all(`${endpoint('subscriptions', args.subscriptionId)}/planAvailabilities`);
    const matches = existing.data.filter(p => p.attributes?.planType === args.planType);
    if (matches.length > 1) throw new Error('More than one availability matches the plan type; inspect the current configuration');
    const territories = { data: ids.map(id => ({ type: 'territories', id })) };
    if (matches.length) return this.client.patch<JsonApiSingleResponse>(endpoint('subscriptionPlanAvailabilities', matches[0].id), {
      data: { type: 'subscriptionPlanAvailabilities', id: matches[0].id, attributes: { availableInNewTerritories: args.availableInNewTerritories }, relationships: { availableTerritories: territories } }
    });
    return this.create('subscriptionPlanAvailabilities', { planType: args.planType, availableInNewTerritories: args.availableInNewTerritories }, {
      subscription: ref('subscriptions', args.subscriptionId), availableTerritories: territories
    });
  }

  private offerAttributes(args: SubscriptionOfferAttributes) {
    validateRequired(args, ['duration', 'offerMode', 'numberOfPeriods']);
    validateEnum(args.duration, SUBSCRIPTION_OFFER_DURATIONS, 'duration');
    validateEnum(args.offerMode, SUBSCRIPTION_OFFER_MODES, 'offerMode');
    validateEnum(args.targetSubscriptionPlanType, SUBSCRIPTION_PLAN_TYPES, 'targetSubscriptionPlanType');
    positiveInteger(args.numberOfPeriods, 'numberOfPeriods');
    return attributes(args, ['duration', 'offerMode', 'numberOfPeriods', 'targetSubscriptionPlanType']);
  }

  async listSubscriptionIntroductoryOffers(args: { subscriptionId: string; territory?: string }) {
    validateRequired(args, ['subscriptionId']);
    return this.all(`${endpoint('subscriptions', args.subscriptionId)}/introductoryOffers`, { include: 'territory,subscriptionPricePoint', ...(args.territory ? { 'filter[territory]': args.territory } : {}) });
  }

  async createSubscriptionIntroductoryOffer(args: SubscriptionOfferAttributes & { subscriptionId: string; territoryId: string; pricePointId?: string; startDate?: string | null; endDate?: string | null }) {
    validateRequired(args, ['subscriptionId', 'territoryId']);
    const values = this.offerAttributes(args);
    date(args.startDate, 'startDate'); date(args.endDate, 'endDate');
    if (args.startDate && args.endDate && args.endDate < args.startDate) throw new Error('endDate cannot be before startDate');
    if (args.offerMode !== 'FREE_TRIAL' && !args.pricePointId) throw new Error('Paid introductory offers require pricePointId');
    if (args.pricePointId) await this.checkPricePoint(args.pricePointId, args.territoryId);
    return this.create('subscriptionIntroductoryOffers', { ...values, ...attributes(args, ['startDate', 'endDate']) }, {
      subscription: ref('subscriptions', args.subscriptionId), territory: ref('territories', args.territoryId),
      ...(args.pricePointId ? { subscriptionPricePoint: ref('subscriptionPricePoints', args.pricePointId) } : {})
    });
  }

  async updateSubscriptionIntroductoryOffer(args: { introductoryOfferId: string; endDate: string | null }) {
    validateRequired(args, ['introductoryOfferId']);
    if (args.endDate === undefined) throw new Error('endDate is required; use null to clear it');
    date(args.endDate, 'endDate');
    return this.update('subscriptionIntroductoryOffers', args.introductoryOfferId, { endDate: args.endDate });
  }

  async deleteSubscriptionIntroductoryOffer(args: { introductoryOfferId: string }) {
    validateRequired(args, ['introductoryOfferId']);
    return this.remove('subscriptionIntroductoryOffers', args.introductoryOfferId);
  }

  async listSubscriptionPromotionalOffers(args: { subscriptionId: string }) {
    validateRequired(args, ['subscriptionId']);
    return this.all(`${endpoint('subscriptions', args.subscriptionId)}/promotionalOffers`);
  }

  async getSubscriptionPromotionalOffer(args: { promotionalOfferId: string }) {
    validateRequired(args, ['promotionalOfferId']);
    return this.client.get<JsonApiSingleResponse>(endpoint('subscriptionPromotionalOffers', args.promotionalOfferId));
  }

  async listSubscriptionPromotionalOfferPrices(args: { promotionalOfferId: string }) {
    validateRequired(args, ['promotionalOfferId']);
    return this.all(`${endpoint('subscriptionPromotionalOffers', args.promotionalOfferId)}/prices`, { include: 'territory,subscriptionPricePoint' });
  }

  private async promotionalPrices(prices: SubscriptionOfferPrice[], offerMode: string) {
    if (!Array.isArray(prices) || !prices.length) throw new Error('Provide at least one promotional offer territory price');
    const territories = await resolveTerritoryIds(this.client, prices.map(p => p.territoryId));
    if (new Set(territories).size !== prices.length) throw new Error('Promotional offer territories must be unique');
    // Validate all prices before writing so a bad last entry cannot leave a partial offer.
    for (const price of prices) {
      if (offerMode !== 'FREE_TRIAL' && !price.pricePointId) throw new Error('Paid promotional offers require a pricePointId for every territory');
      if (price.pricePointId) await this.checkPricePoint(price.pricePointId, price.territoryId);
    }
    const included = prices.map((price, i) => ({
      type: 'subscriptionPromotionalOfferPrices', id: `\u0024{offer-price-${i}}`,
      relationships: { territory: ref('territories', price.territoryId), ...(price.pricePointId ? { subscriptionPricePoint: ref('subscriptionPricePoints', price.pricePointId) } : {}) }
    }));
    return { included, relationship: { data: included.map(({ type, id }) => ({ type, id })) } };
  }

  async createSubscriptionPromotionalOffer(args: SubscriptionOfferAttributes & { subscriptionId: string; name: string; offerCode: string; prices: SubscriptionOfferPrice[] }) {
    validateRequired(args, ['subscriptionId', 'name', 'offerCode']);
    const values = this.offerAttributes(args);
    const prices = await this.promotionalPrices(args.prices, args.offerMode);
    return this.create('subscriptionPromotionalOffers', { ...values, name: args.name, offerCode: args.offerCode }, {
      subscription: ref('subscriptions', args.subscriptionId), prices: prices.relationship
    }, prices.included);
  }

  async updateSubscriptionPromotionalOffer(args: { promotionalOfferId: string; prices: SubscriptionOfferPrice[] }) {
    validateRequired(args, ['promotionalOfferId']);
    const offer = await this.getSubscriptionPromotionalOffer(args);
    const prices = await this.promotionalPrices(args.prices, String(offer.data.attributes?.offerMode));
    return this.client.patch<JsonApiSingleResponse>(endpoint('subscriptionPromotionalOffers', args.promotionalOfferId), {
      data: { type: 'subscriptionPromotionalOffers', id: args.promotionalOfferId, relationships: { prices: prices.relationship } }, included: prices.included
    });
  }

  async deleteSubscriptionPromotionalOffer(args: { promotionalOfferId: string }) {
    validateRequired(args, ['promotionalOfferId']);
    return this.remove('subscriptionPromotionalOffers', args.promotionalOfferId);
  }

  async getSubscriptionReviewScreenshot(args: { subscriptionId: string }) {
    validateRequired(args, ['subscriptionId']);
    return this.client.get<JsonApiSingleResponse>(`${endpoint('subscriptions', args.subscriptionId)}/appStoreReviewScreenshot`);
  }

  async uploadSubscriptionReviewScreenshot(args: { subscriptionId: string; filePath: string; replaceExisting?: boolean; waitForProcessing?: boolean }) {
    validateRequired(args, ['subscriptionId', 'filePath']);
    const buffer = await readFile(args.filePath);
    const png = buffer.length >= 8 && buffer.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
    const jpeg = buffer.length >= 3 && buffer[0] === 255 && buffer[1] === 216 && buffer[2] === 255;
    if (!png && !jpeg) throw new Error('The review screenshot must be a PNG or JPEG file');
    let deletedId: string | undefined;
    if (args.replaceExisting) {
      const existing = await this.getSubscriptionReviewScreenshot(args).catch(error => {
        if (axios.isAxiosError(error) && error.response?.status === 404) return { data: null };
        throw error;
      });
      if (existing.data?.id) {
        await this.remove('subscriptionAppStoreReviewScreenshots', existing.data.id);
        deletedId = existing.data.id;
      }
    }
    try {
      const created = await this.create('subscriptionAppStoreReviewScreenshots', { fileName: path.basename(args.filePath), fileSize: buffer.length }, { subscription: ref('subscriptions', args.subscriptionId) });
      await uploadChunks((created.data.attributes?.uploadOperations ?? []) as UploadOperation[], buffer);
      let result = await this.update('subscriptionAppStoreReviewScreenshots', created.data.id, { uploaded: true, sourceFileChecksum: createHash('md5').update(buffer).digest('hex') });
      if (args.waitForProcessing !== false) {
        for (let attempt = 0; attempt < 15 && ['AWAITING_UPLOAD', 'UPLOAD_COMPLETE'].includes(result.data.attributes?.assetDeliveryState?.state); attempt++) {
          await sleep(2000);
          result = await this.client.get<JsonApiSingleResponse>(endpoint('subscriptionAppStoreReviewScreenshots', created.data.id));
        }
      }
      return result;
    } catch (error) {
      if (deletedId) throw new Error(`Previous review screenshot ${deletedId} was deleted and replacement failed. The subscription may have no review screenshot. Inspect it before retrying.`, { cause: error });
      throw error;
    }
  }

  async deleteSubscriptionReviewScreenshot(args: { screenshotId: string }) {
    validateRequired(args, ['screenshotId']);
    return this.remove('subscriptionAppStoreReviewScreenshots', args.screenshotId);
  }

  async getSubscriptionGracePeriod(args: { appId: string }) {
    validateRequired(args, ['appId']);
    return this.client.get<JsonApiSingleResponse>(`${endpoint('apps', args.appId)}/subscriptionGracePeriod`);
  }

  async updateSubscriptionGracePeriod(args: { gracePeriodId: string; optIn?: boolean; sandboxOptIn?: boolean; duration?: string; renewalType?: string }) {
    validateRequired(args, ['gracePeriodId']);
    validateEnum(args.duration, ['THREE_DAYS', 'SIXTEEN_DAYS', 'TWENTY_EIGHT_DAYS'], 'duration');
    validateEnum(args.renewalType, ['ALL_RENEWALS', 'PAID_TO_PAID_ONLY'], 'renewalType');
    for (const field of ['optIn', 'sandboxOptIn'] as const) if (args[field] !== undefined && typeof args[field] !== 'boolean') throw new Error(`${field} must be a boolean`);
    return this.update('subscriptionGracePeriods', args.gracePeriodId, attributes(args, ['optIn', 'sandboxOptIn', 'duration', 'renewalType']));
  }

  private async resolveSubscriptionAppId(subscriptionId: string): Promise<string> {
    const subscription = await this.client.get<JsonApiSingleResponse>(endpoint('subscriptions', subscriptionId), { include: 'group' });
    const groupId = subscription.data.relationships?.group?.data?.id;
    const includedGroup = subscription.included?.find(resource => resource.type === 'subscriptionGroups' && resource.id === groupId);
    const includedAppId = includedGroup?.relationships?.app?.data?.id;
    if (includedAppId) return includedAppId;
    if (!groupId) throw new Error('The subscription has no subscription group relationship; pass appId explicitly');
    const group = await this.client.get<JsonApiSingleResponse>(endpoint('subscriptionGroups', groupId));
    const appId = group.data.relationships?.app?.data?.id ?? group.included?.find(resource => resource.type === 'apps')?.id;
    if (!appId) throw new Error('Unable to resolve the app for this subscription; pass appId explicitly');
    return appId;
  }

  private async resolveSubscriptionVersionId(subscriptionId: string): Promise<string> {
    const versions = await this.listSubscriptionVersions({ subscriptionId, state: 'PREPARE_FOR_SUBMISSION' });
    const versionId = versions.data[0]?.id;
    if (!versionId) throw new Error('No PREPARE_FOR_SUBMISSION subscription version exists; create a subscription version first');
    return versionId;
  }

  private async resolveSubscriptionGroupAppId(subscriptionGroupId: string): Promise<string> {
    const group = await this.client.get<JsonApiSingleResponse>(endpoint('subscriptionGroups', subscriptionGroupId));
    const appId = group.data.relationships?.app?.data?.id ?? group.included?.find(resource => resource.type === 'apps')?.id;
    if (!appId) throw new Error('Unable to resolve the app for this subscription group; pass appId explicitly');
    return appId;
  }

  private async resolveSubscriptionGroupVersionId(subscriptionGroupId: string): Promise<string> {
    const versions = await this.listSubscriptionGroupVersions({ subscriptionGroupId, state: 'PREPARE_FOR_SUBMISSION' });
    const versionId = versions.data[0]?.id;
    if (!versionId) throw new Error('No PREPARE_FOR_SUBMISSION subscription group version exists; create a group version first');
    return versionId;
  }

  async submitSubscriptionForReview(args: { subscriptionId: string; appId?: string; subscriptionVersionId?: string; platform?: 'IOS' | 'MAC_OS' | 'TV_OS' | 'VISION_OS' }) {
    validateRequired(args, ['subscriptionId']);
    const appId = args.appId ?? await this.resolveSubscriptionAppId(args.subscriptionId);
    const versionId = args.subscriptionVersionId ?? await this.resolveSubscriptionVersionId(args.subscriptionId);
    return this.reviewSubmissions.submitVersionForReview({ appId, versionId, itemType: 'subscriptionVersion', platform: args.platform });
  }

  async submitSubscriptionGroupForReview(args: { subscriptionGroupId: string; appId?: string; subscriptionGroupVersionId?: string; platform?: 'IOS' | 'MAC_OS' | 'TV_OS' | 'VISION_OS' }) {
    validateRequired(args, ['subscriptionGroupId']);
    const appId = args.appId ?? await this.resolveSubscriptionGroupAppId(args.subscriptionGroupId);
    const versionId = args.subscriptionGroupVersionId ?? await this.resolveSubscriptionGroupVersionId(args.subscriptionGroupId);
    return this.reviewSubmissions.submitVersionForReview({ appId, versionId, itemType: 'subscriptionGroupVersion', platform: args.platform });
  }
}
