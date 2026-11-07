# Agensi listing

Inspected: 2026-10-28 (Asia/Singapore).
Source: https://www.agensi.io/dashboard/submit

## Submission fields

| Field | Observed requirement | Prepared value or next action |
| --- | --- | --- |
| Skill ZIP | Required; maximum 50 MB; must include `SKILL.md`; frontmatter can populate fields | ZIP built with `node scripts/package-agensi-skill.mjs` |
| Skill logo | Square recommended, 512 x 512; maximum 5 MB; no required marker observed | Optional; supply a logo before publishing if available |
| Skill Name | Required; maximum 60 characters | App Store Connect Assistant |
| Summary | Required; maximum 300 characters | Copy below |
| Full Description | Required; Markdown editor and preview | Copy below |
| Demo request | Realistic buyer prompt; no required marker observed | Copy below |
| Demo result | Complete result; page recommends 700+ characters | Copy below; based on local package verification |
| Compatibility Note | Optional text | Copy below |
| Pricing Model | Required: Free, One-time, or Subscription | One-time, confirmed by seller |
| One-time price | Required for One-time; USD; minimum $1 | $5, confirmed by seller |
| Subscription price | Required for Subscription; minimum $5/month; optional annual billing | Not recommended for this initial downloadable package |
| Categories | Recommended; up to 3; first is primary | Mobile Development; Workflow Automation; APIs & Backend |
| Tags | Recommended | app-store-connect, ios, mcp, app-release, localization, testflight |
| Use cases | Recommended; discovery only | Audit App Store release readiness; update localized listings; upload screenshots; submit an authorized release |
| Required tools & software | Recommended; one item per line | Copy below |
| Tools Used | Checkboxes | Terminal / Shell; Read Files; Write Files; Network Access; Environment Variables. Browser is optional for website-only steps |
| Needs access to | Service selector and optional domain | Select Apple/App Store Connect if available; otherwise add `appstoreconnect.apple.com` and `api.appstoreconnect.apple.com` |
| File Scopes | Glob patterns | Selected skill install directory; buyer-selected `.p8` key path; selected asset paths; requested report output paths. Do not declare unrestricted home access |
| Permission Notes | Optional text | Copy below |
| Known Limitations | Recommended | Copy below |
| FAQ | Recommended; site says it generates FAQs after approval if empty | Copy below |
| Screenshots | Optional; up to 6; maximum 10 MB each | Use a redacted real result or setup walkthrough; none generated in this task |
| Demo video URL | Optional; YouTube or Loom | Leave blank until a recording exists |
| Documentation URL | Optional | Use the setup and workflow references included in the ZIP |

Updated on 2026-10-28. The original listing was approved and is Live at a one-time price of $5.00. The 1.5.0 replacement ZIP was saved and resubmitted through the review dialog; the site states that the current approved file stays live during replacement review. The site estimates admin review at 24-48 hours. This is an estimate, not a guaranteed service time. The pricing form showed $3.50 earnings after a 30% platform fee.

## Name

App Store Connect Assistant

## Summary

Ship App Store apps with your AI agent: metadata, screenshots, builds, TestFlight, in-app purchases, and auto-renewable subscriptions. Includes 122 MCP tools, a local server runtime, and practical workflows for pricing, offers, build uploads, and review submission.

## Full description

### Ship your app from your AI agent

Use your own App Store Connect account to prepare releases, manage store content, configure purchases and subscriptions, and work with TestFlight. This package combines a reusable agent skill, task-specific operating guidance, and the App Store Connect MCP server runtime. It includes 122 tools focused on shipping apps, including direct build upload.

### What you can do

- Audit the requested app, platform, version, builds, localized metadata, screenshots, and review details.
- Update descriptions, keywords, release notes, names, and subtitles in the correct localization resources.
- Upload screenshots and creative assets, check Apple processing, and verify their placement.
- Prepare supported in-app purchase products, localizations, price schedules, availability, and review screenshots.
- Inspect TestFlight groups and beta feedback.
- Configure auto-renewable subscription groups and products, localized names, billing periods, territory prices, free trials, promotional offers, and billing grace periods.
- Attach a processed build and submit a specific release for App Review when you request it.
- Inspect or register bundle IDs and manage their capabilities.
- List account devices and users, and inspect local Xcode schemes when Xcode is available.

### What is included

- `SKILL.md`: task routing, target resolution, scope control, and verification rules.
- Setup guidance for a local MCP client and your own Apple API key.
- Detailed workflows for app operations, release readiness, metadata, assets, purchases, subscriptions, TestFlight, and developer resources.
- The bundled App Store Connect MCP server runtime, package manifest, dependency lock, and MIT notices.

### Built for verifiable results

The workflow separates an uploaded build from a valid build, build attachment, review submission, approval, and public release. The server uploads an existing signed `.ipa` or `.pkg` through Apple's Build Uploads API and returns as soon as Apple accepts the upload commit. Later build processing is checked explicitly with the build tools.

