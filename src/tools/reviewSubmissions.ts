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
    limit,
    include: { type: 'array', uniqueItems: true, items: enumeration(REVIEW_ITEM_TYPES, 'Related item type.') }
  }, ['reviewSubmissionId']),
  tool('create_review_submission', 'createReviewSubmission', 'Create a draft review submission for an app.', {
    appId: text('App ID.'),
    platform: enumeration(REVIEW_PLATFORMS, 'App platform.')
  }, ['appId']),
  tool('add_review_submission_item', 'addReviewSubmissionItem', 'Add an existing reviewable item to a draft submission.', {
    reviewSubmissionId: text('Review submission ID.'),
    itemType: enumeration(REVIEW_ITEM_TYPES, 'Reviewable item type.'),
    itemId: text('ID of the selected reviewable resource.')
  }, ['reviewSubmissionId', 'itemType', 'itemId']),
  tool('remove_review_submission_item', 'removeReviewSubmissionItem', 'Remove an item from a draft review submission.', {
    reviewSubmissionItemId: text('Review submission item ID.')
  }, ['reviewSubmissionItemId']),
  tool('update_review_submission_item', 'updateReviewSubmissionItem', 'Mark a rejected item as resolved after correcting it, or remove an item from an existing submission when Apple permits it. This does not resubmit the submission.', {
    reviewSubmissionItemId: text('Review submission item ID from list_review_submission_items.'),
    action: enumeration(['resolve', 'remove'], 'Action to take on the item.')
  }, ['reviewSubmissionItemId', 'action']),
  tool('update_review_submission_platform', 'updateReviewSubmissionPlatform', 'Change the platform of an existing review submission when Apple permits it.', {
    reviewSubmissionId: text('Review submission ID.'),
    platform: enumeration(REVIEW_PLATFORMS, 'App platform.')
  }, ['reviewSubmissionId', 'platform']),
  tool('get_review_actor', 'getReviewActor', 'Read who submitted or last updated a review submission using its actor ID.', {
    actorId: text('Actor ID from the submission.')
  }, ['actorId']),
  tool('list_review_actors', 'listReviewActors', 'Look up multiple review actors by their IDs.', {
    actorIds: { type: 'array', minItems: 1, maxItems: 200, uniqueItems: true, items: text('Actor ID from a submission.') },
    limit
  }, ['actorIds']),
  tool('submit_review_submission', 'submitReviewSubmission', 'Submit a draft review submission or resubmit one after its issues have been resolved.', {
    reviewSubmissionId: text('Review submission ID.')
  }, ['reviewSubmissionId']),
  tool('cancel_review_submission', 'cancelReviewSubmission', 'Withdraw an entire review submission and all its items. Use the submission ID from list_review_submissions. Apple checks whether the current state allows cancellation. If Apple returns CANCELING, check the status with get_review_submission.', {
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
