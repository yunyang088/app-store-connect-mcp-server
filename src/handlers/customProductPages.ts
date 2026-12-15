import { AppStoreConnectClient } from '../services/index.js';
import { JsonApiListResponse, JsonApiSingleResponse } from '../types/index.js';
import { ArgumentError, fetchAllPages, sanitizeLimit, validateRequired } from '../utils/index.js';

const endpoint = (type: string, id: string) => `/${type}/${encodeURIComponent(id)}`;
const ref = (type: string, id: string) => ({ data: { type, id } });

export const CUSTOM_PRODUCT_PAGE_VERSION_STATES = [
  'PREPARE_FOR_SUBMISSION', 'READY_FOR_REVIEW', 'WAITING_FOR_REVIEW',
  'IN_REVIEW', 'ACCEPTED', 'APPROVED', 'REPLACED_WITH_NEW_VERSION', 'REJECTED'
] as const;

export class CustomProductPageHandlers {
  constructor(private client: AppStoreConnectClient) {}

  private async all(url: string, params: Record<string, unknown> = {}) {
    return fetchAllPages<JsonApiListResponse>(this.client, url, { limit: 200, ...params });
  }

  async listCustomProductPages(args: { appId: string; limit?: number }) {
    validateRequired(args, ['appId']);
    return this.client.get<JsonApiListResponse>(
      `/apps/${encodeURIComponent(args.appId)}/appCustomProductPages`,
      { limit: sanitizeLimit(args.limit) }
    );
  }

  async getCustomProductPage(args: { customProductPageId: string }) {
    validateRequired(args, ['customProductPageId']);
    return this.client.get<JsonApiSingleResponse>(endpoint('appCustomProductPages', args.customProductPageId));
  }

  async createCustomProductPage(args: {
    appId: string;
    name: string;
    locale: string;
    promotionalText?: string | null;
    deepLink?: string | null;
    appStoreVersionTemplateId?: string;
    customProductPageTemplateId?: string;
  }) {
    validateRequired(args, ['appId', 'name', 'locale']);
    if (!args.appStoreVersionTemplateId && !args.customProductPageTemplateId) {
      throw new ArgumentError('Provide appStoreVersionTemplateId or customProductPageTemplateId to create a custom product page from an existing product page');
    }
    const versionId = '${new-appCustomProductPageVersion-id}';
    const localizationId = '${new-appCustomProductPageLocalization-id}';
    const relationships: Record<string, unknown> = {
      app: ref('apps', args.appId),
      appCustomProductPageLocalizations: {
        data: [{ type: 'appCustomProductPageLocalizations', id: localizationId }]
      },
      appCustomProductPageVersions: { data: [{ type: 'appCustomProductPageVersions', id: versionId }] }
    };
    if (args.appStoreVersionTemplateId) relationships.appStoreVersionTemplate = ref('appStoreVersions', args.appStoreVersionTemplateId);
    if (args.customProductPageTemplateId) relationships.customProductPageTemplate = ref('appCustomProductPages', args.customProductPageTemplateId);
    return this.client.post<JsonApiSingleResponse>('/appCustomProductPages', {
      data: {
        type: 'appCustomProductPages',
        attributes: { name: args.name },
        relationships
      },
      included: [
        {
          type: 'appCustomProductPageVersions',
          id: versionId,
          ...(args.deepLink !== undefined && { attributes: { deepLink: args.deepLink } }),
          relationships: {
            // Apple requires this empty relationship object for the inline version
            // to be accepted during custom product page creation.
            appCustomProductPage: {},
            appCustomProductPageLocalizations: {
              data: [{ type: 'appCustomProductPageLocalizations', id: localizationId }]
            }
          }
        },
        {
          type: 'appCustomProductPageLocalizations',
          id: localizationId,
          attributes: {
            locale: args.locale,
            ...(args.promotionalText !== undefined && { promotionalText: args.promotionalText })
          },
          relationships: {
            appCustomProductPageVersion: ref('appCustomProductPageVersions', versionId)
          }
        }
      ]
    });
  }

  async updateCustomProductPage(args: { customProductPageId: string; name?: string | null; visible?: boolean | null }) {
    validateRequired(args, ['customProductPageId']);
    const attributes = Object.fromEntries(
      Object.entries({ name: args.name, visible: args.visible }).filter(([, value]) => value !== undefined)
    );
    if (!Object.keys(attributes).length) throw new ArgumentError('Provide name or visible to update');
    return this.client.patch<JsonApiSingleResponse>(endpoint('appCustomProductPages', args.customProductPageId), {
      data: { type: 'appCustomProductPages', id: args.customProductPageId, attributes }
    });
  }

  async deleteCustomProductPage(args: { customProductPageId: string }) {
    validateRequired(args, ['customProductPageId']);
    await this.client.delete(endpoint('appCustomProductPages', args.customProductPageId));
    return { success: true, customProductPageId: args.customProductPageId };
  }

  async listCustomProductPageVersions(args: { customProductPageId: string; state?: string; limit?: number }) {
    validateRequired(args, ['customProductPageId']);
    return this.client.get<JsonApiListResponse>(
      `/appCustomProductPages/${encodeURIComponent(args.customProductPageId)}/appCustomProductPageVersions`,
      {
        limit: sanitizeLimit(args.limit),
        ...(args.state && { 'filter[state]': args.state }),
        include: 'appCustomProductPageLocalizations'
      }
    );
  }

  async getCustomProductPageVersion(args: { customProductPageVersionId: string }) {
    validateRequired(args, ['customProductPageVersionId']);
    return this.client.get<JsonApiSingleResponse>(endpoint('appCustomProductPageVersions', args.customProductPageVersionId));
  }