### Requirements and scope

You need a local agent with SKILL.md and stdio MCP support, Node.js 22 or later, npm, and your own App Store Connect team API key with suitable permissions. No Apple credentials are included. The skill does not compile or sign app binaries. It can upload an existing signed `.ipa` or `.pkg` through the App Store Connect Build Uploads API, and it does not guarantee App Review approval. It covers the functions implemented by the bundled server, rather than every App Store Connect API endpoint. Device and user tools are read-only lists; redeemable offer code batches, win-back offers, and StoreKit promotional signature generation are not included.

The underlying MCP server is MIT-licensed open-source software derived from Joshua Riley's project and maintained in this fork. This paid download packages the runtime with the App Store Connect skill and workflow references. The included software remains under its MIT terms. The purchase does not include an Apple membership, hosted MCP service, or a promise of ongoing support or updates.

## Demo request

Check whether the included App Store Connect MCP server starts and exposes its app, metadata, TestFlight, purchase, subscription, and release tools. Show the available workflows, explain what I need to connect my own Apple account, and state what has and has not been verified. Do not call Apple's API or change any app.

## Demo result

### Local package check

The bundled App Store Connect MCP server started over stdio and completed an MCP connection. Tool discovery found 122 tools and reported server version 1.6.1. The 46 subscription tools were checked against Apple API 4.5.1 request contracts, and 62 local tests passed. Build upload request and commit flows were checked locally with a fake App Store Connect client; the upload tool returns without polling asynchronous processing.

| Workflow | Tool availability |
| --- | --- |
| Resolve your app and release | `list_apps`, `get_app_info`, `list_app_store_versions` |
| Inspect and attach a build | `list_builds`, `set_app_store_version_build` |
| Edit localized store content | App info and version localization tools |
| Upload store screenshots | `upload_app_screenshot` and screenshot set tools |
| Use the Asset Library | Reference data, media upload, and placement tools |
| Submit a requested release | `submit_app_store_version_for_review` |
| Bundle IDs and capabilities | List, inspect, register, enable, and disable tools |
| Account device and user lists | `list_devices`, `list_users` |
| Auto-renewable subscriptions | Groups, products, versioned localizations, periods, prices, availability, offers, review screenshots, and grace periods |

The skill's documented tool names were checked against the bundled server's discovered tool list. Dependencies installed from the distribution lock file.

### Connect your account

1. Keep the extracted skill in a stable local folder.
2. Install the bundled server's dependencies as described in the setup reference.
3. Create or select your own App Store Connect team API key.
4. Add the Key ID, Issuer ID, and local `.p8` path to your MCP client's private configuration.
5. Reconnect the client, discover the tools, and ask the agent to list your apps.

### Verification boundary

This result is a local installation and MCP tool-discovery check. It used dummy configuration and did not read a private key, call Apple's API, access an Apple account, upload screenshots, or submit an app. Apple permissions, metadata completeness, upload processing, and review submission must be verified against your own account when you use those workflows.

## Compatibility note

Requires a local agent with SKILL.md support and a configurable stdio MCP client, plus Node.js 22+, npm, and your own App Store Connect team API key. MCP registration is separate from skill installation. Client-specific settings may differ. Cloud-only agents need a separate deployment. Live Apple operations depend on API roles and account eligibility. Xcode/macOS is optional for scheme inspection and separate app build workflows.

## Required tools & software

```text
Local AI agent with SKILL.md and stdio MCP support
Node.js 22 or later and npm
Apple Developer account with App Store Connect access
App Store Connect team API key with suitable permissions
```

## Permission notes

Terminal and local file writes are needed to install dependencies in the selected skill directory. The MCP process reads your selected local `.p8` key to sign API tokens, and reads asset files that you ask it to upload. Network access is needed for dependency installation, Apple API requests, and asset upload endpoints. Local file writes are limited to the selected install directory and files requested for release preparation. Keep credentials in your local MCP configuration; do not include them in uploaded ZIPs or public demos. Browser access is only needed for unsupported website steps.

## Known limitations

- Requires your own Apple account and App Store Connect team API key with suitable permissions.
- Covers the implemented MCP tools; device and user lists are read-only. Offer code batches and win-back offers are not included.
- Does not build or sign app binaries. `upload_build` uploads an existing signed `.ipa` or `.pkg` through Apple's Build Uploads API. Some agreements and initial in-app purchase steps require Apple's website.
- Apple controls processing, review, and approval; results and processing times are not guaranteed.

## FAQ

### Do I need to share my Apple API key with the seller?

No. Configure your own Key ID, Issuer ID, and local `.p8` path in your MCP client. The server reads the key locally to sign API tokens. Do not upload your key to the marketplace or include it in support screenshots.

### Does this build the app or guarantee approval?

