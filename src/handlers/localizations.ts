import { AppStoreConnectClient } from '../services/index.js';
import { 
  ListAppStoreVersionLocalizationsResponse, 
  AppStoreVersionLocalizationResponse,
  AppStoreVersionLocalizationUpdateRequest,
  AppStoreVersionLocalizationCreateRequest,
  AppStoreVersionLocalizationField,
  ListAppStoreVersionsResponse,
  AppStoreVersionCreateRequest,
  APP_STORE_REVIEW_TYPES,
  AppStoreReviewType,
  AppStoreVersionResponse,
  ListAppInfosResponse,
  ListAppInfoLocalizationsResponse,
  AppInfoLocalizationResponse,
  AppInfoLocalizationCreateRequest,
  AppInfoLocalizationUpdateRequest,
  AppInfoLocalizationField
} from '../types/index.js';
import { ArgumentError, validateRequired, validateEnum, sanitizeLimit } from '../utils/index.js';

const EDITABLE_APP_INFO_STATES = [
  'PREPARE_FOR_SUBMISSION',
  'READY_FOR_REVIEW',
  'DEVELOPER_REJECTED',
  'REJECTED',
  'METADATA_REJECTED',
  'WAITING_FOR_REVIEW'
];

const READ_ONLY_APP_INFO_STATES = new Set([
  'READY_FOR_DISTRIBUTION',
  'PENDING_DEVELOPER_RELEASE',
  'PROCESSING_FOR_DISTRIBUTION',
  'PENDING_APPLE_RELEASE',
  'ACCEPTED'
]);

// 有新版本在准备时会同时存在两份 app info：线上那份（READY_FOR_DISTRIBUTION）只读，
// 名称/副标题/分类/年龄分级只能改可编辑那份，所以优先取可编辑状态，其次才是任意非 REPLACED
export async function resolveEditableAppInfoId(client: AppStoreConnectClient, appId: string): Promise<string> {
  const infos = await client.get<ListAppInfosResponse>(
    `/apps/${appId}/appInfos`,
    { limit: sanitizeLimit(100) }
  );

  // A REPLACED app info is a dead copy: never fall back to it, or writes
  // silently target the wrong (read-only) app info instead of failing here.
  const info =
    infos.data.find(i => EDITABLE_APP_INFO_STATES.includes(i.attributes.state ?? '')) ||
    infos.data.find(i => !READ_ONLY_APP_INFO_STATES.has(i.attributes.state ?? '') && i.attributes.state !== 'REPLACED');
  if (!info) {
    throw new Error(`No editable app info found for app ${appId}`);
  }

  return info.id;
}

export class LocalizationHandlers {
  constructor(private client: AppStoreConnectClient) {}

  async listAppStoreVersions(args: {
    appId: string;
    limit?: number;
    filter?: {
      platform?: string;
      versionString?: string;
      appStoreState?: string;
    };
  }): Promise<ListAppStoreVersionsResponse> {
    const { appId, limit = 100, filter } = args;
    
    validateRequired(args, ['appId']);
    
    const params: Record<string, any> = {
      limit: sanitizeLimit(limit),
    };
    
    if (filter?.platform) {
      params['filter[platform]'] = filter.platform;
    }
    
    if (filter?.versionString) {
      params['filter[versionString]'] = filter.versionString;
    }
    
    if (filter?.appStoreState) {
      params['filter[appStoreState]'] = filter.appStoreState;
    }
    
    return this.client.get<ListAppStoreVersionsResponse>(
      `/apps/${appId}/appStoreVersions`,
      params
    );
  }

  async listAppStoreVersionLocalizations(args: {
    appStoreVersionId: string;
    limit?: number;
  }): Promise<ListAppStoreVersionLocalizationsResponse> {
    const { appStoreVersionId, limit = 100 } = args;
    
    validateRequired(args, ['appStoreVersionId']);
    
    const params: Record<string, any> = {
      limit: sanitizeLimit(limit),
    };
    
    return this.client.get<ListAppStoreVersionLocalizationsResponse>(
      `/appStoreVersions/${appStoreVersionId}/appStoreVersionLocalizations`,
      params
    );
  }

  async getAppStoreVersionLocalization(args: {
    localizationId: string;
  }): Promise<AppStoreVersionLocalizationResponse> {
    const { localizationId } = args;
    
    validateRequired(args, ['localizationId']);
    
    return this.client.get<AppStoreVersionLocalizationResponse>(
      `/appStoreVersionLocalizations/${localizationId}`
    );
  }

