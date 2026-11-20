import { ErrorCode, McpError, type Tool } from '@modelcontextprotocol/sdk/types.js';
import { AjvJsonSchemaValidator } from '@modelcontextprotocol/sdk/validation/ajv';
import { BETA_REVIEW_STATES, PHASED_RELEASE_STATES, type ReviewWorkflowHandlers } from '../handlers/reviewWorkflow.js';

type Property = Record<string, unknown>;
const text = (description: string): Property => ({ type: 'string', minLength: 1, description });
const enumeration = (values: readonly string[], description: string): Property => ({ ...text(description), enum: values });
const limit: Property = { type: 'integer', minimum: 1, maximum: 200, description: 'Page size.' };
const invocationUrls: Property = {
  type: 'array', uniqueItems: true, items: { type: 'string', format: 'uri' },
  description: 'Complete list of App Clip invocation URLs for App Review.'
};
export const REVIEW_DETAIL_PROPERTIES = {
  contactFirstName: { type: 'string', description: 'Contact first name.' },
  contactLastName: { type: 'string', description: 'Contact last name.' },
  contactPhone: { type: 'string', description: 'Contact phone with country code.' },
  contactEmail: { type: 'string', description: 'Contact email.' },
  demoAccountRequired: { type: 'boolean', description: 'Whether App Review needs a demo account.' },
  demoAccountName: { type: 'string', description: 'Demo account user name.' },
  demoAccountPassword: { type: 'string', description: 'Demo account password.' },
  notes: { type: 'string', description: 'Notes for App Review.' }
};

function tool(name: string, handler: keyof ReviewWorkflowHandlers, description: string, properties: Record<string, Property>, required: string[]): Tool & { handler: keyof ReviewWorkflowHandlers } {
  const readOnly = name.startsWith('list_') || name.startsWith('get_');
  return {
    name, handler, description,
    inputSchema: { type: 'object', properties, required, additionalProperties: false },
    annotations: { readOnlyHint: readOnly, destructiveHint: !readOnly, idempotentHint: readOnly, openWorldHint: true }
  };
}

const reviewDetailId = { appStoreReviewDetailId: text('App Store review detail ID from get_app_store_review_detail.') };
const attachmentId = { attachmentId: text('App Store review attachment ID.') };
const appStoreVersionId = { appStoreVersionId: text('App Store version ID.') };
const phasedReleaseId = { phasedReleaseId: text('Phased release ID from get_app_store_version_phased_release.') };
const buildId = { buildId: text('App Store Connect build ID.') };
const clipExperienceId = { appClipDefaultExperienceId: text('App Clip default experience ID.') };

