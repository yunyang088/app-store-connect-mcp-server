# Workflows

Use the connected tool schemas for exact arguments. Examples below show tool arguments, not shell commands. Example IDs and filenames are illustrative.

## Release readiness and submission

### Build upload

1. Build and sign the `.ipa` or `.pkg` with the project's existing Xcode or CI workflow.
2. Call `upload_build` with the target `appId`, absolute `filePath`, `platform`, `cfBundleShortVersionString`, and `cfBundleVersion`. The server uses its configured App Store Connect JWT and never asks the agent to read or transmit the `.p8` file.
3. `upload_build` returns after Apple accepts the upload commit. It does not poll asynchronous processing. Use `list_builds` later to check whether the build is `VALID`, `PROCESSING`, `INVALID`, or `FAILED`.
4. If the returned build later reaches `VALID`, use `set_app_store_version_build` to attach it to a store version. Set export compliance with `update_build` when required.

1. Resolve the app and target version. List its localizations, review detail, age rating, categories, price schedule, and availability as relevant to the requested release. A missing optional field is not automatically a release blocker.
2. Call `list_builds` with `appId` and the requested `versionString` or `buildNumber`. Select an unexpired build whose `processingState` is `VALID`. This tool returns a limited result set; increase `limit` or narrow the filters if the target is absent. Do not infer absence from the default ten results.
3. Compare the selected build, current metadata, screenshots, review contact, demo account requirements, and requested release type with the user's intent. The API does not provide a complete website submission validator. Mark website-only checks as unverified until checked.
4. Create a version with `create_app_store_version` only when required. Use the release type requested by the user. If creation is needed and automatic versus manual release is unspecified, make this decision explicit before submission because it controls public release.
5. Attach the build using `set_app_store_version_build`. Use `update_build` for `usesNonExemptEncryption` only when supported by project facts or the user's declaration. Build attachment and compliance declaration are separate operations.
6. When submission is authorized, call `submit_app_store_version_for_review` with the resolved app ID, version ID, and platform. This operation can create or reuse a review submission, add the version, and submit it. Inspect existing review items and Apple validation errors if the submission cannot proceed.
7. Read `list_app_store_versions` and report the returned version state with the review submission result. A processed build, an attached build, a submitted release, an approved release, and a live release are separate milestones.

Example read-only build lookup:

```json
{
  "appId": "1234567890",
  "versionString": "2.0.0",
  "processingState": "VALID",
  "limit": 50
}
```

## Localized metadata

Two resource families hold different fields:

| Resource | Fields | Tools |
| --- | --- | --- |
| App info localization | Name, subtitle, privacy links | `list_app_info_localizations`, `create_app_info_localization`, `update_app_info_localization` |
| Version localization | Description, keywords, promotional text, support/marketing links, release notes | `list_app_store_version_localizations`, `get_app_store_version_localization`, `create_app_store_version_localization`, `update_app_store_version_localization` |

For app info tools, supplying `appId` lets the server resolve the editable app info. A live app and a draft release can have different app info IDs. For `update_app_info_localization`, supply `appId` and `locale` when possible; the server resolves the localization inside the editable app info. A direct `appInfoLocalizationId` remains supported for callers that already resolved the correct draft resource.

For existing version localizations, the update tool changes one `field` and `value` per call. Read back the same localization ID after the requested edits. Preserve locale identifiers returned by Apple, such as `zh-Hans`; do not replace them with internal translation keys such as `zh`.

Example version localization update:

```json
{
  "localizationId": "example-localization-id",
  "field": "whatsNew",
  "value": "Improved photo export and fixed startup errors."
}
```

## Screenshots and creative assets

### Standard screenshot sets

List sets for the exact version localization. Reuse the set for the intended display type, or create it with `create_app_screenshot_set`. Display type values need the `APP_` prefix, for example `APP_IPHONE_67`. Confirm current dimensions from Apple requirements or a relevant live specification before preparing files.

Call `upload_app_screenshot` with `appScreenshotSetId` and an absolute `filePath`. The handler reserves the resource, uploads its chunks, and commits its MD5 checksum. It does not wait for all Apple processing to finish. Use `list_app_screenshots` to check `assetDeliveryState` and the checksum. A completed HTTP upload does not establish that the screenshot is ready for submission.

Verify local files before upload: format, dimensions, intended locale, text, and actual rendered content. A valid PNG can still contain a blank screen. Do not delete existing screenshots merely because new files were uploaded. Delete only the assets covered by the user's replacement request, with suitable recovery copies when needed.

