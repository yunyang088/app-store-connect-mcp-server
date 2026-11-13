import { ErrorCode, McpError, type Tool } from '@modelcontextprotocol/sdk/types.js';
import { AjvJsonSchemaValidator } from '@modelcontextprotocol/sdk/validation/ajv';
import {
  REVIEW_ITEM_TYPES,
  REVIEW_PLATFORMS,
  REVIEW_SUBMISSION_STATES,
  type ReviewSubmissionHandlers
} from '../handlers/reviewSubmissions.js';

type Property = Record<string, unknown>;
const text = (description: string): Property => ({ type: 'string', minLength: 1, description });
const enumeration = (values: readonly string[], description: string): Property => ({ ...text(description), enum: values });
const limit: Property = { type: 'integer', minimum: 1, maximum: 200, description: 'Page size.' };

function tool(name: string, handler: keyof ReviewSubmissionHandlers, description: string, properties: Record<string, Property>, required: string[]): Tool & { handler: keyof ReviewSubmissionHandlers } {
  const readOnly = name.startsWith('list_') || name.startsWith('get_');
  return {
    name,
    handler,
    description,
    inputSchema: { type: 'object', properties, required, additionalProperties: false },
    annotations: { readOnlyHint: readOnly, destructiveHint: !readOnly, idempotentHint: readOnly, openWorldHint: true }
  };
}

export const reviewSubmissionTools = [
  tool('list_review_submissions', 'listReviewSubmissions', 'List review submissions for an app.', {
    appId: text('App ID.'),
    platform: enumeration(REVIEW_PLATFORMS, 'App platform.'),
    state: enumeration(REVIEW_SUBMISSION_STATES, 'Submission state.'),
    limit
  }, ['appId']),
  tool('get_review_submission', 'getReviewSubmission', 'Read one review submission.', {
    reviewSubmissionId: text('Review submission ID.'),
    include: { type: 'array', items: text('Relationship name.'), description: 'Optional relationships to include.' }
  }, ['reviewSubmissionId']),
  tool('list_review_submission_items', 'listReviewSubmissionItems', 'List all items in a review submission.', {
    reviewSubmissionId: text('Review submission ID.'),
    limit
  }, ['reviewSubmissionId']),
  tool('create_review_submission', 'createReviewSubmission', 'Create a draft review submission for an app.', {
    appId: text('App ID.'),
    platform: enumeration(REVIEW_PLATFORMS, 'App platform.')
  }, ['appId']),
  tool('add_review_submission_item', 'addReviewSubmissionItem', 'Add an app version or monetization metadata version to a draft submission.', {
    reviewSubmissionId: text('Review submission ID.'),
    itemType: enumeration(REVIEW_ITEM_TYPES, 'Version resource type.'),
    itemId: text('Version resource ID.')
  }, ['reviewSubmissionId', 'itemType', 'itemId']),
  tool('remove_review_submission_item', 'removeReviewSubmissionItem', 'Remove an item from a draft review submission.', {
    reviewSubmissionItemId: text('Review submission item ID.')
  }, ['reviewSubmissionItemId']),
  tool('submit_review_submission', 'submitReviewSubmission', 'Submit a draft review submission to App Review.', {
    reviewSubmissionId: text('Review submission ID.')
  }, ['reviewSubmissionId'])
];

const schemaValidator = new AjvJsonSchemaValidator();
const argumentValidators = new Map(reviewSubmissionTools.map(definition => [definition.name, schemaValidator.getValidator(definition.inputSchema)]));

export function validateReviewSubmissionToolArguments(name: string, args: unknown): void {
  const validate = argumentValidators.get(name);
  if (!validate) throw new McpError(ErrorCode.MethodNotFound, `Unknown review submission tool: ${name}`);
  const result = validate(args);
  if (!result.valid) throw new McpError(ErrorCode.InvalidParams, result.errorMessage);
}