  async createAppStoreVersionLocalization(args: {
    appStoreVersionId: string;
    locale: string;
    description?: string;
    keywords?: string;
    promotionalText?: string;
    supportUrl?: string;
    marketingUrl?: string;
    whatsNew?: string;
  }): Promise<AppStoreVersionLocalizationResponse> {
    const { appStoreVersionId, locale, description, keywords, promotionalText, supportUrl, marketingUrl, whatsNew } = args;
    
    validateRequired(args, ['appStoreVersionId', 'locale']);
    
    const requestData: AppStoreVersionLocalizationCreateRequest = {
      data: {
        type: 'appStoreVersionLocalizations',
        attributes: {
          locale,
          ...(description && { description }),
          ...(keywords && { keywords }),
          ...(promotionalText && { promotionalText }),
          ...(supportUrl && { supportUrl }),
          ...(marketingUrl && { marketingUrl }),
          ...(whatsNew && { whatsNew })
        },
        relationships: {
          appStoreVersion: {
            data: {
              type: 'appStoreVersions',
              id: appStoreVersionId
            }
          }
        }
      }
    };
    
    return this.client.post<AppStoreVersionLocalizationResponse>(
      '/appStoreVersionLocalizations',
      requestData
    );
  }

  async listAppInfoLocalizations(args: {
    appId?: string;
    appInfoId?: string;
    limit?: number;
  }): Promise<ListAppInfoLocalizationsResponse> {
    const { appId, limit = 100 } = args;
    
    let appInfoId = args.appInfoId;
    if (!appInfoId) {
      if (!appId) {
        throw new ArgumentError('Either appInfoId or appId is required');
      }
      appInfoId = await resolveEditableAppInfoId(this.client, appId);
    }
    
    return this.client.get<ListAppInfoLocalizationsResponse>(
      `/appInfos/${appInfoId}/appInfoLocalizations`,
      { limit: sanitizeLimit(limit) }
    );
  }

  async createAppInfoLocalization(args: {
    appInfoId?: string;
    appId?: string;
    locale: string;
    name?: string;
    subtitle?: string;
    privacyPolicyUrl?: string;
    privacyChoicesUrl?: string;
    privacyPolicyText?: string;
  }): Promise<AppInfoLocalizationResponse> {
    const { locale, name, subtitle, privacyPolicyUrl, privacyChoicesUrl, privacyPolicyText } = args;
    
    validateRequired(args, ['locale']);
    
    let appInfoId = args.appInfoId;
    if (!appInfoId) {
      if (!args.appId) {
        throw new ArgumentError('Either appInfoId or appId is required');
      }
      appInfoId = await resolveEditableAppInfoId(this.client, args.appId);
    }
    
    const requestData: AppInfoLocalizationCreateRequest = {
      data: {
        type: 'appInfoLocalizations',
        attributes: {
          locale,
          ...(name && { name }),
          ...(subtitle && { subtitle }),
          ...(privacyPolicyUrl && { privacyPolicyUrl }),
          ...(privacyChoicesUrl && { privacyChoicesUrl }),
          ...(privacyPolicyText && { privacyPolicyText })
        },
        relationships: {
          appInfo: {
            data: {
              type: 'appInfos',
              id: appInfoId
            }
          }
        }
      }
    };
    
    return this.client.post<AppInfoLocalizationResponse>(
      '/appInfoLocalizations',
      requestData
    );
  }

