---
name: app-store-connect-operations
description: Ship apps through the bundled App Store Connect MCP server. Use for app information, localizations, screenshots and creative assets, builds and review submission, TestFlight, in-app purchases, auto-renewable subscriptions and offers, pricing, availability, bundle IDs, and device or user lists.
license: MIT
metadata:
  compatibility: Requires a local MCP-capable agent, Node.js 22 or later, npm, and an App Store Connect team API key. See references/setup.md.
---

# App Store Connect Assistant

Use the App Store Connect MCP server to inspect and manage the user's apps and developer resources. The distribution includes the server runtime; the buyer supplies their own Apple account and API key. Cover the requested operation, from a read-only resource lookup to an authorized release submission.

## Connect

If the MCP server is not available, read [references/setup.md](references/setup.md). Never ask the user to paste a private key into chat. Installing this skill alone does not register or start the MCP server.

Discover the connected server's tools and input schemas. Tool names can have a client-specific prefix. Use the server connected to the intended Apple team. A tool that is absent from discovery is not available; do not invent it. Use the runtime included in this package.

## Resolve the target

1. Use `list_apps` and `get_app_info` to match the requested app by bundle ID and name. Do not guess resource IDs or select a different app with a similar name.
2. For a version-specific task, use `list_app_store_versions` to resolve the platform, version, and current state. Reuse the requested version when it exists. An account-level device, user, or bundle ID lookup does not require a release version.
3. Resolve build IDs, app info IDs, localization IDs, screenshot set IDs, and purchase IDs from responses. They are different resource types and are not interchangeable.
4. Read the current state before writing. Apply only the requested fields, locales, files, prices, and territories. Report a missing decision only when it changes the intended result.

Requests to inspect, audit, or draft authorize inspection and drafting. A request to submit a specific release authorizes the necessary submission steps. Continue within that scope without repeated permission questions. Do not treat skill activation as authority to submit a release, change prices, expire builds, remove testers, or delete assets.

## Choose the workflow

Read only the relevant section of [references/workflows.md](references/workflows.md):

- **Build upload and release submission:** upload an existing signed build, check processing when needed, select a valid build, check requirements, and submit when requested.
- **Localized metadata:** distinguish app name/subtitle from version description, keywords, and release notes.
- **Screenshots and creative assets:** upload local files, check processing, and verify their final placement.
- **Purchases, price, and availability:** resolve price points and preserve territory and schedule intent.
- **Auto-renewable subscriptions:** read [references/subscriptions.md](references/subscriptions.md) for groups, versioned localizations, periods, prices, plan availability, offers, review screenshots, grace periods, and submission.
- **TestFlight:** upload an existing build, resolve tester groups, and inspect beta feedback.
- **Developer resources and account lists:** inspect or create bundle IDs, manage their capabilities, list devices and users, or inspect local Xcode schemes.

## Verify and report

After a write, read the affected resource back when a read tool is available. Separate a successful API request from the final Apple state. If processing remains pending, report it as pending.

For uploads, list the resulting assets and check their delivery state. For screenshots, compare the returned `sourceFileChecksum` with the local file's MD5 when available. For submission, report the review submission ID and returned state, then read the version state again. `WAITING_FOR_REVIEW` means submitted, not approved or released.

Do not replay a create, delete, price replacement, or review submission after an uncertain network response. Inspect the resulting state first. For 401/403, check configuration and the key's role. For 409/422, inspect resource state and validation details. Stop repeated attempts when the same cause remains unresolved.

Report the target account or resource, completed actions, observed states, and remaining blockers. Include the app, platform, version, and build when relevant. State whether a result is API-verified, locally checked, or still unverified. Redact secrets, demo passwords, and tester contact details from public examples.

## Boundaries

- The server does not compile or sign an app binary. `upload_build` uploads an existing signed `.ipa` or `.pkg` through Apple's Build Uploads API; the configured App Store Connect JWT remains inside the server.
- Do not infer encryption declarations, age ratings, privacy answers, review credentials, or legal agreements from defaults. Use facts supplied by the user or project evidence.
- The tools do not cover every App Store Connect website action. Report unsupported requirements and the exact website step that remains.
- The first in-app purchase may require submission with an app version in the same Review Submission. Use the unified review submission tools or `submit_in_app_purchase_for_review`; a successful submission is not approval.
- Apple account eligibility, API roles, review decisions, and processing times remain outside this skill's control.
