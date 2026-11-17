---
name: bump-version
description: Bump the Wirthy version number in the three files that carry it (extension manifest, extension package.json, web package.json). Use when the user asks to bump, raise, increment or set the version, or to cut a new release number.
disable-model-invocation: false
---

# Bump the version

The version lives in three files and they must always match:

- `wirthy-ext/manifest.json` (this is the one the extension stamps on every published cast, and the one the Chrome Web Store reads)
- `wirthy-ext/package.json`
- `wirthy-web/package.json`

## Steps

1. Read the current version from `wirthy-ext/manifest.json`. If the three files disagree, stop and tell the user which file holds which value.
2. Pick the new version:
   - If the user named one, use it.
   - Otherwise raise the last number by one (`0.2.9` becomes `0.2.10`, not `0.3.0`).
   - The Web Store rejects an upload whose version is not higher than the published one, so never lower it.
3. Change the `"version"` line in all three files with the Edit tool.
4. Search the repo for the OLD version string to catch a stray reference (skip `node_modules`, `dist*`, `out`, `.next`, `test-output` and `pnpm-lock.yaml`). Report anything found; do not change it without asking.

## What not to touch

- `DEFAULT_CLIENT_VERSION` (`0.0.0-dev`) in `wirthy-ext/src/shared/nostr/events.ts`, and the fixtures in `tests/fixtures/events/`. They carry a fixed placeholder on purpose so a bump does not rewrite them.
- `pnpm-lock.yaml`. It does not record these versions.

## After the bump

Tell the user, in one line each, what the bump does not do:

- The side-load zip (`wirthy-web/public/wirthy-extension.zip`) still holds the old version until `pnpm pack:ext` is run from `wirthy-ext/`. Run it only if the user asks.
- A loaded dev extension shows the new version after `pnpm dev` rewrites `dist/` and the extension is reloaded.

Do not commit unless the user asks.