  async updateAppInfoLocalization(args: {
    appInfoLocalizationId?: string;
    appId?: string;
    locale?: string;
    field: AppInfoLocalizationField;
    value: string;
  }): Promise<AppInfoLocalizationResponse> {
    const { field, value } = args;
    
    validateRequired(args, ['field', 'value'], ['value']);

    // A localization ID from the live app info becomes read-only when a new
    // version creates an editable app info copy. Resolve appId + locale against
    // that copy so the MCP path matches the App Store Connect web workflow.
    let appInfoLocalizationId = args.appInfoLocalizationId;
    if (args.appId) {
      if (!args.locale) {
        throw new ArgumentError('locale is required when appId is provided');
      }
      const editableAppInfoId = await resolveEditableAppInfoId(this.client, args.appId);
      const localizations = await this.client.get<ListAppInfoLocalizationsResponse>(
        `/appInfos/${editableAppInfoId}/appInfoLocalizations`,
        { limit: sanitizeLimit(200) }
      );
      appInfoLocalizationId = localizations.data.find(
        localization => localization.attributes.locale === args.locale
      )?.id;
      if (!appInfoLocalizationId) {
        throw new Error(`No ${args.locale} app info localization found in editable app info ${editableAppInfoId}; create it first`);
      }
    }
    if (!appInfoLocalizationId) {
      throw new ArgumentError('Either appInfoLocalizationId, or appId and locale, is required');
    }
    
    // Validate field
    const validFields: AppInfoLocalizationField[] = [
      'name', 'subtitle', 'privacyPolicyUrl', 
      'privacyChoicesUrl', 'privacyPolicyText'
    ];
    
    if (!validFields.includes(field)) {
      throw new ArgumentError(`Invalid field: ${field}. Must be one of: ${validFields.join(', ')}`);
    }
    
    const requestData: AppInfoLocalizationUpdateRequest = {
      data: {
        type: 'appInfoLocalizations',
        id: appInfoLocalizationId,
        attributes: {
          [field]: value
        }
      }
    };
    
    return this.client.patch<AppInfoLocalizationResponse>(
      `/appInfoLocalizations/${appInfoLocalizationId}`,
      requestData
    );
  }

  async updateAppStoreVersionLocalization(args: {
    localizationId: string;
    field: AppStoreVersionLocalizationField;
    value: string;
  }): Promise<AppStoreVersionLocalizationResponse> {
    const { localizationId, field, value } = args;
    
    validateRequired(args, ['localizationId', 'field', 'value'], ['value']);
    
    // Validate field
    const validFields: AppStoreVersionLocalizationField[] = [
      'description', 'keywords', 'marketingUrl', 
      'promotionalText', 'supportUrl', 'whatsNew'
    ];
    
    if (!validFields.includes(field)) {
      throw new ArgumentError(`Invalid field: ${field}. Must be one of: ${validFields.join(', ')}`);
    }
    
    const requestData: AppStoreVersionLocalizationUpdateRequest = {
      data: {
        type: 'appStoreVersionLocalizations',
        id: localizationId,
        attributes: {
          [field]: value
        }
      }
    };
    
    return this.client.patch<AppStoreVersionLocalizationResponse>(
      `/appStoreVersionLocalizations/${localizationId}`,
      requestData
    );
  }

  async createAppStoreVersion(args: {
    appId: string;
    platform: 'IOS' | 'MAC_OS' | 'TV_OS' | 'VISION_OS';
    versionString: string;
    copyright?: string;
    reviewType?: AppStoreReviewType;
    releaseType?: 'MANUAL' | 'AFTER_APPROVAL' | 'SCHEDULED';
    earliestReleaseDate?: string;
    buildId?: string;
  }): Promise<AppStoreVersionResponse> {
    const { 
      appId, 
      platform, 
      versionString, 
      copyright,
      reviewType,
      releaseType, 
      earliestReleaseDate,
      buildId 
    } = args;
    
    validateRequired(args, ['appId', 'platform', 'versionString']);
    validateEnum(reviewType, APP_STORE_REVIEW_TYPES, 'reviewType');
    
    // Validate version string format
    const versionRegex = /^\d+\.\d+(\.\d+)?$/;
    if (!versionRegex.test(versionString)) {
      throw new ArgumentError('Version string must be in format X.Y or X.Y.Z (e.g., 1.0 or 1.0.0)');
    }
    
    // Validate release date if provided
    if (earliestReleaseDate) {
      const date = new Date(earliestReleaseDate);
      if (isNaN(date.getTime())) {
        throw new ArgumentError('Invalid release date format. Use ISO 8601 format (e.g., 2024-01-01T00:00:00Z)');
      }
      if (releaseType !== 'SCHEDULED') {
        throw new ArgumentError('earliestReleaseDate can only be set when releaseType is SCHEDULED');
      }
    }
    
    const requestData: AppStoreVersionCreateRequest = {
      data: {
        type: 'appStoreVersions',
        attributes: {
          platform,
          versionString,
          ...(copyright && { copyright }),
          ...(reviewType !== undefined && { reviewType }),
          ...(releaseType && { releaseType }),
          ...(earliestReleaseDate && { earliestReleaseDate })
        },
        relationships: {
          app: {
            data: {
              type: 'apps',
              id: appId
            }
          },
          ...(buildId && {
            build: {
              data: {
                type: 'builds',
                id: buildId
              }
            }
          })
        }
      }
    };
    
    return this.client.post<AppStoreVersionResponse>(
      '/appStoreVersions',
      requestData
    );
  }
}
