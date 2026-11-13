# Auto-renewable subscriptions

Use the bundled subscription tools for recurring products. Do not pass an auto-renewable subscription to the non-renewing in-app purchase tools. Discover actual schemas before calling a tool.

## Resolve or create the products

1. Resolve the app with `list_apps` and `get_app_info`.
2. Use `list_subscription_groups` to find the intended group. Create it with `create_subscription_group` only when needed. The reference name is internal; the customer-facing name belongs to a localization.
3. Use `list_subscriptions` with the group ID and product ID. Create the product with `create_subscription` only when it does not exist. Product IDs cannot be changed after creation.
4. Set the requested duration with `subscriptionPeriod`. Valid values are `ONE_WEEK`, `ONE_MONTH`, `TWO_MONTHS`, `THREE_MONTHS`, `SIX_MONTHS`, and `ONE_YEAR`. `groupLevel: 1` is the highest service level. Equal service with different durations can use the same level; do not infer an upgrade hierarchy from price alone.
5. Use `get_subscription` or `get_subscription_group` to read changes back. Family Sharing can be irreversible after activation; enable it only when requested.

Example monthly product arguments:

```json
{
  "subscriptionGroupId": "example-group-id",
  "name": "Pro Monthly",
  "productId": "com.example.app.pro.monthly",
  "subscriptionPeriod": "ONE_MONTH",
  "groupLevel": 1
}
```

## Localize draft metadata versions

Apple's v2 localization endpoints attach to a metadata version, not directly to the product or group.

- Find a group draft with `list_subscription_group_versions`, filtering by `PREPARE_FOR_SUBMISSION` when appropriate. Use `subscriptionGroupVersionId` to list or create its localizations.
- Find a product draft with `list_subscription_versions`. Use `subscriptionVersionId` for product localizations.
- Create a new metadata version only when an editable draft is needed and does not exist. Use `create_subscription_group_version` or `create_subscription_version`.
- Group localizations contain `name`, `locale`, and optional `customAppName`. Product localizations contain `name`, `locale`, and optional `description`.
- Update or delete an existing localization by its own `localizationId`. Read the version localization list back after a write. Do not reuse a localization ID from a replaced version.
- Subscription promotion images belong to the subscription version. Use `list_subscription_version_images`, `upload_subscription_version_image`, and `delete_subscription_version_image`; the upload uses the reserve, chunk upload, commit, and processing flow.

## Prices and territories

`subscriptionPeriod` describes the service duration. Payment `planType` describes how the customer pays:

- `UPFRONT`: the full price is paid up front. This includes ordinary recurring products that charge the full price each subscription period.
- `MONTHLY`: monthly installments under a 12-month commitment. Do not select this just because the user asks for a monthly subscription.

1. Use `list_subscription_price_points` with an explicit territory, such as `USA`, and the desired decimal `customerPrice`. Select the returned price point ID. Do not construct or decode opaque price point IDs.
2. Read current prices through `list_subscription_prices`. Use `set_subscription_price` for one territory, with the selected `pricePointId` and matching `territoryId`. Use `startDate: null` for an immediate price, or a valid `YYYY-MM-DD` date for a scheduled change. Set `preserveCurrentPrice` according to the user's intent for existing subscribers.
3. To price other territories, read `list_subscription_price_equalizations`. Ordinary equalizations use the base price point alone; adjusted equalizations require both `planType` and `upfrontPricePointId`. Review the returned territories and prices before writing each one. No tool silently prices all territories or rolls back a partly completed multi-territory operation.
4. Read `get_subscription_availability`. Set the full territory selection for one payment plan through `set_subscription_availability`, using `territoryIds` or `excludeTerritoryIds`. `excludeTerritoryIds: []` explicitly selects all territories. An omitted selection is rejected.
5. Availability writes create a missing plan or update the matching plan. They replace its territory selection and preserve other payment plans. Read availability and prices back.

An effective price change cannot simply be undone. `delete_subscription_price` removes a scheduled change only when Apple permits it. After an uncertain write response, inspect prices before retrying.

## Free trials and introductory offers

Use `list_subscription_introductory_offers` before creating an offer. For `create_subscription_introductory_offer`, choose the territory, `duration`, `numberOfPeriods`, and `offerMode`:

- `FREE_TRIAL`: no price point is required.
- `PAY_AS_YOU_GO` or `PAY_UP_FRONT`: supply a price point in that territory.

Offer duration and number of periods must form a combination Apple accepts. For a single free week, use `duration: ONE_WEEK` and `numberOfPeriods: 1`. Apple determines customer eligibility; creating a trial does not make every customer eligible.

Optional start and end dates use `YYYY-MM-DD`. An end date cannot precede the start date. The update tool can change only `endDate`; other introductory offer attributes cannot be patched by this API. Re-list after a write.

## Promotional offers

Use `list_subscription_promotional_offers`, `get_subscription_promotional_offer`, and `list_subscription_promotional_offer_prices` to inspect the existing offer and its full territory price list.

`create_subscription_promotional_offer` takes a reference `name`, an `offerCode`, duration, mode, period count, and explicit territory prices. `offerCode` is the StoreKit promotional offer identifier, not a customer redemption code. Each paid territory needs a matching price point. Free trial territory entries can omit it.

`update_subscription_promotional_offer` replaces the complete offer price list. It does not patch the name, duration, or mode. All entries are checked before the API write, but Apple still validates product state and offer rules. Re-read the offer and prices after changes.

StoreKit promotional signatures, redeemable offer code batches, and win-back offers are outside this implementation.

## Review screenshots, grace periods, and submission

- `upload_subscription_review_screenshot` accepts a local PNG or JPEG and performs reserve, chunk upload, and checksum commit. It waits for processing by default, with a bounded wait. Use `get_subscription_review_screenshot` to verify delivery state and `sourceFileChecksum` against the local MD5.
- `replaceExisting: true` deletes the previous screenshot first. Local format validation happens before deletion. If replacement then fails, inspect the current screenshot state before retrying; the previous screenshot may already be gone.
- `get_subscription_grace_period` reads the app-wide billing grace period. Update its returned ID only when the user intends an app-wide change. Production and sandbox opt-ins are separate settings.
- `submit_subscription_group_for_review` and `submit_subscription_for_review` add the selected metadata version to a unified Review Submission and submit it. Pass the explicit app and version IDs when a submission must contain several items.
- Use `create_review_submission`, `add_review_submission_item`, and `submit_review_submission` when an initial subscription requires an app version or a new group in the same submission. A successful submission is not approval.
- Read product and metadata version states after submission. A submitted subscription is not an approved subscription, and it does not prove a StoreKit purchase, renewal, restore, or offer redemption succeeded on a device.

## Verification boundary

These tools are implemented against [Apple's subscription API](https://developer.apple.com/documentation/appstoreconnectapi/subscriptions) and its 4.5.1 OpenAPI specification. Local tests verify API paths, request schemas, pagination, validation, and MCP registration. They do not establish that a particular Apple account can perform a write or that a product is purchasable. Report live Apple and device results separately.