No. Build and sign the binary with your existing release tools. `upload_build` can upload the signed `.ipa` or `.pkg` and return as soon as Apple accepts the upload commit; use the build tools later to check processing. Apple controls review and approval.

### What does the paid package add if the MCP server is open source?

It packages the MCP runtime with a reusable release skill, setup instructions, task-specific workflows, and verification guidance. The MCP code remains MIT-licensed, with the upstream and fork notices included.

### Which agents can use it?

Local agents that support SKILL.md and configurable stdio MCP connections can use the package. The client must be able to launch Node.js and access your selected local files. Agent-specific installation and permission settings still apply; every marketplace-listed agent has not been independently tested here.

### Are updates or a hosted service included?

The initial listing is for the downloadable package. It includes no hosted server, Apple account, or promise of ongoing support or future updates.

## Submission outcome

- Name: App Store Connect Assistant.
- Price: one-time $5.00, confirmed by the seller.
- Status: the product remains Live. The 1.5.0 replacement ZIP was resubmitted; the editor reload confirms the new filename and metadata are persisted.
- Logo and one package verification screenshot uploaded. No fabricated Apple account results were used.
- Known limitations reduced to four points.
- Public MCP package installation alternatives removed from the skill and bundled README. Installation uses the local runtime included in the ZIP.
- Optional external documentation and demo video URLs were left empty. Setup and workflow references are included in the ZIP.
- Creator Studio: https://www.agensi.io/dashboard#my-skills
- Final uploaded archive: `build/agensi-mHO2W9/app-store-connect-operations-1.5.0.zip`.

## Package verification

Executed locally on 2026-10-28:

- TypeScript build passed.
- Skill frontmatter validation passed with the skill-creator validator.
- ZIP integrity check passed: 46 files, 103,748 bytes, with `SKILL.md` at the archive root.
- Upstream and fork MIT notices are included. No `.p8` file, `.env` file, installed dependencies, or repository history is included.
- Distribution dependency installation passed with `npm ci --omit=dev --ignore-scripts`.
- Dependency fixes were applied within the existing version ranges to the distribution lock file only. The project's existing manifest and lock file were not changed by this task. The final production dependency audit reported 0 vulnerabilities at check time; this is not a complete security assessment.
- The final runtime completed an MCP connection and tool discovery using its installed SDK: 122 tools, including 46 auto-renewable subscription tools and direct build upload. Deprecated vendor-number configuration does not re-enable removed reporting tools.
- Tool names used in the skill references match the discovered tools.
- `git diff --check` passed. Pre-existing tracked and untracked work was preserved.
- No live Apple account operations were run during package verification. The original Agensi listing was approved; the replacement package was saved and resubmitted for review.

Archive SHA-256:

```text
7ce71daffd05ce7288c5d3ec7ecdd575beadd76cd35bee8046339f8226a29fb8
```

## Privacy review of the uploaded archive

All 46 archive entries were inspected. Automated content checks found no local user paths, email addresses, private keys, credential literals, common token formats, private IPv4 addresses, or UUID account identifiers. Fixed numeric examples were reviewed; a non-generic App ID in a tool description was replaced with a generic example. The only phone-shaped text is the fictional schema example `+1 555 0100`.

Hidden files, including Finder metadata, are excluded by the packaging script. No private key files, environment files, logs, installed dependencies, or repository history are included. MIT copyright names and public project attribution remain, as agreed. Dependency manifests and lock files contain public package metadata and registry URLs; the buyer instructions do not direct users to install a separate public MCP package.

The final package passed dependency installation, all 58 tests against its bundled runtime and installed SDK, and MCP discovery/input validation checks. No Apple API writes were made during these checks. No claim is made that pattern scanning is a complete security assessment.

## Version 1.5.0 update

- Added 46 auto-renewable subscription tools, including versioned metadata localizations, payment-plan availability, pricing, introductory/promotional offers, review screenshots, billing grace periods, and review submissions.
- Removed eight sales, finance, and analytics reporting tools, their handlers/types, and vendor-number configuration.
- Kept 121 shipping tools and the one-time $5 price.
- Required tools now have four lines: a local AI agent with SKILL.md/stdio MCP support, Node.js/npm, an Apple Developer account with App Store Connect access, and a team API key. Optional and duplicate runtime entries were removed from the listing.
- Removed obsolete report file scope and public registry service badge. The included runtime still installs its ordinary dependencies through npm.
- Updated the product demo, FAQ, use cases, and verification screenshot to the shipping scope.
- The 1.5.0 ZIP has 46 entries and excludes credentials, local user paths, Finder metadata, tests, installed dependencies, and repository history. Automated privacy checks found no private data patterns; MIT/public project attribution remains.
- Website evidence: the replacement was submitted through Final review before submission, navigation returned to Creator Studio, and a fresh edit load showed the persisted 1.5.0 ZIP and four required tool lines. Creator Studio continues to show the product as Live. A separate approval for the replacement file was not observed.
