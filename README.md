# App Store Connect MCP Server

A [Model Context Protocol](https://modelcontextprotocol.io) server for the [App Store Connect API](https://developer.apple.com/documentation/appstoreconnectapi). It lets AI assistants manage apps, versions, localizations, screenshots, creative assets, in-app purchases, auto-renewable subscriptions, pricing and availability, App Review details, TestFlight, bundle IDs, devices, and users.

[![npm](https://img.shields.io/npm/v/@yunyang088/app-store-connect-mcp-server)](https://www.npmjs.com/package/@yunyang088/app-store-connect-mcp-server)

> Forked from [JoshuaRileyDev/app-store-connect-mcp-server](https://github.com/JoshuaRileyDev/app-store-connect-mcp-server) (archived).

## Setup

Create an API key in [App Store Connect → Users and Access → Integrations](https://appstoreconnect.apple.com/access/integrations/api), download the `.p8` file, and note the Key ID and Issuer ID.

Add the server to your MCP client config (e.g. `claude_desktop_config.json`):

```json
{
  "mcpServers": {
    "app-store-connect": {
      "command": "npx",
      "args": ["-y", "@yunyang088/app-store-connect-mcp-server"],
      "env": {
        "APP_STORE_CONNECT_KEY_ID": "YOUR_KEY_ID",
        "APP_STORE_CONNECT_ISSUER_ID": "YOUR_ISSUER_ID",
        "APP_STORE_CONNECT_P8_PATH": "/path/to/AuthKey_XXXXXXXXXX.p8"
      }
    }
  }
}
```

For Claude Code:

```bash
claude mcp add app-store-connect \
  -e APP_STORE_CONNECT_KEY_ID=YOUR_KEY_ID \
  -e APP_STORE_CONNECT_ISSUER_ID=YOUR_ISSUER_ID \
  -e APP_STORE_CONNECT_P8_PATH=/path/to/AuthKey_XXXXXXXXXX.p8 \
  -- npx -y @yunyang088/app-store-connect-mcp-server
```


## Tools

| Area | Tools |
| --- | --- |
| Apps | `list_apps`, `get_app_info`, `list_app_search_keywords` |
| Versions | `create_app_store_version`, `list_app_store_versions`, `get_app_store_version`, `update_app_store_version`, `set_app_store_version_build` |
| Builds & review submission | `upload_build`, `list_builds`, `update_build`, `set_app_store_version_build`, `submit_app_store_version_for_review` |
| Unified Review Submissions | `list_review_submissions`, `get_review_submission`, `list_review_submission_items`, `create_review_submission`, `add_review_submission_item`, `remove_review_submission_item`, `update_review_submission_item`, `update_review_submission_platform`, `submit_review_submission`, `cancel_review_submission`, `get_review_actor`, `list_review_actors` |
| Version localizations | `list_app_store_version_localizations`, `get_app_store_version_localization`, `create_app_store_version_localization`, `update_app_store_version_localization` |
| App info localizations (name / subtitle) | `list_app_info_localizations`, `create_app_info_localization`, `update_app_info_localization` |
| Screenshots | `list_app_screenshot_sets`, `create_app_screenshot_set`, `list_app_screenshots`, `upload_app_screenshot`, `delete_app_screenshot` |
| Asset Library (iOS 27 creative assets, iPhone Duo) | `get_asset_library_ref_data`, `list_asset_library_media`, `upload_asset_library_media`, `create_asset_placement`, `list_asset_placements`, `reorder_asset_placements` (app version, custom product page, or PPO treatment localization), `delete_asset_placement`, `delete_asset_library_media` |
| Custom Product Pages | `list_custom_product_pages`, `get_custom_product_page`, `create_custom_product_page` (copies an existing online product page through an App Store version or CPP template, then creates the initial version and locale with Apple's inline relationship payload), `update_custom_product_page`, `delete_custom_product_page`, `list_custom_product_page_versions`, `get_custom_product_page_version`, `create_custom_product_page_version`, `update_custom_product_page_version`, `list_custom_product_page_localizations`, `get_custom_product_page_localization`, `create_custom_product_page_localization`, `update_custom_product_page_localization`, `delete_custom_product_page_localization`, `list_custom_product_page_placements`, `list_custom_product_page_search_keywords`, `set_custom_product_page_search_keywords`, `remove_custom_product_page_search_keywords` |
| In-App Events | `list_app_events`, `get_app_event`, `create_app_event`, `update_app_event`, `delete_app_event`, `list_app_event_localizations`, `get_app_event_localization`, `create_app_event_localization`, `update_app_event_localization`, `delete_app_event_localization`, `list_app_event_placements` |
| Product Page Optimization | `list_product_page_optimizations`, `get_product_page_optimization`, `create_product_page_optimization`, `update_product_page_optimization`, `delete_product_page_optimization`, treatment and treatment-localization lifecycle tools, `promote_product_page_optimization_treatment` |
| In-app purchases | `list_in_app_purchases`, `get_in_app_purchase`, `create_in_app_purchase`, `update_in_app_purchase`, `delete_in_app_purchase`, `list_in_app_purchase_versions`, `create_in_app_purchase_version`, `submit_in_app_purchase_for_review` |
| In-app purchase localizations | `list_in_app_purchase_localizations`, `create_in_app_purchase_localization`, `update_in_app_purchase_localization`, `delete_in_app_purchase_localization` |
| In-app purchase version images | `list_in_app_purchase_version_images`, `get_in_app_purchase_version_image`, `upload_in_app_purchase_version_image`, `delete_in_app_purchase_version_image` |
| In-app purchase price, availability & review | `list_in_app_purchase_price_points`, `set_in_app_purchase_price`, `get_in_app_purchase_price_schedule`, `get_in_app_purchase_availability`, `set_in_app_purchase_availability`, `get_in_app_purchase_review_screenshot`, `upload_in_app_purchase_review_screenshot`, `delete_in_app_purchase_review_screenshot` |
| Subscription groups | `list_subscription_groups`, `get_subscription_group`, `create_subscription_group`, `update_subscription_group`, `delete_subscription_group`, `list_subscription_group_versions`, `create_subscription_group_version` |
| Subscription group localizations | `list_subscription_group_localizations`, `create_subscription_group_localization`, `update_subscription_group_localization`, `delete_subscription_group_localization` |
| Auto-renewable subscriptions | `list_subscriptions`, `get_subscription`, `create_subscription`, `update_subscription`, `delete_subscription`, `list_subscription_versions`, `create_subscription_version` |
| Subscription localizations | `list_subscription_localizations`, `create_subscription_localization`, `update_subscription_localization`, `delete_subscription_localization` |
| Subscription version images | `list_subscription_version_images`, `get_subscription_version_image`, `upload_subscription_version_image`, `delete_subscription_version_image` |
| Subscription prices & availability | `list_subscription_price_points`, `list_subscription_price_equalizations`, `list_subscription_prices`, `set_subscription_price`, `delete_subscription_price`, `get_subscription_availability`, `set_subscription_availability` |
| Introductory offers & free trials | `list_subscription_introductory_offers`, `create_subscription_introductory_offer`, `update_subscription_introductory_offer`, `delete_subscription_introductory_offer` |
| Promotional offers | `list_subscription_promotional_offers`, `get_subscription_promotional_offer`, `list_subscription_promotional_offer_prices`, `create_subscription_promotional_offer`, `update_subscription_promotional_offer`, `delete_subscription_promotional_offer` |
| Subscription review | `get_subscription_review_screenshot`, `upload_subscription_review_screenshot`, `delete_subscription_review_screenshot`, `submit_subscription_for_review`, `submit_subscription_group_for_review` |
| Subscription billing grace period | `get_subscription_grace_period`, `update_subscription_grace_period` |
| App Review information | `get_app_store_review_detail`, `create_app_store_review_detail`, `update_app_store_review_detail` |
| App Review attachments | `list_app_store_review_attachments`, `get_app_store_review_attachment`, `upload_app_store_review_attachment`, `delete_app_store_review_attachment` |
| App Clip review information | `get_app_clip_review_detail`, `create_app_clip_review_detail`, `update_app_clip_review_detail` |
| App Store release | `release_app_store_version`, `get_app_store_version_phased_release`, `create_app_store_version_phased_release`, `update_app_store_version_phased_release`, `delete_app_store_version_phased_release` |
| TestFlight App Review | `get_beta_app_review_detail`, `update_beta_app_review_detail`, `list_beta_app_review_submissions`, `get_beta_app_review_submission`, `submit_build_for_beta_review` |
| TestFlight build preparation | `list_beta_build_localizations`, `create_beta_build_localization`, `update_beta_build_localization`, `add_build_to_beta_groups` |
| Age rating & categories | `get_age_rating_declaration`, `update_age_rating_declaration`, `list_app_categories`, `get_app_info_categories`, `update_app_info_categories` |
| App price & availability | `list_territories`, `list_app_price_points`, `get_app_price_schedule`, `set_app_price_schedule`, `get_app_availability`, `set_app_availability`, `update_territory_availability` |
| TestFlight | `list_beta_groups`, `list_group_testers`, `add_tester_to_group`, `remove_tester_from_group`, `list_beta_feedback_screenshots`, `get_beta_feedback_screenshot` |
| Bundle IDs | `list_bundle_ids`, `get_bundle_id_info`, `create_bundle_id`, `enable_bundle_capability`, `disable_bundle_capability` |
| Devices & users | `list_devices`, `list_users` |
| Xcode | `list_schemes` |

Notes:

- Review submissions follow Apple's [version-based API workflow](https://developer.apple.com/documentation/appstoreconnectapi/migrating-in-app-purchase-metadata-to-v2): create or reuse a draft submission, add version items, then set `submitted: true`. A submission can contain up to 200 items.
- To withdraw a submission waiting for review, use `list_review_submissions` with `state: WAITING_FOR_REVIEW` to find its ID, then pass that ID as `reviewSubmissionId` to `cancel_review_submission`. This withdraws the entire submission, including all its items. If Apple returns `CANCELING`, use `get_review_submission` to check progress. [Apple's cancellation guide](https://developer.apple.com/help/app-store-connect/manage-submissions-to-app-review/remove-a-submission-from-review)
- For a submission with unresolved issues, list its items and correct their underlying metadata. Use `update_review_submission_item` with `action: resolve` for a corrected item or `action: remove` to remove it. Use `submit_review_submission` with the same submission ID when it is ready to resubmit.
- `add_review_submission_item` accepts all 17 item relationships defined by Apple's OpenAPI 4.6.1. Use an existing resource ID for each item. Custom Product Pages can be authored with the Custom Product Page tools and their Asset Library placements can be attached to each localization.
- In-App Events use `create_app_event`, localized metadata tools, and Asset Library placements with `placementType: EVENT_CARD_ASSET` or `EVENT_DETAILS_PAGE_ASSET`. Add the event to a Review Submission with `add_review_submission_item` using `appEvent`.
- Upload supporting files to the version's App Review information with `upload_app_store_review_attachment`. Check processing with `get_app_store_review_attachment` before submitting. Review correspondence and its reply attachments are handled in the [App Review message interface](https://developer.apple.com/help/app-store-connect/manage-submissions-to-app-review/reply-to-app-review-messages). Use Apple's contact forms for [appeals](https://developer.apple.com/help/app-review/after-submitting-for-review/appeal-to-the-app-review-board) or expedited review.
- `create_app_store_version` and `update_app_store_version` accept an explicit `reviewType` of `APP_STORE` or `NOTARIZATION`. Use `release_app_store_version` for a manually released App Store version in `PENDING_DEVELOPER_RELEASE`. Use `get_app_store_version` to check the resulting release state.
- For TestFlight external review, check the build's review detail and What to Test notes, add it to the intended beta groups, and use `submit_build_for_beta_review` if it needs review. Use the Beta App Review submission tools to check the result. [Apple's external testing workflow](https://developer.apple.com/help/app-store-connect/test-a-beta-version/invite-external-testers)
- `upload_build` uploads an existing signed `.ipa` or `.pkg` through Apple's Build Uploads API using the server's configured JWT. It does not build or sign the app. Supply the app ID, file path, platform, version string, and build number; it returns after Apple accepts the upload commit. Use `list_builds` later to check processing.
- For app name and subtitle updates, `update_app_info_localization` accepts `appId` + `locale` and resolves the editable app info used by a pending version. This avoids accidentally updating the live read-only localization.
- `upload_app_screenshot` handles the full reserve → upload → commit flow for a local PNG.
- `create_app_screenshot_set` expects display types with the `APP_` prefix, e.g. `APP_IPHONE_67`.
- Asset Library flow: `upload_asset_library_media` (reserve → upload → commit → wait for processing) → `create_asset_placement` on a version localization.
  - Product page header: `PRODUCT_PAGE_HEADER_ASSET`, 21:9 3840×1646 PNG. Search results: `APP_STORE_SEARCH_RESULTS_ASSET`, 3:2 up to 3840×2560. A 16:9 5244×2950 PNG universal asset fits both. Both use placement group `DEFAULT_PROFILE`, one per localization; upload with category `CREATIVE_ASSETS`.
  - iPhone Duo screenshots have no legacy `screenshotDisplayType`; upload with category `APP_SCREENSHOTS_AND_PREVIEWS` and place as `APP_SCREENSHOT` in group `IPHONE_DUO_PROFILE` (2853×2007 / 2034×1398, or portrait).
  - `get_asset_library_ref_data` returns the live specs and placement groups.
- When a new version is being prepared, the app has two app infos (live and editable). App info localization tools now resolve the editable one, so name/subtitle edits go to the version being prepared.
- In-app purchase flow: `create_in_app_purchase` → `create_in_app_purchase_localization` per locale → `list_in_app_purchase_version_images` / `upload_in_app_purchase_version_image` when a promotion image is needed → `list_in_app_purchase_price_points` (e.g. `territory: USA`, `customerPrice: "0.99"`) → `set_in_app_purchase_price` → `set_in_app_purchase_availability` → `upload_in_app_purchase_review_screenshot` → `submit_in_app_purchase_for_review`.
  - Since API 4.4.1, localizations and promotion images belong to an in-app purchase *version*. A new in-app purchase comes with version 1 in `PREPARE_FOR_SUBMISSION`; if only `inAppPurchaseId` is supplied, the localization tool finds or creates that draft version. All localization writes use v2 endpoints.
  - Price and availability tools replace the whole schedule / territory list. `excludeTerritoryIds: ["CHN"]` selects every territory except mainland China. Territory IDs in both lists are checked, so a typo such as `CN` is rejected instead of being ignored.
  - The first in-app purchase of each type must be submitted with an app version. Use the unified Review Submissions tools to add both versions to one draft submission before calling `submit_review_submission`.
- `set_app_availability` creates the app's availability once (`POST /v2/appAvailabilities`, every territory listed with `available` true/false). After it exists, use `update_territory_availability` with IDs from `get_app_availability`.
- `set_app_price_schedule` with `free: true` looks up the 0.00 price point in the base territory (default `USA`).
- Age rating and category tools resolve the app's editable app info when given `appId`.
- Auto-renewable subscription tools follow Apple's API 4.5.1 specification. Create a group and product, resolve their draft metadata versions, add localizations through v2, then configure prices, availability, offers, and a review screenshot. See the [subscription workflow](skills/app-store-connect-operations/references/subscriptions.md) for examples and state checks.
  - `subscriptionPeriod: ONE_MONTH` is a monthly subscription. Payment `planType: MONTHLY` means monthly installments under a 12-month commitment; use `UPFRONT` for payment in full. These are separate concepts.
  - Prices apply per territory. Read Apple's price point equalizations to price other territories; no tool silently applies a worldwide price change.
  - Availability replaces the territory set for one payment plan. It preserves the other plan types and rejects unknown territory IDs.
  - Introductory and promotional offers are supported. Offer redemption codes, win-back offers, and promotional signature generation are not included.
- Subscription and subscription group submissions use the unified Review Submissions workflow. For a first subscription, add the app version and subscription group version to the same draft submission when Apple requires it. A successful submission is not approval.

## Development

```bash
git clone https://github.com/yunyang088/app-store-connect-mcp-server.git
cd app-store-connect-mcp-server
npm install
npm run build   # compile TypeScript to dist/
npm start       # run the server on stdio
npm test        # build, check Apple request contracts, and test stdio discovery
```

## Support

If this project is useful to you, please consider starring the [GitHub repository](https://github.com/yunyang088/app-store-connect-mcp-server).

## License

MIT
