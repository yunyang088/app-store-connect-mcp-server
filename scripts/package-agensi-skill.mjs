import { cp, mkdir, mkdtemp, readFile, readdir, stat, writeFile } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const skillName = 'app-store-connect-operations';
const manifest = JSON.parse(await readFile(join(root, 'package.json'), 'utf8'));

execFileSync('npm', ['run', 'build'], { cwd: root, stdio: 'inherit' });
await mkdir(join(root, 'build'), { recursive: true });
const output = await mkdtemp(join(root, 'build', 'agensi-'));
const skill = join(output, skillName);
await cp(join(root, 'skills', skillName), skill, {
  recursive: true,
  filter: (source) => !basename(source).startsWith('.') && basename(source) !== '__pycache__'
});
await cp(join(root, 'LICENSE'), join(skill, 'LICENSE'));

const server = join(skill, 'mcp-server');
await mkdir(server, { recursive: true });
await cp(join(root, 'dist', 'src'), join(server, 'dist', 'src'), {
  recursive: true,
  filter: async (source) => (await stat(source)).isDirectory() || source.endsWith('.js')
});
await cp(join(root, 'LICENSE'), join(server, 'LICENSE'));
await writeFile(join(server, 'README.md'), `# App Store Connect MCP Runtime

This local runtime is included with App Store Connect Assistant.

## Install

From this mcp-server directory, run:

\`\`\`bash
npm ci --omit=dev --ignore-scripts
\`\`\`

Configure your MCP client to run Node.js with the absolute path to dist/src/index.js.
Set APP_STORE_CONNECT_KEY_ID, APP_STORE_CONNECT_ISSUER_ID, and APP_STORE_CONNECT_P8_PATH in the client's private local environment settings.

See [the setup reference](../references/setup.md) for a complete local client configuration.
See [the workflow reference](../references/workflows.md) for supported operations.

Use the runtime included in this download. No separate MCP server download is required.
The included software is provided under the MIT license. See LICENSE for the upstream and fork notices.
`);
await writeFile(join(server, 'package.json'), `${JSON.stringify(manifest, null, 2)}\n`);
const lock = JSON.parse(await readFile(join(root, 'package-lock.json'), 'utf8'));
lock.version = manifest.version;
lock.packages[''].version = manifest.version;
await writeFile(join(server, 'package-lock.json'), `${JSON.stringify(lock, null, 2)}\n`);
// Refresh compatible dependency fixes in the distribution copy only.
execFileSync('npm', ['audit', 'fix', '--package-lock-only', '--omit=dev', '--ignore-scripts'], {
  cwd: server,
  stdio: 'inherit'
});

// Copy only explicit distribution files. Never archive the working directory.
async function filesUnder(directory, prefix = '') {
  const files = [];
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const relative = prefix ? `${prefix}/${entry.name}` : entry.name;
    if (entry.isSymbolicLink()) throw new Error(`Symlink is not allowed: ${relative}`);
    if (entry.isDirectory()) files.push(...await filesUnder(join(directory, entry.name), relative));
    else files.push(relative);
  }
  return files.sort();
}
const files = await filesUnder(skill);
if (files.some((file) => /(^|\/)(\.env(?:\.|$)|\.git|node_modules)|\.(p8|pem|key|log)$/i.test(file))) {
  throw new Error('The package contains an excluded file.');
}
const archive = join(output, `${skillName}-${manifest.version}.zip`);
execFileSync('zip', ['-q', archive, ...files], { cwd: skill });
const size = (await stat(archive)).size;
if (size > 50 * 1024 * 1024) throw new Error('The archive exceeds the 50 MB upload limit.');
console.log(JSON.stringify({ archive, skill, serverVersion: manifest.version, files: files.length, bytes: size }, null, 2));
