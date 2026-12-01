import { ErrorCode, McpError, type Tool } from '@modelcontextprotocol/sdk/types.js';
import { AjvJsonSchemaValidator } from '@modelcontextprotocol/sdk/validation/ajv';
import { CUSTOM_PRODUCT_PAGE_VERSION_STATES, type CustomProductPageHandlers } from '../handlers/customProductPages.js';

type Property = Record<string, unknown>;
const text = (description: string): Property => ({ type: 'string', minLength: 1, description });
const nullableText = (description: string): Property => ({ type: ['string', 'null'], description });
const boolean = (description: string): Property => ({ type: 'boolean', description });
const limit: Property = { type: 'integer', minimum: 1, maximum: 200, description: 'Page size.' };
const pageId = { customProductPageId: text('Custom product page ID.') };
const versionId = { customProductPageVersionId: text('Custom product page version ID.') };
const localizationId = { customProductPageLocalizationId: text('Custom product page localization ID.') };

function tool(name: string, handler: keyof CustomProductPageHandlers, description: string, properties: Record<string, Property>, required: string[], schemaExtensions: Record<string, unknown> = {}): Tool & { handler: keyof CustomProductPageHandlers } {
  const readOnly = name.startsWith('list_') || name.startsWith('get_');
  return {
    name, handler, description,
    inputSchema: { type: 'object', properties, required, additionalProperties: false, ...schemaExtensions },
    annotations: { readOnlyHint: readOnly, destructiveHint: !readOnly, idempotentHint: readOnly, openWorldHint: true }
  };
}

export const customProductPageTools = [
  tool('list_custom_product_pages', 'listCustomProductPages', 'List custom product pages for an app.', { appId: text('App ID.'), limit }, ['appId']),
  tool('get_custom_product_page', 'getCustomProductPage', 'Read one custom product page.', pageId, ['customProductPageId']),
  tool('create_custom_product_page', 'createCustomProductPage', 'Create a custom product page by copying an existing online product page, then update the new page. Pass the source App Store version or custom product page ID as a template. Apple requires the initial version and localization as inline included resources.', {
    appId: text('App ID.'),
    name: text('Internal custom product page name.'),
    locale: text('Initial localization locale, such as en-US.'),
    promotionalText: nullableText('Optional initial promotional text.'),
    deepLink: nullableText('Optional initial deep link URI.'),
    appStoreVersionTemplateId: text('Existing online App Store version ID to reuse as a template.'),
    customProductPageTemplateId: text('Existing custom product page ID to reuse as a template.')
  }, ['appId', 'name', 'locale'], {
    anyOf: [
      { required: ['appStoreVersionTemplateId'] },
      { required: ['customProductPageTemplateId'] }
    ]
  }),
  tool('update_custom_product_page', 'updateCustomProductPage', 'Update a custom product page name or visibility.', { ...pageId, name: nullableText('Internal name.'), visible: boolean('Whether the page is visible.') }, ['customProductPageId']),
  tool('delete_custom_product_page', 'deleteCustomProductPage', 'Delete a custom product page.', pageId, ['customProductPageId']),
  tool('list_custom_product_page_versions', 'listCustomProductPageVersions', 'List versions of a custom product page.', { ...pageId, state: { type: 'string', enum: CUSTOM_PRODUCT_PAGE_VERSION_STATES }, limit }, ['customProductPageId']),
  tool('get_custom_product_page_version', 'getCustomProductPageVersion', 'Read a custom product page version.', versionId, ['customProductPageVersionId']),
  tool('create_custom_product_page_version', 'createCustomProductPageVersion', 'Create a new editable version for a custom product page.', { ...pageId, deepLink: nullableText('Optional deep link URI.') }, ['customProductPageId']),
  tool('update_custom_product_page_version', 'updateCustomProductPageVersion', 'Update the deep link of a custom product page version.', { ...versionId, deepLink: nullableText('Deep link URI.') }, ['customProductPageVersionId', 'deepLink']),
  tool('list_custom_product_page_localizations', 'listCustomProductPageLocalizations', 'List localizations for a custom product page version.', { ...versionId, limit }, ['customProductPageVersionId']),
  tool('get_custom_product_page_localization', 'getCustomProductPageLocalization', 'Read one custom product page localization.', localizationId, ['customProductPageLocalizationId']),
  tool('create_custom_product_page_localization', 'createCustomProductPageLocalization', 'Create version-specific localized promotional text.', { ...versionId, locale: text('Apple locale identifier.'), promotionalText: nullableText('Promotional text.') }, ['customProductPageVersionId', 'locale']),
  tool('update_custom_product_page_localization', 'updateCustomProductPageLocalization', 'Update promotional text for a custom product page localization.', { ...localizationId, promotionalText: nullableText('Promotional text.') }, ['customProductPageLocalizationId', 'promotionalText']),
  tool('delete_custom_product_page_localization', 'deleteCustomProductPageLocalization', 'Delete a custom product page localization.', localizationId, ['customProductPageLocalizationId']),
  tool('list_custom_product_page_placements', 'listCustomProductPagePlacements', 'List App Asset Library placements attached to a custom product page localization.', { ...localizationId, limit }, ['customProductPageLocalizationId']),
  tool('list_custom_product_page_search_keywords', 'listCustomProductPageSearchKeywords', 'List search keywords attached to a custom product page localization.', { ...localizationId, limit }, ['customProductPageLocalizationId']),
  tool('set_custom_product_page_search_keywords', 'setCustomProductPageSearchKeywords', 'Replace the search keyword relationship for a custom product page localization with the supplied keyword IDs.', { ...localizationId, keywordIds: { type: 'array', uniqueItems: true, items: text('App keyword ID.') } }, ['customProductPageLocalizationId', 'keywordIds']),
  tool('remove_custom_product_page_search_keywords', 'removeCustomProductPageSearchKeywords', 'Remove selected search keywords from a custom product page localization.', { ...localizationId, keywordIds: { type: 'array', minItems: 1, uniqueItems: true, items: text('App keyword ID.') } }, ['customProductPageLocalizationId', 'keywordIds'])
];

const schemaValidator = new AjvJsonSchemaValidator();
const argumentValidators = new Map(customProductPageTools.map(definition => [definition.name, schemaValidator.getValidator(definition.inputSchema)]));

export function validateCustomProductPageToolArguments(name: string, args: unknown): void {
  const validate = argumentValidators.get(name);
  if (!validate) throw new McpError(ErrorCode.MethodNotFound, `Unknown custom product page tool: ${name}`);
  const result = validate(args);
  if (!result.valid) throw new McpError(ErrorCode.InvalidParams, result.errorMessage);
}
