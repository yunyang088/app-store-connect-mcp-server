import { AppStoreConnectClient, API_V2_BASE } from '../services/index.js';
import type { JsonApiListResponse, JsonApiSingleResponse } from '../types/index.js';
import { ArgumentError, fetchAllPages, sanitizeLimit, validateRequired } from '../utils/index.js';

const endpoint = (type: string, id: string) => `/${type}/${encodeURIComponent(id)}`;
const v2Endpoint = (type: string, id?: string) => `${API_V2_BASE}/${type}${id ? `/${encodeURIComponent(id)}` : ''}`;
const ref = (type: string, id: string) => ({ data: { type, id } });

export const PRODUCT_PAGE_OPTIMIZATION_STATES = [
  'PREPARE_FOR_SUBMISSION', 'READY_FOR_REVIEW', 'WAITING_FOR_REVIEW', 'IN_REVIEW',
  'ACCEPTED', 'APPROVED', 'REJECTED', 'COMPLETED', 'STOPPED'
] as const;

export class ProductPageOptimizationHandlers {
  constructor(private client: AppStoreConnectClient) {}

  private async all(url: string, params: Record<string, unknown> = {}) {
    return fetchAllPages<JsonApiListResponse>(this.client, url, { limit: 200, ...params });
  }

  async listProductPageOptimizations(args: { appId?: string; appStoreVersionId?: string; limit?: number }) {
    const targets = [args.appId, args.appStoreVersionId].filter(Boolean);
    if (targets.length !== 1) throw new ArgumentError('Exactly one of appId or appStoreVersionId is required');
    const url = args.appId
      ? `/apps/${encodeURIComponent(args.appId)}/appStoreVersionExperimentsV2`
      : `/appStoreVersions/${encodeURIComponent(args.appStoreVersionId!)}/appStoreVersionExperimentsV2`;
    return this.client.get<JsonApiListResponse>(url, { limit: sanitizeLimit(args.limit) });
  }

  async getProductPageOptimization(args: { experimentId: string }) {
    validateRequired(args, ['experimentId']);
    return this.client.get<JsonApiSingleResponse>(v2Endpoint('appStoreVersionExperiments', args.experimentId));
  }

  async createProductPageOptimization(args: { appId: string; name: string; platform: string; trafficProportion: number }) {
    validateRequired(args, ['appId', 'name', 'platform', 'trafficProportion']);
    if (!Number.isInteger(args.trafficProportion) || args.trafficProportion < 1 || args.trafficProportion > 100) {
      throw new ArgumentError('trafficProportion must be an integer between 1 and 100');
    }
    return this.client.post<JsonApiSingleResponse>(v2Endpoint('appStoreVersionExperiments'), {
      data: {
        type: 'appStoreVersionExperiments',
        attributes: { name: args.name, platform: args.platform, trafficProportion: args.trafficProportion },
        relationships: { app: ref('apps', args.appId) }
      }
    });
  }

  async updateProductPageOptimization(args: { experimentId: string; name?: string; trafficProportion?: number; started?: boolean }) {
    validateRequired(args, ['experimentId']);
    const attributes = Object.fromEntries(
      Object.entries({ name: args.name, trafficProportion: args.trafficProportion, started: args.started })
        .filter(([, value]) => value !== undefined)
    );
    if (!Object.keys(attributes).length) throw new ArgumentError('Provide name, trafficProportion or started to update');
    if (args.trafficProportion !== undefined && (!Number.isInteger(args.trafficProportion) || args.trafficProportion < 1 || args.trafficProportion > 100)) {
      throw new ArgumentError('trafficProportion must be an integer between 1 and 100');
    }
    return this.client.patch<JsonApiSingleResponse>(v2Endpoint('appStoreVersionExperiments', args.experimentId), {
      data: { type: 'appStoreVersionExperiments', id: args.experimentId, attributes }
    });
  }

  async deleteProductPageOptimization(args: { experimentId: string }) {
    validateRequired(args, ['experimentId']);
    await this.client.delete(v2Endpoint('appStoreVersionExperiments', args.experimentId));
    return { success: true, experimentId: args.experimentId };
  }

