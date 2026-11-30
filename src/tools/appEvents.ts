import { ErrorCode, McpError, type Tool } from '@modelcontextprotocol/sdk/types.js';
import { AjvJsonSchemaValidator } from '@modelcontextprotocol/sdk/validation/ajv';
import {
  APP_EVENT_BADGES,
  APP_EVENT_PRIORITIES,
  APP_EVENT_PURPOSES,
  APP_EVENT_STATES,
  type AppEventHandlers
} from '../handlers/appEvents.js';

type Property = Record<string, unknown>;
const text = (description: string): Property => ({ type: 'string', minLength: 1, description });
const nullableText = (description: string): Property => ({ type: ['string', 'null'], description });
const enumeration = (values: readonly string[], description: string): Property => ({ ...text(description), enum: values });
const limit: Property = { type: 'integer', minimum: 1, maximum: 200, description: 'Page size.' };
const eventId = { appEventId: text('In-App Event ID.') };
const localizationId = { appEventLocalizationId: text('In-App Event localization ID.') };
const schedules: Property = {
  type: ['array', 'null'],
  items: {
    type: 'object', additionalProperties: false,
    properties: {
      territories: { type: 'array', minItems: 1, uniqueItems: true, items: text('Three-letter territory ID.') },
      publishStart: text('ISO 8601 publish start time.'), eventStart: text('ISO 8601 event start time.'), eventEnd: text('ISO 8601 event end time.')
    }, required: ['territories', 'publishStart', 'eventStart', 'eventEnd']
  }
};

function tool(name: string, handler: keyof AppEventHandlers, description: string, properties: Record<string, Property>, required: string[]): Tool & { handler: keyof AppEventHandlers } {
  const readOnly = name.startsWith('list_') || name.startsWith('get_');
  return { name, handler, description, inputSchema: { type: 'object', properties, required, additionalProperties: false }, annotations: { readOnlyHint: readOnly, destructiveHint: !readOnly, idempotentHint: readOnly, openWorldHint: true } };
}

const eventFields = {
  badge: { ...enumeration(APP_EVENT_BADGES, 'Event badge.'), type: ['string', 'null'] }, deepLink: nullableText('Deep link URI.'), purchaseRequirement: nullableText('Optional purchase requirement text.'), primaryLocale: nullableText('Primary locale.'), priority: { ...enumeration(APP_EVENT_PRIORITIES, 'Event priority.'), type: ['string', 'null'] }, purpose: { ...enumeration(APP_EVENT_PURPOSES, 'Event purpose.'), type: ['string', 'null'] }, territorySchedules: schedules
};

export const appEventTools = [
  tool('list_app_events', 'listAppEvents', 'List In-App Events for an app.', { appId: text('App ID.'), eventState: enumeration(APP_EVENT_STATES, 'Filter by event state.'), limit }, ['appId']),
  tool('get_app_event', 'getAppEvent', 'Read one In-App Event and its localizations.', eventId, ['appEventId']),
  tool('create_app_event', 'createAppEvent', 'Create an In-App Event. Add localizations and Asset Library placements before submitting it for review.', { appId: text('App ID.'), referenceName: text('Internal event reference name.'), ...eventFields }, ['appId', 'referenceName']),
  tool('update_app_event', 'updateAppEvent', 'Update In-App Event metadata and territory schedules.', { ...eventId, referenceName: nullableText('Internal reference name.'), ...eventFields }, ['appEventId']),
  tool('delete_app_event', 'deleteAppEvent', 'Delete an In-App Event and its metadata.', eventId, ['appEventId']),
  tool('list_app_event_localizations', 'listAppEventLocalizations', 'List localizations for an In-App Event.', { ...eventId, limit }, ['appEventId']),
  tool('get_app_event_localization', 'getAppEventLocalization', 'Read one In-App Event localization.', localizationId, ['appEventLocalizationId']),
  tool('create_app_event_localization', 'createAppEventLocalization', 'Create localized In-App Event metadata.', { ...eventId, locale: text('Apple locale identifier.'), name: nullableText('Event name.'), shortDescription: nullableText('Short description.'), longDescription: nullableText('Long description.') }, ['appEventId', 'locale']),
  tool('update_app_event_localization', 'updateAppEventLocalization', 'Update localized In-App Event metadata.', { ...localizationId, name: nullableText('Event name.'), shortDescription: nullableText('Short description.'), longDescription: nullableText('Long description.') }, ['appEventLocalizationId']),
  tool('delete_app_event_localization', 'deleteAppEventLocalization', 'Delete an In-App Event localization.', localizationId, ['appEventLocalizationId']),
  tool('list_app_event_placements', 'listAppEventPlacements', 'List Asset Library placements attached to an In-App Event localization.', { ...localizationId, limit }, ['appEventLocalizationId'])
];

const schemaValidator = new AjvJsonSchemaValidator();
const argumentValidators = new Map(appEventTools.map(definition => [definition.name, schemaValidator.getValidator(definition.inputSchema)]));

export function validateAppEventToolArguments(name: string, args: unknown): void {
  const validate = argumentValidators.get(name);
  if (!validate) throw new McpError(ErrorCode.MethodNotFound, `Unknown app event tool: ${name}`);
  const result = validate(args);
  if (!result.valid) throw new McpError(ErrorCode.InvalidParams, result.errorMessage);
}
