# Diplodoc Platform - Development Guide

This is the root repository for Diplodoc Platform development. It contains all packages, extensions, and tools needed for contributing to the platform.

## Prerequisites

- **Node.js >=24**
- **npm >=11.5.1**
- **Git**

## Quick Start

1. **Clone and setup**
   ```bash
   git clone https://github.com/diplodoc-platform/diplodoc.git
   cd diplodoc
   npm run bootstrap
   ```

2. **Start development**
   ```bash
   npm run watch
   ```

That's it! The `bootstrap` command will initialize git submodules, install dependencies, reset packages, and build the CLI.

The `watch` command starts a complete development environment:
- Builds the CLI and all packages
- Starts documentation build process
- Serves documentation on http://localhost:3001
- Watches for file changes and automatically rebuilds
- Restarts documentation when CLI changes are detected

Once running, you can:
- Edit code in `packages/` or `extensions/` directories
- Changes will be automatically detected and rebuilt
- View live documentation at http://localhost:3001/ru/syntax/tabs
- Check the terminal output for build status and any errors
- Start with the main CLI package in `packages/cli/` for core functionality
- Or explore extensions in `extensions/` for specific features

## Main Commands

- **`npm run bootstrap`** - Full project setup (git submodules, dependencies, reset, build CLI)
- **`npm run watch`** - Start complete development environment with hot reloading
- **`npm run build`** - Build testpack
- **`npm run test`** - Run testpack tests
- **`npm run reset`** - Clean and reset everything
- **`npm run deps`** - Install dependencies only

## Reproduce the public browser check

The [PR workflow](.github/workflows/e2e-pr.yaml) reports
`Public browser testpack gate` on every pull request. It compares the PR head
with its merge base and calls [E2E Tests](.github/workflows/e2e-tests.yaml)
on the GitHub merge commit for package, extension, infra, testpack or E2E
setup changes. Only a successful selection with no matching paths allows a
skipped browser run. E2E Tests also runs on pushes to `master` and supports
manual and reusable runs. Each browser job uploads
`e2e-source.json` with the metapackage commit and any exact candidate override.
The metapackage commit records the default submodule pins.

Use a fresh checkout. Set `METAPACKAGE_SHA` to the value from `e2e-source.json`
before running these commands:

```sh
set -e
git clone https://github.com/diplodoc-platform/diplodoc.git
cd diplodoc
git fetch --no-tags origin "$METAPACKAGE_SHA"
git checkout --detach FETCH_HEAD
test "$(git rev-parse HEAD)" = "$METAPACKAGE_SHA"
git -c 'url.https://github.com/.insteadOf=git@github.com:' submodule update --init --recursive
```

For a CLI candidate (PR head or release event commit), set `CLI_SHA` to
`candidate.sha` from the artifact. Use Node.js 24 and the independent CLI
and testpack lockfiles. The CLI lockfile selects the client version. From the
metapackage root, run:

```sh
set -e
git -C packages/cli fetch --no-tags https://github.com/diplodoc-platform/cli.git "$CLI_SHA"
git -C packages/cli checkout --detach FETCH_HEAD
test "$(git -C packages/cli rev-parse HEAD)" = "$CLI_SHA"
npm ci --prefix packages/cli --no-workspaces --ignore-scripts
npm ci --prefix devops/testpack --no-workspaces --ignore-scripts
npm run --prefix packages/cli --no-workspaces build
npm run --prefix devops/testpack --no-workspaces build
cd devops/testpack
node ../../packages/cli/build/index.js build -i docs/input -o docs/output
node_modules/.bin/playwright install --with-deps chromium
export CI=true PR_SHA="$CLI_SHA" TESTPACK_ROOT="$PWD"
export CANDIDATE_CORPUS="$PWD/docs/output" BROWSER_ARTIFACTS="$PWD/.playwright/cli"
mkdir -p "$BROWSER_ARTIFACTS"
node scripts/candidate-browser.js
node_modules/.bin/playwright test --config "$BROWSER_ARTIFACTS/candidate-playwright.config.ts" \
  --update-snapshots=none --output .playwright/result
```