export const reviewWorkflowTools = [
  tool('list_app_store_review_attachments', 'listAppStoreReviewAttachments', 'List attachments on the App Review information for a version.', { ...reviewDetailId, limit }, ['appStoreReviewDetailId']),
  tool('get_app_store_review_attachment', 'getAppStoreReviewAttachment', 'Read metadata and delivery state for an App Review attachment.', attachmentId, ['attachmentId']),
  tool('upload_app_store_review_attachment', 'uploadAppStoreReviewAttachment', 'Upload a local supporting file to App Review information and return its delivery state. Use get_app_store_review_attachment to verify processing.', { ...reviewDetailId, filePath: text('Absolute path to the file.') }, ['appStoreReviewDetailId', 'filePath']),
  tool('delete_app_store_review_attachment', 'deleteAppStoreReviewAttachment', 'Delete a specific App Review attachment.', attachmentId, ['attachmentId']),
  tool('get_in_app_purchase_review_screenshot', 'getInAppPurchaseReviewScreenshot', 'Read the screenshot submitted to App Review for a purchase.', { inAppPurchaseId: text('In-app purchase resource ID from the id field in list_in_app_purchases.') }, ['inAppPurchaseId']),
  tool('delete_in_app_purchase_review_screenshot', 'deleteInAppPurchaseReviewScreenshot', 'Delete a specific in-app purchase review screenshot.', { screenshotId: text('Review screenshot resource ID.') }, ['screenshotId']),
  tool('get_app_clip_review_detail', 'getAppClipReviewDetail', 'Read App Review invocation URLs for an App Clip default experience.', clipExperienceId, ['appClipDefaultExperienceId']),
  tool('create_app_clip_review_detail', 'createAppClipReviewDetail', 'Add App Review invocation URLs to an existing App Clip default experience.', { ...clipExperienceId, invocationUrls }, ['appClipDefaultExperienceId', 'invocationUrls']),
  tool('update_app_clip_review_detail', 'updateAppClipReviewDetail', 'Replace the App Review invocation URLs on an App Clip review detail.', { appClipAppStoreReviewDetailId: text('App Clip review detail ID.'), invocationUrls }, ['appClipAppStoreReviewDetailId', 'invocationUrls']),
  tool('get_beta_app_review_detail', 'getBetaAppReviewDetail', 'Read the app-wide TestFlight App Review contact information, demo account, and notes.', { appId: text('App ID.') }, ['appId']),
  tool('update_beta_app_review_detail', 'updateBetaAppReviewDetail', 'Update the app-wide TestFlight App Review information.', { betaAppReviewDetailId: text('TestFlight review detail ID.'), ...REVIEW_DETAIL_PROPERTIES }, ['betaAppReviewDetailId']),
  tool('list_beta_app_review_submissions', 'listBetaAppReviewSubmissions', 'List TestFlight App Review submissions for a build.', { ...buildId, state: enumeration(BETA_REVIEW_STATES, 'TestFlight review state.'), limit }, ['buildId']),
  tool('get_beta_app_review_submission', 'getBetaAppReviewSubmission', 'Read a TestFlight App Review submission and its current state.', { betaAppReviewSubmissionId: text('TestFlight review submission ID.') }, ['betaAppReviewSubmissionId']),
  tool('submit_build_for_beta_review', 'submitBuildForBetaReview', 'Submit an eligible build for TestFlight external testing review.', buildId, ['buildId']),
  tool('list_beta_build_localizations', 'listBetaBuildLocalizations', 'List the localized What to Test notes for a TestFlight build.', { ...buildId, limit }, ['buildId']),
  tool('create_beta_build_localization', 'createBetaBuildLocalization', 'Add What to Test notes for one locale on a TestFlight build.', { ...buildId, locale: text('Apple locale identifier.'), whatsNew: text('What testers should focus on.') }, ['buildId', 'locale', 'whatsNew']),
  tool('update_beta_build_localization', 'updateBetaBuildLocalization', 'Replace the What to Test notes for one existing TestFlight build localization.', { betaBuildLocalizationId: text('Build localization ID.'), whatsNew: text('What testers should focus on.') }, ['betaBuildLocalizationId', 'whatsNew']),
  tool('add_build_to_beta_groups', 'addBuildToBetaGroups', 'Grant the selected TestFlight groups access to a build. Eligible builds can become available to testers.', {
    ...buildId,
    groupIds: { type: 'array', minItems: 1, uniqueItems: true, items: text('TestFlight group ID.') }
  }, ['buildId', 'groupIds']),
  tool('get_app_store_version', 'getAppStoreVersion', 'Read the exact App Store version and its current review or release state.', { ...appStoreVersionId, includeBuild: { type: 'boolean', description: 'Include the linked build.' } }, ['appStoreVersionId']),
  tool('release_app_store_version', 'releaseAppStoreVersion', 'Request public release of a manually released version in Pending Developer Release.', appStoreVersionId, ['appStoreVersionId']),
  tool('get_app_store_version_phased_release', 'getAppStoreVersionPhasedRelease', 'Read the phased release state and progress for an App Store version.', appStoreVersionId, ['appStoreVersionId']),
  tool('create_app_store_version_phased_release', 'createAppStoreVersionPhasedRelease', 'Enable phased release for an App Store version.', appStoreVersionId, ['appStoreVersionId']),
  tool('update_app_store_version_phased_release', 'updateAppStoreVersionPhasedRelease', 'Change phased release state when Apple permits it. COMPLETE ends the phased rollout for automatic updates.', { ...phasedReleaseId, state: enumeration(PHASED_RELEASE_STATES, 'Phased release state.') }, ['phasedReleaseId', 'state']),
  tool('delete_app_store_version_phased_release', 'deleteAppStoreVersionPhasedRelease', 'Remove the phased release configuration when Apple permits deletion.', phasedReleaseId, ['phasedReleaseId'])
];

const schemaValidator = new AjvJsonSchemaValidator();
const argumentValidators = new Map(reviewWorkflowTools.map(definition => [definition.name, schemaValidator.getValidator(definition.inputSchema)]));

export function validateReviewWorkflowToolArguments(name: string, args: unknown): void {
  const validate = argumentValidators.get(name);
  if (!validate) throw new McpError(ErrorCode.MethodNotFound, `Unknown review workflow tool: ${name}`);
  const result = validate(args);
  if (!result.valid) throw new McpError(ErrorCode.InvalidParams, result.errorMessage);
}
