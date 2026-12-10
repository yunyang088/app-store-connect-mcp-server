import { ErrorCode, McpError, type Tool } from '@modelcontextprotocol/sdk/types.js';
import { AjvJsonSchemaValidator } from '@modelcontextprotocol/sdk/validation/ajv';
import { type ProductPageOptimizationHandlers } from '../handlers/productPageOptimization.js';

type Property = Record<string, unknown>;
const text = (description: string): Property => ({ type: 'string', minLength: 1, description });
const nullableText = (description: string): Property => ({ type: ['string', 'null'], description });
const integer = (description: string, minimum = 1, maximum = 100): Property => ({ type: 'integer', minimum, maximum, description });
const boolean = (description: string): Property => ({ type: 'boolean', description });
const limit: Property = { type: 'integer', minimum: 1, maximum: 200, description: 'Page size.' };
const experimentId = { experimentId: text('Product page optimization experiment ID.') };
const treatmentId = { treatmentId: text('Product page optimization treatment ID.') };
const localizationId = { localizationId: text('Product page optimization treatment localization ID.') };

function tool(name: string, handler: keyof ProductPageOptimizationHandlers, description: string, properties: Record<string, Property>, required: string[], schemaExtensions: Record<string, unknown> = {}): Tool & { handler: keyof ProductPageOptimizationHandlers } {
  const readOnly = name.startsWith('list_') || name.startsWith('get_');
  return { name, handler, description, inputSchema: { type: 'object', properties, required, additionalProperties: false, ...schemaExtensions }, annotations: { readOnlyHint: readOnly, destructiveHint: !readOnly, idempotentHint: readOnly, openWorldHint: true } };
}

export const productPageOptimizationTools = [
  tool('list_product_page_optimizations', 'listProductPageOptimizations', 'List PPO experiments for an app or App Store version.', { appId: text('App ID.'), appStoreVersionId: text('App Store version ID.'), limit }, [], { oneOf: [{ required: ['appId'] }, { required: ['appStoreVersionId'] }] }),
  tool('get_product_page_optimization', 'getProductPageOptimization', 'Read a PPO experiment.', experimentId, ['experimentId']),
  tool('create_product_page_optimization', 'createProductPageOptimization', 'Create a PPO experiment for an app.', { appId: text('App ID.'), name: text('Experiment name.'), platform: { ...text('App platform.'), enum: ['IOS'] }, trafficProportion: integer('Traffic percentage.', 1, 100) }, ['appId', 'name', 'platform', 'trafficProportion']),
  tool('update_product_page_optimization', 'updateProductPageOptimization', 'Update PPO name, traffic proportion, or started state.', { ...experimentId, name: text('Experiment name.'), trafficProportion: integer('Traffic percentage.', 1, 100), started: boolean('Start or stop the experiment.') }, ['experimentId']),
  tool('delete_product_page_optimization', 'deleteProductPageOptimization', 'Delete a PPO experiment before it starts.', experimentId, ['experimentId']),
  tool('list_product_page_optimization_treatments', 'listProductPageOptimizationTreatments', 'List treatments for a PPO experiment.', { ...experimentId, limit }, ['experimentId']),
  tool('get_product_page_optimization_treatment', 'getProductPageOptimizationTreatment', 'Read a PPO treatment.', treatmentId, ['treatmentId']),
  tool('create_product_page_optimization_treatment', 'createProductPageOptimizationTreatment', 'Create a PPO treatment.', { ...experimentId, name: text('Treatment name.'), appIconName: nullableText('Optional Asset Library app icon name.') }, ['experimentId', 'name']),
  tool('update_product_page_optimization_treatment', 'updateProductPageOptimizationTreatment', 'Update a PPO treatment name or icon.', { ...treatmentId, name: text('Treatment name.'), appIconName: nullableText('Asset Library app icon name.') }, ['treatmentId']),
  tool('delete_product_page_optimization_treatment', 'deleteProductPageOptimizationTreatment', 'Delete a PPO treatment.', treatmentId, ['treatmentId']),
  tool('list_product_page_optimization_localizations', 'listProductPageOptimizationLocalizations', 'List localizations for a PPO treatment.', { ...treatmentId, limit }, ['treatmentId']),
  tool('get_product_page_optimization_localization', 'getProductPageOptimizationLocalization', 'Read a PPO treatment localization.', localizationId, ['localizationId']),
  tool('create_product_page_optimization_localization', 'createProductPageOptimizationLocalization', 'Create a PPO treatment localization.', { ...treatmentId, locale: text('Apple locale identifier.') }, ['treatmentId', 'locale']),
  tool('delete_product_page_optimization_localization', 'deleteProductPageOptimizationLocalization', 'Delete a PPO treatment localization.', localizationId, ['localizationId']),
  tool('promote_product_page_optimization_treatment', 'promoteProductPageOptimizationTreatment', 'Promote a PPO treatment to an App Store version.', { appStoreVersionId: text('App Store version ID.'), ...treatmentId }, ['appStoreVersionId', 'treatmentId'])
];

const schemaValidator = new AjvJsonSchemaValidator();
const argumentValidators = new Map(productPageOptimizationTools.map(definition => [definition.name, schemaValidator.getValidator(definition.inputSchema)]));

export function validateProductPageOptimizationToolArguments(name: string, args: unknown): void {
  const validate = argumentValidators.get(name);
  if (!validate) throw new McpError(ErrorCode.MethodNotFound, `Unknown product page optimization tool: ${name}`);
  const result = validate(args);
  if (!result.valid) throw new McpError(ErrorCode.InvalidParams, result.errorMessage);
}
