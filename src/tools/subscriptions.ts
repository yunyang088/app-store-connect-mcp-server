import { ErrorCode, McpError, type Tool } from '@modelcontextprotocol/sdk/types.js';
import { AjvJsonSchemaValidator } from '@modelcontextprotocol/sdk/validation/ajv';
import type { SubscriptionHandlers } from '../handlers/subscriptions.js';
import {
  SUBSCRIPTION_PERIODS, SUBSCRIPTION_PLAN_TYPES, SUBSCRIPTION_OFFER_MODES,
  SUBSCRIPTION_OFFER_DURATIONS, SUBSCRIPTION_STATES, SUBSCRIPTION_VERSION_STATES
} from '../types/subscriptions.js';

type Property = Record<string, unknown>;
const text = (description: string): Property => ({ type: 'string', minLength: 1, description });
const enumeration = (values: readonly string[], description: string): Property => ({ ...text(description), enum: values });
const boolean = (description: string): Property => ({ type: 'boolean', description });
const nullableText = (description: string): Property => ({ type: ['string', 'null'], description });
const calendarDate = (description: string): Property => ({ type: ['string', 'null'], pattern: '^\\d{4}-\\d{2}-\\d{2}$', description });
const limit: Property = { type: 'integer', minimum: 1, maximum: 200, description: 'Page size. Follow links.next for more results.' };
const territory = text('Three-letter territory ID from list_territories, for example USA.');
const planType = enumeration(SUBSCRIPTION_PLAN_TYPES, 'Payment plan: UPFRONT pays in full; MONTHLY pays monthly over a 12-month commitment. This is not subscriptionPeriod.');
const groupId = { subscriptionGroupId: text('Subscription group resource ID.') };
const subscriptionId = { subscriptionId: text('Auto-renewable subscription resource ID.') };
const groupVersionId = { subscriptionGroupVersionId: text('Editable subscription group version ID from list_subscription_group_versions.') };
const versionId = { subscriptionVersionId: text('Editable subscription version ID from list_subscription_versions.') };
const localizationId = { localizationId: text('Localization resource ID from the version localization list.') };
const offerPrice: Property = {
  type: 'array', minItems: 1, description: 'Complete set of promotional offer territory prices. Free trials can omit pricePointId.',
  items: { type: 'object', properties: { territoryId: territory, pricePointId: text('Subscription price point for this territory.') }, required: ['territoryId'], additionalProperties: false }
};
const subscriptionFields = {
  name: text('Internal reference name.'),
  subscriptionPeriod: enumeration(SUBSCRIPTION_PERIODS, 'Subscription duration, such as ONE_MONTH or ONE_YEAR.'),
  familySharable: boolean('Enable Family Sharing. Apple may not allow this to be disabled after activation.'),
  reviewNote: nullableText('Notes for App Review; null clears the value.'),
  groupLevel: { type: 'integer', minimum: 1, description: 'Service level within the group. Level 1 has the highest service.' }
};
const offerFields = {
  duration: enumeration(SUBSCRIPTION_OFFER_DURATIONS, 'Duration of each offer period.'),
  offerMode: enumeration(SUBSCRIPTION_OFFER_MODES, 'Free trial, pay as you go, or pay up front.'),
  numberOfPeriods: { type: 'integer', minimum: 1, description: 'Number of offer periods. Valid combinations depend on the offer mode and duration.' },
  targetSubscriptionPlanType: planType
};

function tool(name: string, handler: keyof SubscriptionHandlers, description: string, properties: Record<string, Property>, required: string[]): Tool & { handler: keyof SubscriptionHandlers } {
  const readOnly = name.startsWith('list_') || name.startsWith('get_');
  return {
    name, handler, description,
    inputSchema: { type: 'object', properties, required, additionalProperties: false },
    annotations: { readOnlyHint: readOnly, destructiveHint: !readOnly, idempotentHint: readOnly, openWorldHint: true }
  };
}

