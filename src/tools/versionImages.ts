import { ErrorCode, McpError, type Tool } from '@modelcontextprotocol/sdk/types.js';
import { AjvJsonSchemaValidator } from '@modelcontextprotocol/sdk/validation/ajv';
import type { VersionImageHandlers } from '../handlers/versionImages.js';

type Property = Record<string, unknown>;
const text = (description: string): Property => ({ type: 'string', minLength: 1, description });
const boolean = (description: string): Property => ({ type: 'boolean', description });

function tool(name: string, handler: keyof VersionImageHandlers, description: string, properties: Record<string, Property>, required: string[]): Tool & { handler: keyof VersionImageHandlers } {
  const readOnly = name.startsWith('list_') || name.startsWith('get_');
  return {
    name,
    handler,
    description,
    inputSchema: { type: 'object', properties, required, additionalProperties: false },
    annotations: { readOnlyHint: readOnly, destructiveHint: !readOnly, idempotentHint: readOnly, openWorldHint: true }
  };
}

const inAppPurchaseVersionId = text('In-app purchase version ID.');
const subscriptionVersionId = text('Subscription version ID.');
const imageId = text('Version image ID.');
const filePath = text('Absolute local PNG or JPEG path.');

export const versionImageTools = [
  tool('list_in_app_purchase_version_images', 'listVersionImages', 'List promotion images attached to an in-app purchase version.', { resource: { type: 'string', const: 'inAppPurchase' }, versionId: inAppPurchaseVersionId, limit: { type: 'integer', minimum: 1, maximum: 200 } }, ['resource', 'versionId']),
  tool('get_in_app_purchase_version_image', 'getVersionImage', 'Read an in-app purchase version promotion image.', { resource: { type: 'string', const: 'inAppPurchase' }, imageId }, ['resource', 'imageId']),
  tool('upload_in_app_purchase_version_image', 'uploadVersionImage', 'Upload a PNG/JPEG promotion image to an in-app purchase version using reserve, chunk upload, and commit.', { resource: { type: 'string', const: 'inAppPurchase' }, versionId: inAppPurchaseVersionId, filePath, waitForProcessing: boolean('Wait up to 30 seconds for processing; default true.') }, ['resource', 'versionId', 'filePath']),
  tool('delete_in_app_purchase_version_image', 'deleteVersionImage', 'Delete an in-app purchase version promotion image.', { resource: { type: 'string', const: 'inAppPurchase' }, imageId }, ['resource', 'imageId']),
  tool('list_subscription_version_images', 'listVersionImages', 'List promotion images attached to a subscription version.', { resource: { type: 'string', const: 'subscription' }, versionId: subscriptionVersionId, limit: { type: 'integer', minimum: 1, maximum: 200 } }, ['resource', 'versionId']),
  tool('get_subscription_version_image', 'getVersionImage', 'Read a subscription version promotion image.', { resource: { type: 'string', const: 'subscription' }, imageId }, ['resource', 'imageId']),
  tool('upload_subscription_version_image', 'uploadVersionImage', 'Upload a PNG/JPEG promotion image to a subscription version using reserve, chunk upload, and commit.', { resource: { type: 'string', const: 'subscription' }, versionId: subscriptionVersionId, filePath, waitForProcessing: boolean('Wait up to 30 seconds for processing; default true.') }, ['resource', 'versionId', 'filePath']),
  tool('delete_subscription_version_image', 'deleteVersionImage', 'Delete a subscription version promotion image.', { resource: { type: 'string', const: 'subscription' }, imageId }, ['resource', 'imageId'])
];

const schemaValidator = new AjvJsonSchemaValidator();
const argumentValidators = new Map(versionImageTools.map(definition => [definition.name, schemaValidator.getValidator(definition.inputSchema)]));

export function validateVersionImageToolArguments(name: string, args: unknown): void {
  const validate = argumentValidators.get(name);
  if (!validate) throw new McpError(ErrorCode.MethodNotFound, `Unknown version image tool: ${name}`);
  const result = validate(args);
  if (!result.valid) throw new McpError(ErrorCode.InvalidParams, result.errorMessage);
}
