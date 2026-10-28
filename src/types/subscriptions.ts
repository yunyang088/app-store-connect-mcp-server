export const SUBSCRIPTION_PERIODS = ['ONE_WEEK', 'ONE_MONTH', 'TWO_MONTHS', 'THREE_MONTHS', 'SIX_MONTHS', 'ONE_YEAR'] as const;
export const SUBSCRIPTION_PLAN_TYPES = ['MONTHLY', 'UPFRONT'] as const;
export const SUBSCRIPTION_OFFER_MODES = ['PAY_AS_YOU_GO', 'PAY_UP_FRONT', 'FREE_TRIAL'] as const;
export const SUBSCRIPTION_OFFER_DURATIONS = ['THREE_DAYS', 'ONE_WEEK', 'TWO_WEEKS', 'ONE_MONTH', 'TWO_MONTHS', 'THREE_MONTHS', 'SIX_MONTHS', 'ONE_YEAR'] as const;
export const SUBSCRIPTION_VERSION_STATES = ['PREPARE_FOR_SUBMISSION', 'READY_FOR_REVIEW', 'WAITING_FOR_REVIEW', 'IN_REVIEW', 'ACCEPTED', 'APPROVED', 'REPLACED_WITH_NEW_VERSION', 'REJECTED', 'DEVELOPER_REJECTED'] as const;
export const SUBSCRIPTION_STATES = ['MISSING_METADATA', 'READY_TO_SUBMIT', 'WAITING_FOR_REVIEW', 'IN_REVIEW', 'DEVELOPER_ACTION_NEEDED', 'PENDING_BINARY_APPROVAL', 'APPROVED', 'DEVELOPER_REMOVED_FROM_SALE', 'REMOVED_FROM_SALE', 'REJECTED'] as const;

export type SubscriptionPeriod = typeof SUBSCRIPTION_PERIODS[number];
export type SubscriptionPlanType = typeof SUBSCRIPTION_PLAN_TYPES[number];
export type SubscriptionOfferMode = typeof SUBSCRIPTION_OFFER_MODES[number];
export type SubscriptionOfferDuration = typeof SUBSCRIPTION_OFFER_DURATIONS[number];

export interface SubscriptionAttributes {
  name?: string;
  productId?: string;
  subscriptionPeriod?: SubscriptionPeriod;
  familySharable?: boolean;
  reviewNote?: string | null;
  groupLevel?: number;
}

export interface SubscriptionOfferPrice {
  territoryId: string;
  pricePointId?: string;
}

export interface SubscriptionOfferAttributes {
  duration: SubscriptionOfferDuration;
  offerMode: SubscriptionOfferMode;
  numberOfPeriods: number;
  targetSubscriptionPlanType?: SubscriptionPlanType;
}