export const subscriptionTools = [
  tool('list_subscription_groups', 'listSubscriptionGroups', 'List auto-renewable subscription groups for an app. Returns pagination links.', { appId: text('App ID.'), referenceName: text('Filter by internal reference name.'), limit }, ['appId']),
  tool('get_subscription_group', 'getSubscriptionGroup', 'Read a subscription group.', groupId, ['subscriptionGroupId']),
  tool('create_subscription_group', 'createSubscriptionGroup', 'Create an auto-renewable subscription group in an app.', { appId: text('App ID.'), referenceName: text('Internal group reference name.') }, ['appId', 'referenceName']),
  tool('update_subscription_group', 'updateSubscriptionGroup', 'Change a subscription group reference name.', { ...groupId, referenceName: text('Internal reference name.') }, ['subscriptionGroupId', 'referenceName']),
  tool('delete_subscription_group', 'deleteSubscriptionGroup', 'Delete a subscription group when Apple permits it. This can remove associated resources.', groupId, ['subscriptionGroupId']),
  tool('list_subscription_group_versions', 'listSubscriptionGroupVersions', 'List all metadata versions of a subscription group. Select the editable draft before localization writes.', { ...groupId, state: enumeration(SUBSCRIPTION_VERSION_STATES, 'Optional version state.') }, ['subscriptionGroupId']),
  tool('create_subscription_group_version', 'createSubscriptionGroupVersion', 'Create a subscription group metadata version when a new draft is needed. Inspect existing versions first.', groupId, ['subscriptionGroupId']),
  tool('list_subscription_group_localizations', 'listSubscriptionGroupLocalizations', 'List all localizations on a specific subscription group version.', groupVersionId, ['subscriptionGroupVersionId']),
  tool('create_subscription_group_localization', 'createSubscriptionGroupLocalization', 'Create a group localization on the selected draft version using the v2 API.', { ...groupVersionId, name: text('Localized display name.'), locale: text('Apple locale identifier, such as en-US.'), customAppName: nullableText('Custom app display name; null uses the app name.') }, ['subscriptionGroupVersionId', 'name', 'locale']),
  tool('update_subscription_group_localization', 'updateSubscriptionGroupLocalization', 'Update a group localization using the v2 API. Read it back through its version localization list.', { ...localizationId, name: text('Localized display name.'), customAppName: nullableText('Custom app name; null clears it.') }, ['localizationId']),
  tool('delete_subscription_group_localization', 'deleteSubscriptionGroupLocalization', 'Delete a subscription group localization using the v2 API.', localizationId, ['localizationId']),
  tool('list_subscriptions', 'listSubscriptions', 'List auto-renewable products in a subscription group. Returns pagination links.', { ...groupId, productId: text('Filter by product ID.'), name: text('Filter by reference name.'), state: enumeration(SUBSCRIPTION_STATES, 'Filter by product state.'), limit }, ['subscriptionGroupId']),
  tool('get_subscription', 'getSubscription', 'Read an auto-renewable subscription, including its current state and period.', subscriptionId, ['subscriptionId']),
  tool('create_subscription', 'createSubscription', 'Create an auto-renewable subscription in a group. This does not set price, availability, or submit for review.', { ...groupId, ...subscriptionFields, productId: text('Unique product ID. It cannot be changed after creation.') }, ['subscriptionGroupId', 'name', 'productId']),
  tool('update_subscription', 'updateSubscription', 'Update the subscription period, service level, reference name, review notes, or Family Sharing. Apple applies state restrictions.', { ...subscriptionId, ...subscriptionFields }, ['subscriptionId']),
  tool('delete_subscription', 'deleteSubscription', 'Delete an auto-renewable subscription when Apple permits it.', subscriptionId, ['subscriptionId']),
  tool('list_subscription_versions', 'listSubscriptionVersions', 'List all subscription metadata versions. Select the editable draft before localization writes.', { ...subscriptionId, state: enumeration(SUBSCRIPTION_VERSION_STATES, 'Optional version state.') }, ['subscriptionId']),
  tool('create_subscription_version', 'createSubscriptionVersion', 'Create a subscription metadata version when a new draft is needed. Inspect existing versions first.', subscriptionId, ['subscriptionId']),
  tool('list_subscription_localizations', 'listSubscriptionLocalizations', 'List all localizations for a specific subscription metadata version.', versionId, ['subscriptionVersionId']),
  tool('create_subscription_localization', 'createSubscriptionLocalization', 'Create a subscription localization on a selected draft version using the v2 API.', { ...versionId, name: text('Localized display name.'), locale: text('Apple locale identifier.'), description: nullableText('Localized description.') }, ['subscriptionVersionId', 'name', 'locale']),
  tool('update_subscription_localization', 'updateSubscriptionLocalization', 'Update a subscription localization using the v2 API. Read it back through its version localization list.', { ...localizationId, name: text('Localized name.'), description: nullableText('Localized description; null clears it.') }, ['localizationId']),
  tool('delete_subscription_localization', 'deleteSubscriptionLocalization', 'Delete a subscription localization using the v2 API.', localizationId, ['localizationId']),
  tool('list_subscription_price_points', 'listSubscriptionPricePoints', 'List all price points in one territory, optionally matching a customer price or payment plan.', { ...subscriptionId, territory, customerPrice: text('Non-negative decimal price, such as 4.99.'), planType }, ['subscriptionId', 'territory']),
  tool('list_subscription_price_equalizations', 'listSubscriptionPriceEqualizations', 'Read Apple equalized price points. For adjusted equalizations, supply both planType and upfrontPricePointId. This tool does not change prices.', { pricePointId: text('Base subscription price point ID.'), territory, planType, upfrontPricePointId: text('Up-front price point ID used for adjusted equalizations.') }, ['pricePointId']),
  tool('list_subscription_prices', 'listSubscriptionPrices', 'Read all current and scheduled subscription prices, with price points and territories.', { ...subscriptionId, territory, planType }, ['subscriptionId']),
  tool('set_subscription_price', 'setSubscriptionPrice', 'Create a price change in one territory. Does not automatically price other territories. Once effective, a change cannot simply be undone.', { ...subscriptionId, pricePointId: text('Price point ID returned by price lookup.'), territoryId: territory, startDate: calendarDate('YYYY-MM-DD start date, or null for immediate pricing.'), preserveCurrentPrice: boolean('Preserve the price for existing subscribers where supported.'), planType }, ['subscriptionId', 'pricePointId', 'territoryId']),
  tool('delete_subscription_price', 'deleteSubscriptionPrice', 'Delete a scheduled subscription price change when Apple permits it. Does not revert an effective price.', { subscriptionPriceId: text('Subscription price resource ID.') }, ['subscriptionPriceId']),
  tool('get_subscription_availability', 'getSubscriptionAvailability', 'Read all subscription payment plan availabilities and their complete territory lists.', subscriptionId, ['subscriptionId']),
  tool('set_subscription_availability', 'setSubscriptionAvailability', 'Create or replace the complete territory selection for one payment plan, preserving other plan types. Use excludeTerritoryIds: [] to select all territories.', { ...subscriptionId, planType, availableInNewTerritories: boolean('Whether to include new Apple territories automatically.'), territoryIds: { type: 'array', minItems: 1, uniqueItems: true, items: territory }, excludeTerritoryIds: { type: 'array', uniqueItems: true, items: territory } }, ['subscriptionId', 'planType', 'availableInNewTerritories']),
  tool('list_subscription_introductory_offers', 'listSubscriptionIntroductoryOffers', 'List all introductory offers, including free trials, optionally in one territory.', { ...subscriptionId, territory }, ['subscriptionId']),
  tool('create_subscription_introductory_offer', 'createSubscriptionIntroductoryOffer', 'Create a free trial or discounted introductory offer for one territory. Paid offers require a price point. Apple determines eligibility and valid period combinations.', { ...subscriptionId, ...offerFields, territoryId: territory, pricePointId: text('Price point in this territory; required for paid offers.'), startDate: calendarDate('Start date or null.'), endDate: calendarDate('End date or null.') }, ['subscriptionId', 'territoryId', 'duration', 'offerMode', 'numberOfPeriods']),
  tool('update_subscription_introductory_offer', 'updateSubscriptionIntroductoryOffer', 'Change only the end date of an introductory offer. Other attributes cannot be patched by this API.', { introductoryOfferId: text('Introductory offer ID.'), endDate: calendarDate('End date or null to clear it.') }, ['introductoryOfferId', 'endDate']),
  tool('delete_subscription_introductory_offer', 'deleteSubscriptionIntroductoryOffer', 'Delete an introductory offer.', { introductoryOfferId: text('Introductory offer ID.') }, ['introductoryOfferId']),
  tool('list_subscription_promotional_offers', 'listSubscriptionPromotionalOffers', 'List all promotional offers for a subscription. These are not redeemable offer codes.', subscriptionId, ['subscriptionId']),
  tool('get_subscription_promotional_offer', 'getSubscriptionPromotionalOffer', 'Read a subscription promotional offer.', { promotionalOfferId: text('Promotional offer ID.') }, ['promotionalOfferId']),
  tool('list_subscription_promotional_offer_prices', 'listSubscriptionPromotionalOfferPrices', 'List all territory prices for a promotional offer.', { promotionalOfferId: text('Promotional offer ID.') }, ['promotionalOfferId']),
  tool('create_subscription_promotional_offer', 'createSubscriptionPromotionalOffer', 'Create a promotional offer with explicit territory prices. offerCode is its StoreKit offer identifier, not a customer redemption code.', { ...subscriptionId, ...offerFields, name: text('Reference name.'), offerCode: text('Unique StoreKit promotional offer identifier.'), prices: offerPrice }, ['subscriptionId', 'name', 'offerCode', 'duration', 'offerMode', 'numberOfPeriods', 'prices']),
  tool('update_subscription_promotional_offer', 'updateSubscriptionPromotionalOffer', 'Replace the complete promotional offer price list. Other offer attributes cannot be patched by this API.', { promotionalOfferId: text('Promotional offer ID.'), prices: offerPrice }, ['promotionalOfferId', 'prices']),
  tool('delete_subscription_promotional_offer', 'deleteSubscriptionPromotionalOffer', 'Delete a subscription promotional offer.', { promotionalOfferId: text('Promotional offer ID.') }, ['promotionalOfferId']),
  tool('get_subscription_review_screenshot', 'getSubscriptionReviewScreenshot', 'Read the review screenshot and its delivery state for a subscription.', subscriptionId, ['subscriptionId']),
  tool('upload_subscription_review_screenshot', 'uploadSubscriptionReviewScreenshot', 'Upload a local PNG/JPEG through reserve, chunk upload, and checksum commit. Replacement deletes the old screenshot first and can leave it missing if upload fails.', { ...subscriptionId, filePath: text('Absolute local image path.'), replaceExisting: boolean('Explicitly replace the existing screenshot; default false.'), waitForProcessing: boolean('Wait up to 30 seconds for Apple delivery processing; default true.') }, ['subscriptionId', 'filePath']),
  tool('delete_subscription_review_screenshot', 'deleteSubscriptionReviewScreenshot', 'Delete a subscription review screenshot.', { screenshotId: text('Subscription review screenshot ID.') }, ['screenshotId']),
  tool('get_subscription_grace_period', 'getSubscriptionGracePeriod', 'Read the app-wide subscription billing grace period.', { appId: text('App ID.') }, ['appId']),
  tool('update_subscription_grace_period', 'updateSubscriptionGracePeriod', 'Update app-wide billing grace period settings. This affects subscriptions across the app.', { gracePeriodId: text('Grace period ID from get_subscription_grace_period.'), optIn: boolean('Enable production grace period.'), sandboxOptIn: boolean('Enable sandbox grace period.'), duration: enumeration(['THREE_DAYS', 'SIXTEEN_DAYS', 'TWENTY_EIGHT_DAYS'], 'Grace period duration.'), renewalType: enumeration(['ALL_RENEWALS', 'PAID_TO_PAID_ONLY'], 'Eligible renewal types.') }, ['gracePeriodId']),
  tool('submit_subscription_for_review', 'submitSubscriptionForReview', 'Submit a subscription metadata version through the unified Review Submissions workflow. The helper resolves the editable version and app when IDs are omitted; pass appId and subscriptionVersionId to make the target explicit.', { ...subscriptionId, appId: text('App ID; optional when it can be resolved from the subscription group.'), subscriptionVersionId: versionId.subscriptionVersionId, platform: enumeration(['IOS', 'MAC_OS', 'TV_OS', 'VISION_OS'], 'App platform.') }, ['subscriptionId']),
  tool('submit_subscription_group_for_review', 'submitSubscriptionGroupForReview', 'Submit subscription group metadata through the unified Review Submissions workflow. Pass appId and subscriptionGroupVersionId to make the target explicit.', { ...groupId, appId: text('App ID; optional when it can be resolved from the group.'), subscriptionGroupVersionId: groupVersionId.subscriptionGroupVersionId, platform: enumeration(['IOS', 'MAC_OS', 'TV_OS', 'VISION_OS'], 'App platform.') }, ['subscriptionGroupId'])
];

const schemaValidator = new AjvJsonSchemaValidator();
const argumentValidators = new Map(subscriptionTools.map(definition => [definition.name, schemaValidator.getValidator(definition.inputSchema)]));

export function validateSubscriptionToolArguments(name: string, args: unknown): void {
  const validate = argumentValidators.get(name);
  if (!validate) throw new McpError(ErrorCode.MethodNotFound, `Unknown subscription tool: ${name}`);
  const result = validate(args);
  if (!result.valid) throw new McpError(ErrorCode.InvalidParams, result.errorMessage);
}
