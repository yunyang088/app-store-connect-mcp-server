import { AppStoreConnectClient } from '../services/index.js';
import { JsonApiListResponse, JsonApiSingleResponse } from '../types/index.js';
import { ArgumentError, fetchAllPages, sanitizeLimit, validateRequired } from '../utils/index.js';

const endpoint = (type: string, id: string) => `/${type}/${encodeURIComponent(id)}`;
const ref = (type: string, id: string) => ({ data: { type, id } });

export const APP_EVENT_BADGES = ['LIVE_EVENT', 'PREMIERE', 'CHALLENGE', 'COMPETITION', 'NEW_SEASON', 'MAJOR_UPDATE', 'SPECIAL_EVENT'] as const;
export const APP_EVENT_PRIORITIES = ['HIGH', 'NORMAL'] as const;
export const APP_EVENT_PURPOSES = ['APPROPRIATE_FOR_ALL_USERS', 'ATTRACT_NEW_USERS', 'KEEP_ACTIVE_USERS_INFORMED', 'BRING_BACK_LAPSED_USERS'] as const;
export const APP_EVENT_STATES = ['DRAFT', 'READY_FOR_REVIEW', 'WAITING_FOR_REVIEW', 'IN_REVIEW', 'REJECTED', 'ACCEPTED', 'APPROVED', 'PUBLISHED', 'PAST', 'ARCHIVED'] as const;

export interface AppEventTerritorySchedule {
  territories: string[];
  publishStart: string;
  eventStart: string;
  eventEnd: string;
}

export class AppEventHandlers {
  constructor(private client: AppStoreConnectClient) {}

  private async all(url: string, params: Record<string, unknown> = {}) {
    return fetchAllPages<JsonApiListResponse>(this.client, url, { limit: 200, ...params });
  }

  async listAppEvents(args: { appId: string; eventState?: string; limit?: number }) {
    validateRequired(args, ['appId']);
    return this.client.get<JsonApiListResponse>(
      `/apps/${encodeURIComponent(args.appId)}/appEvents`,
      {
        limit: sanitizeLimit(args.limit),
        include: 'localizations',
        ...(args.eventState && { 'filter[eventState]': args.eventState })
      }
    );
  }

  async getAppEvent(args: { appEventId: string }) {
    validateRequired(args, ['appEventId']);
    return this.client.get<JsonApiSingleResponse>(endpoint('appEvents', args.appEventId), {
      include: 'localizations'
    });
  }

  async createAppEvent(args: {
    appId: string;
    referenceName: string;
    badge?: string | null;
    deepLink?: string | null;
    purchaseRequirement?: string | null;
    primaryLocale?: string | null;
    priority?: string | null;
    purpose?: string | null;
    territorySchedules?: AppEventTerritorySchedule[] | null;
  }) {
    validateRequired(args, ['appId', 'referenceName']);
    const attributes = Object.fromEntries(
      Object.entries({
        referenceName: args.referenceName,
        badge: args.badge,
        deepLink: args.deepLink,
        purchaseRequirement: args.purchaseRequirement,
        primaryLocale: args.primaryLocale,
        priority: args.priority,
        purpose: args.purpose,
        territorySchedules: args.territorySchedules
      }).filter(([, value]) => value !== undefined)
    );
    return this.client.post<JsonApiSingleResponse>('/appEvents', {
      data: {
        type: 'appEvents',
        attributes,
        relationships: { app: ref('apps', args.appId) }
      }
    });
  }

  async updateAppEvent(args: {
    appEventId: string;
    referenceName?: string | null;
    badge?: string | null;
    deepLink?: string | null;
    purchaseRequirement?: string | null;
    primaryLocale?: string | null;
    priority?: string | null;
    purpose?: string | null;
    territorySchedules?: AppEventTerritorySchedule[] | null;
  }) {
    validateRequired(args, ['appEventId']);
    const attributes = Object.fromEntries(
      Object.entries({
        referenceName: args.referenceName,
        badge: args.badge,
        deepLink: args.deepLink,
        purchaseRequirement: args.purchaseRequirement,
        primaryLocale: args.primaryLocale,
        priority: args.priority,
        purpose: args.purpose,
        territorySchedules: args.territorySchedules
      }).filter(([, value]) => value !== undefined)
    );
    if (!Object.keys(attributes).length) throw new ArgumentError('Provide at least one event field to update');
    return this.client.patch<JsonApiSingleResponse>(endpoint('appEvents', args.appEventId), {
      data: { type: 'appEvents', id: args.appEventId, attributes }
    });
  }

  async deleteAppEvent(args: { appEventId: string }) {
    validateRequired(args, ['appEventId']);
    await this.client.delete(endpoint('appEvents', args.appEventId));
    return { success: true, appEventId: args.appEventId };
  }

  async listAppEventLocalizations(args: { appEventId: string; limit?: number }) {
    validateRequired(args, ['appEventId']);
    return this.all(`/appEvents/${encodeURIComponent(args.appEventId)}/localizations`, { limit: sanitizeLimit(args.limit) });
  }

  async getAppEventLocalization(args: { appEventLocalizationId: string }) {
    validateRequired(args, ['appEventLocalizationId']);
    return this.client.get<JsonApiSingleResponse>(endpoint('appEventLocalizations', args.appEventLocalizationId));
  }

  async createAppEventLocalization(args: {
    appEventId: string;
    locale: string;
    name?: string | null;
    shortDescription?: string | null;
    longDescription?: string | null;
  }) {
    validateRequired(args, ['appEventId', 'locale']);
    return this.client.post<JsonApiSingleResponse>('/appEventLocalizations', {
      data: {
        type: 'appEventLocalizations',
        attributes: Object.fromEntries(
          Object.entries({
            locale: args.locale,
            name: args.name,
            shortDescription: args.shortDescription,
            longDescription: args.longDescription
          }).filter(([, value]) => value !== undefined)
        ),
        relationships: { appEvent: ref('appEvents', args.appEventId) }
      }
    });
  }

  async updateAppEventLocalization(args: {
    appEventLocalizationId: string;
    name?: string | null;
    shortDescription?: string | null;
    longDescription?: string | null;
  }) {
    validateRequired(args, ['appEventLocalizationId']);
    const attributes = Object.fromEntries(
      Object.entries({
        name: args.name,
        shortDescription: args.shortDescription,
        longDescription: args.longDescription
      }).filter(([, value]) => value !== undefined)
    );
    if (!Object.keys(attributes).length) throw new ArgumentError('Provide at least one localization field to update');
    return this.client.patch<JsonApiSingleResponse>(
      endpoint('appEventLocalizations', args.appEventLocalizationId),
      { data: { type: 'appEventLocalizations', id: args.appEventLocalizationId, attributes } }
    );
  }

  async deleteAppEventLocalization(args: { appEventLocalizationId: string }) {
    validateRequired(args, ['appEventLocalizationId']);
    await this.client.delete(endpoint('appEventLocalizations', args.appEventLocalizationId));
    return { success: true, appEventLocalizationId: args.appEventLocalizationId };
  }

  async listAppEventPlacements(args: { appEventLocalizationId: string; limit?: number }) {
    validateRequired(args, ['appEventLocalizationId']);
    return this.all(
      `/appEventLocalizations/${encodeURIComponent(args.appEventLocalizationId)}/placements`,
      { limit: sanitizeLimit(args.limit) }
    );
  }
}
