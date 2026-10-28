# Setup

## Requirements

- A local agent that can load `SKILL.md` and connect to an MCP server over stdio.
- Node.js 22 or later and npm. The server manifest accepts Node.js 18+, but Node.js 22+ is the recommended baseline for this package.
- An Apple Developer account with access to the target app and an App Store Connect team API key with the role required for the requested operations.
- Network access to Apple's API and upload hosts, and to the npm registry for dependency installation.

The ZIP includes `mcp-server/`, built from the accompanying project snapshot. It excludes credentials and installed dependencies. Keep the skill folder in a stable location. A hosted chat that cannot run a local stdio process needs a separate MCP deployment; this ZIP does not provide one.

## Install the bundled server

From the extracted skill folder:

```bash
npm ci --omit=dev --ignore-scripts --prefix ./mcp-server
```

Create a team API key in [App Store Connect integrations](https://appstoreconnect.apple.com/access/integrations/api). Save the `.p8` file outside this skill folder. Enter its path, Key ID, and Issuer ID in the MCP client's local configuration. Do not upload these values to a marketplace or include them in a shared package.

Adapt this config to the client's MCP settings. Replace all example paths and credential values locally:

```json
{
  "mcpServers": {
    "app-store-connect": {
      "command": "node",
      "args": ["/absolute/path/app-store-connect-operations/mcp-server/dist/src/index.js"],
      "env": {
        "APP_STORE_CONNECT_KEY_ID": "YOUR_KEY_ID",
        "APP_STORE_CONNECT_ISSUER_ID": "YOUR_ISSUER_ID",
        "APP_STORE_CONNECT_P8_PATH": "/absolute/path/AuthKey_YOUR_KEY_ID.p8"
      }
    }
  }
}
```

Use the absolute Node.js executable path if the client cannot find `node`. The key path must be readable by the server process. Reconnect the MCP client after changing its configuration. Discover tools and call `list_apps` as a read-only connection check.


## Data and permissions

The server reads a local `.p8` file to sign short-lived API tokens. It reads local files selected for upload and sends them to Apple's upload endpoints. API requests go to `api.appstoreconnect.apple.com`.

Terminal access is needed for installation. Local file reads are needed for the key and selected assets. Local file writes are needed for dependency installation and the release files the user asks to prepare. Browser access is optional for website-only steps. Xcode on macOS is needed only for the optional `list_schemes` tool or a separate native build workflow.

The package does not set up telemetry or require buyers to send their keys to its seller. The agent host and MCP client apply their own data policies.