  async listProductPageOptimizationTreatments(args: { experimentId: string; limit?: number }) {
    validateRequired(args, ['experimentId']);
    return this.client.get<JsonApiListResponse>(
      v2Endpoint('appStoreVersionExperiments', args.experimentId) + '/appStoreVersionExperimentTreatments',
      { limit: sanitizeLimit(args.limit), include: 'appStoreVersionExperimentTreatmentLocalizations' }
    );
  }

  async getProductPageOptimizationTreatment(args: { treatmentId: string }) {
    validateRequired(args, ['treatmentId']);
    return this.client.get<JsonApiSingleResponse>(endpoint('appStoreVersionExperimentTreatments', args.treatmentId));
  }

  async createProductPageOptimizationTreatment(args: { experimentId: string; name: string; appIconName?: string | null }) {
    validateRequired(args, ['experimentId', 'name']);
    return this.client.post<JsonApiSingleResponse>('/appStoreVersionExperimentTreatments', {
      data: {
        type: 'appStoreVersionExperimentTreatments',
        attributes: { name: args.name, ...(args.appIconName !== undefined && { appIconName: args.appIconName }) },
        relationships: {
          appStoreVersionExperiment: ref('appStoreVersionExperiments', args.experimentId),
          appStoreVersionExperimentV2: ref('appStoreVersionExperiments', args.experimentId)
        }
      }
    });
  }

  async updateProductPageOptimizationTreatment(args: { treatmentId: string; name?: string; appIconName?: string | null }) {
    validateRequired(args, ['treatmentId']);
    const attributes = Object.fromEntries(
      Object.entries({ name: args.name, appIconName: args.appIconName }).filter(([, value]) => value !== undefined)
    );
    if (!Object.keys(attributes).length) throw new ArgumentError('Provide name or appIconName to update');
    return this.client.patch<JsonApiSingleResponse>(endpoint('appStoreVersionExperimentTreatments', args.treatmentId), {
      data: { type: 'appStoreVersionExperimentTreatments', id: args.treatmentId, attributes }
    });
  }

  async deleteProductPageOptimizationTreatment(args: { treatmentId: string }) {
    validateRequired(args, ['treatmentId']);
    await this.client.delete(endpoint('appStoreVersionExperimentTreatments', args.treatmentId));
    return { success: true, treatmentId: args.treatmentId };
  }

  async listProductPageOptimizationLocalizations(args: { treatmentId: string; limit?: number }) {
    validateRequired(args, ['treatmentId']);
    return this.all(
      `/appStoreVersionExperimentTreatments/${encodeURIComponent(args.treatmentId)}/appStoreVersionExperimentTreatmentLocalizations`,
      { limit: sanitizeLimit(args.limit) }
    );
  }

  async getProductPageOptimizationLocalization(args: { localizationId: string }) {
    validateRequired(args, ['localizationId']);
    return this.client.get<JsonApiSingleResponse>(endpoint('appStoreVersionExperimentTreatmentLocalizations', args.localizationId));
  }

  async createProductPageOptimizationLocalization(args: { treatmentId: string; locale: string }) {
    validateRequired(args, ['treatmentId', 'locale']);
    return this.client.post<JsonApiSingleResponse>('/appStoreVersionExperimentTreatmentLocalizations', {
      data: {
        type: 'appStoreVersionExperimentTreatmentLocalizations',
        attributes: { locale: args.locale },
        relationships: { appStoreVersionExperimentTreatment: ref('appStoreVersionExperimentTreatments', args.treatmentId) }
      }
    });
  }

  async deleteProductPageOptimizationLocalization(args: { localizationId: string }) {
    validateRequired(args, ['localizationId']);
    await this.client.delete(endpoint('appStoreVersionExperimentTreatmentLocalizations', args.localizationId));
    return { success: true, localizationId: args.localizationId };
  }

  async promoteProductPageOptimizationTreatment(args: { appStoreVersionId: string; treatmentId: string }) {
    validateRequired(args, ['appStoreVersionId', 'treatmentId']);
    return this.client.post<JsonApiSingleResponse>('/appStoreVersionPromotions', {
      data: {
        type: 'appStoreVersionPromotions',
        relationships: {
          appStoreVersion: ref('appStoreVersions', args.appStoreVersionId),
          appStoreVersionExperimentTreatment: ref('appStoreVersionExperimentTreatments', args.treatmentId)
        }
      }
    });
  }
}