Append `--grep '<test title>'` to that last command to isolate a failure.
Check `.playwright/cli/candidate-browser.json` for the SHA and corpus digest,
`.playwright/cli/playwright-report/index.html` for the report and
`.playwright/cli/browser-results.json` for the JSON results.

For metapackage and other workspace runs, use the following commands instead.
For a non-CLI candidate, first fetch and check out `candidate.sha` in
`candidate.path`. A manual branch override uses the current tips of the
selected branches when it runs. The testpack must resolve the workspace CLI,
and the CLI must load the client manifest from the workspace.

```sh
npm install
npm run reset -- -u -q
npx playwright install chromium
npm run build
npm rebuild @diplodoc/cli --ignore-scripts
node -e "
  const assert = require('node:assert/strict');
  const cli = require.resolve('@diplodoc/cli', {paths: ['./devops/testpack']});
  assert.equal(cli, require.resolve('./packages/cli/build/index.js'));
  const manifest = require.resolve('@diplodoc/client/manifest', {paths: ['./packages/cli/scripts']});
  assert.ok(manifest.startsWith(process.cwd() + '/packages/client/'), 'Unexpected client: ' + manifest);
"
CI=true npm run test
```

On Linux without the browser system libraries, use
`npx playwright install --with-deps chromium` in the setup above.

The workflow uploads `test-results` when Playwright completes successfully or
fails. For workspace runs, open `devops/testpack/.playwright/html/index.html` or inspect
`.playwright/json/results.json` and `.playwright/result/` in the testpack
directory. After building, use `npm exec --workspace=@diplodoc/testpack --
playwright test --grep '<test title>'` to rerun a particular case.

These runs cover the public `@diplodoc/testpack` corpus. Migration compatibility
and coverage across viewer targets require the shared migration scenarios and
their separate coverage report.

## Project Structure

This is a monorepo with the following structure:

- **`packages/`** - Core Diplodoc packages
- **`extensions/`** - Platform extensions (algolia, cut, mermaid, page-constructor, etc.)
- **`devops/`** - DevOps tools and configurations (including testpack for development)
- **`scripts/`** - Build and development scripts
- **`docs/`** - Documentation source files

## Additional Commands

### Git Submodules Management
```bash
npm run check-submodules    # Check submodules status
npm run add-submodules      # Add/remove submodules
npm run git:init           # Initialize git configuration
npm run git:apply          # Apply git changes
npm run git:head           # Apply git changes from master (unsafe)
```

### Development Tools
```bash
npm run analyze-deps       # Check Node.js version compatibility
npm run codespaces        # Setup for GitHub Codespaces
```

### Working with Individual Packages

Use nx to work with specific packages:
```bash
npx nx build @diplodoc/cli     # Build specific package
npx nx test <package-name>     # Run tests
npx nx lint <package-name>     # Lint code
```

## Development Workflow

1. **Setup**: Run `npm run bootstrap` once to initialize everything
2. **Development**: Run `npm run watch` to start development mode
3. **Code**: Make changes to packages or extensions
4. **Test**: Changes are automatically rebuilt and served at localhost:3001
5. **Debug**: Check terminal output for any build errors

The watch command handles the complete development cycle, so you don't need to manually restart services when making changes.

## Contributing

1. Fork the repository
2. Create a feature branch
3. Make your changes
4. Test your changes using `npm run watch`
5. Submit a pull request

For detailed contribution guidelines, see [CONTRIBUTING.md](CONTRIBUTING.md).

## Useful Links

- [Website](https://diplodoc.com)
- [Documentation (Russian)](https://diplodoc.com/docs/ru/)
- [Documentation (English)](https://diplodoc.com/docs/en/)
- [Telegram Community](https://t.me/diplodoc_ru)
- [Issues](https://github.com/diplodoc-platform/diplodoc/issues)

## Workspace Configuration

This repository uses workspaces with the following patterns:
- `devops/*`
- `extensions/*`
- `extensions/**/example`
- `packages/*`

Each workspace can be developed independently while sharing common dependencies and build tools.