  async createCustomProductPageVersion(args: { customProductPageId: string; deepLink?: string | null }) {
    validateRequired(args, ['customProductPageId']);
    return this.client.post<JsonApiSingleResponse>('/appCustomProductPageVersions', {
      data: {
        type: 'appCustomProductPageVersions',
        ...(args.deepLink !== undefined && { attributes: { deepLink: args.deepLink } }),
        relationships: { appCustomProductPage: ref('appCustomProductPages', args.customProductPageId) }
      }
    });
  }

  async updateCustomProductPageVersion(args: { customProductPageVersionId: string; deepLink?: string | null }) {
    validateRequired(args, ['customProductPageVersionId']);
    if (args.deepLink === undefined) throw new ArgumentError('deepLink is required to update a custom product page version');
    return this.client.patch<JsonApiSingleResponse>(
      endpoint('appCustomProductPageVersions', args.customProductPageVersionId),
      {
        data: {
          type: 'appCustomProductPageVersions',
          id: args.customProductPageVersionId,
          attributes: { deepLink: args.deepLink }
        }
      }
    );
  }

  async listCustomProductPageLocalizations(args: { customProductPageVersionId: string; limit?: number }) {
    validateRequired(args, ['customProductPageVersionId']);
    return this.all(
      `/appCustomProductPageVersions/${encodeURIComponent(args.customProductPageVersionId)}/appCustomProductPageLocalizations`,
      { limit: sanitizeLimit(args.limit) }
    );
  }

  async getCustomProductPageLocalization(args: { customProductPageLocalizationId: string }) {
    validateRequired(args, ['customProductPageLocalizationId']);
    return this.client.get<JsonApiSingleResponse>(
      endpoint('appCustomProductPageLocalizations', args.customProductPageLocalizationId)
    );
  }

  async createCustomProductPageLocalization(args: {
    customProductPageVersionId: string;
    locale: string;
    promotionalText?: string | null;
  }) {
    validateRequired(args, ['customProductPageVersionId', 'locale']);
    return this.client.post<JsonApiSingleResponse>('/appCustomProductPageLocalizations', {
      data: {
        type: 'appCustomProductPageLocalizations',
        attributes: {
          locale: args.locale,
          ...(args.promotionalText !== undefined && { promotionalText: args.promotionalText })
        },
        relationships: {
          appCustomProductPageVersion: ref('appCustomProductPageVersions', args.customProductPageVersionId)
        }
      }
    });
  }

  async updateCustomProductPageLocalization(args: {
    customProductPageLocalizationId: string;
    promotionalText?: string | null;
  }) {
    validateRequired(args, ['customProductPageLocalizationId']);
    if (args.promotionalText === undefined) throw new ArgumentError('promotionalText is required to update a localization');
    return this.client.patch<JsonApiSingleResponse>(
      endpoint('appCustomProductPageLocalizations', args.customProductPageLocalizationId),
      {
        data: {
          type: 'appCustomProductPageLocalizations',
          id: args.customProductPageLocalizationId,
          attributes: { promotionalText: args.promotionalText }
        }
      }
    );
  }

  async deleteCustomProductPageLocalization(args: { customProductPageLocalizationId: string }) {
    validateRequired(args, ['customProductPageLocalizationId']);
    await this.client.delete(endpoint('appCustomProductPageLocalizations', args.customProductPageLocalizationId));
    return { success: true, customProductPageLocalizationId: args.customProductPageLocalizationId };
  }

  async listCustomProductPagePlacements(args: { customProductPageLocalizationId: string; limit?: number }) {
    validateRequired(args, ['customProductPageLocalizationId']);
    return this.all(
      `/appCustomProductPageLocalizations/${encodeURIComponent(args.customProductPageLocalizationId)}/placements`,
      { limit: sanitizeLimit(args.limit) }
    );
  }

  async listCustomProductPageSearchKeywords(args: { customProductPageLocalizationId: string; limit?: number }) {
    validateRequired(args, ['customProductPageLocalizationId']);
    return this.all(
      `/appCustomProductPageLocalizations/${encodeURIComponent(args.customProductPageLocalizationId)}/searchKeywords`,
      { limit: sanitizeLimit(args.limit) }
    );
  }

  async setCustomProductPageSearchKeywords(args: { customProductPageLocalizationId: string; keywordIds: string[] }) {
    validateRequired(args, ['customProductPageLocalizationId', 'keywordIds']);
    if (!Array.isArray(args.keywordIds)) throw new ArgumentError('keywordIds must be an array');
    await this.client.post(
      `/appCustomProductPageLocalizations/${encodeURIComponent(args.customProductPageLocalizationId)}/relationships/searchKeywords`,
      { data: args.keywordIds.map(id => ({ type: 'appKeywords', id })) }
    );
    return { customProductPageLocalizationId: args.customProductPageLocalizationId, keywordIds: args.keywordIds };
  }

  async removeCustomProductPageSearchKeywords(args: { customProductPageLocalizationId: string; keywordIds: string[] }) {
    validateRequired(args, ['customProductPageLocalizationId', 'keywordIds']);
    if (!Array.isArray(args.keywordIds)) throw new ArgumentError('keywordIds must be an array');
    await this.client.delete(
      `/appCustomProductPageLocalizations/${encodeURIComponent(args.customProductPageLocalizationId)}/relationships/searchKeywords`,
      { data: args.keywordIds.map(id => ({ type: 'appKeywords', id })) }
    );
    return { customProductPageLocalizationId: args.customProductPageLocalizationId, keywordIds: args.keywordIds };
  }
}