### Asset Library

1. Call `get_asset_library_ref_data` with the relevant `placementType` and platform. Use the live image/video specifications and placement groups rather than fixed dimensions in this guide.
2. Call `upload_asset_library_media`. Use category `CREATIVE_ASSETS` for product page/search creative assets, or `APP_SCREENSHOTS_AND_PREVIEWS` for screenshots/previews.
3. Inspect returned `state`, `stateDetails`, and `specId` when present. The handler has a bounded processing wait and can return a still-pending asset. Re-list pending media; do not upload duplicates to poll status.
4. Call `create_asset_placement` with exactly one media ID and one target localization. Product page header and search assets use placement types `PRODUCT_PAGE_HEADER_ASSET` and `APP_STORE_SEARCH_RESULTS_ASSET`. Discover valid groups from reference data.
5. Use `list_asset_placements` or `list_custom_product_page_placements` to verify the media is attached to the intended localization and group. Uploading into the library alone does not publish it on a product page.

For Custom Product Pages, use `create_custom_product_page`, create an editable version, create one localization per locale, and attach Asset Library placements to that localization. Use `list_custom_product_page_versions` to select a version in `PREPARE_FOR_SUBMISSION` before editing metadata. Add the version to a Review Submission with `add_review_submission_item` using `appCustomProductPageVersion`.

For In-App Events, create the event, add localized name and descriptions, then upload Asset Library media and attach placements with `EVENT_CARD_ASSET` or `EVENT_DETAILS_PAGE_ASSET`. Use `list_app_event_placements` to verify the localization. Submit the event with `add_review_submission_item` using `appEvent`.

iPhone Duo screenshots use Asset Library placement type `APP_SCREENSHOT` and group `IPHONE_DUO_PROFILE`, rather than a fabricated legacy screenshot display type. Confirm the group remains present in live reference data.

## Purchases, price, and availability

For an existing purchase, resolve it by product ID with `list_in_app_purchases` and `get_in_app_purchase`. For a new purchase, use `create_in_app_purchase` with the requested product type and ID, then add localizations, price, availability, and a review screenshot as needed.

Purchase localizations and promotion images belong to an in-app purchase version. Use `list_in_app_purchase_versions` to inspect drafts. The localization handler finds or creates a `PREPARE_FOR_SUBMISSION` version and uses only the v2 endpoint. Use the version image tools for promotion images.

Resolve a price point through `list_in_app_purchase_price_points` or `list_app_price_points`, with the intended territory and customer price. Do not calculate or guess price point IDs. Read the current schedule before replacement.

`set_in_app_purchase_price` and `set_in_app_purchase_availability` replace schedules or territory selections. Apply the full intended result, not a partial patch. Territory IDs come from `list_territories`; examples are `USA` and `CHN`, not `US` or `CN`. Use `excludeTerritoryIds` only when the user intends all territories except the exclusions.

For app availability, `set_app_availability` creates availability once. After it exists, get territory availability IDs from `get_app_availability`, then use `update_territory_availability`. Read back the affected territories and price schedule after changes.

These in-app purchase tools accept `CONSUMABLE`, `NON_CONSUMABLE`, and `NON_RENEWING_SUBSCRIPTION`. Auto-renewable products use the separate [subscription tools and workflow](subscriptions.md). For review, add the purchase version and any required app version to one Review Submission before submitting it.

## TestFlight

- Resolve groups with `list_beta_groups` and testers with `list_group_testers`. Tester additions and removals need user intent; do not turn a diagnostic request into invitations.

## Developer resources and account lists

- Use `list_bundle_ids` and `get_bundle_id_info` to resolve the exact identifier and platform. Use `create_bundle_id` only when registration is requested. Registering an identifier does not create a new App Store app record.
- Inspect the bundle ID's capabilities before using `enable_bundle_capability` or `disable_bundle_capability`. Apply only the requested capability change and read the bundle ID back. Disabling a capability can affect signing or services; it is not a routine step in a resource audit.
- `list_devices` and `list_users` provide account lists. Use returned filters and limits as supported by the discovered schemas. These tools do not register devices, invite users, or edit account roles. Report only the fields needed for the request; avoid publishing personal contact details or device identifiers.
- `list_schemes` inspects a selected local Xcode project or workspace. It needs Xcode on macOS, does not compile the project, and does not query a cloud build service.
- Keep account-level resource queries independent of release preparation. A request to list devices, inspect a bundle ID, or inspect tester feedback does not authorize a version submission or unrelated metadata edits.
