# Reproducing the build

For **0.2.0**, use **MoonBit/compiler and core 1.0.0-rc1+3c0520448**,
Node.js 22 or later,
and Python 3 for the publish-archive audit. CI installs the exact compiler/core
with the pinned setup action. Install the same version via the
[MoonBit toolchain instructions](https://docs.moonbitlang.com/en/latest/toolchain/moon/commands.html).
The official distribution verified on 2026-11-30 reports:

```text
moon 0.1.20261126 (ccd306a 2026-11-26)
moonc v1.0.0-rc1+3c0520448 (2026-11-26)
moonrun 0.1.20261126 (ccd306a 2026-11-26)
```

Use `MOON_HOME` and put its `bin` first in PATH when selecting an isolated
installation. Earlier 0.1.x releases used the older 0.10.14 syntax; use the
0.2.0 baseline when building main. Builds record the active compiler/core and
run real checks; they do not reject a compiler solely for a changed version
number. The weekly compatibility workflow tests the official latest separately
from the reproducible pinned workflow.

The combined check is `node scripts/verify.mjs` after `npm ci --ignore-scripts`;
add `--browser` when Chromium has been installed. Individual commands follow.

```sh
npm ci --ignore-scripts
moon version --all
moon fmt --check
moon check --target js --deny-warn
moon check --target wasm-gc --deny-warn
moon test --target js --deny-warn
moon test --target wasm-gc --deny-warn
moon build --target wasm-gc
moon info
git diff --exit-code -- '*.mbti'
node scripts/build.mjs
npm test
node scripts/check-consumer.mjs
python scripts/check-mooncake.py
npx playwright install chromium
node tests/browser.mjs
```

On a Linux machine without browser system libraries, use
`npx playwright install --with-deps chromium`. On Windows, local browser testing
can use an installed Edge with `BROWSER_CHANNEL=msedge` (set the environment
variable using the syntax of your shell). CI tests downloaded Chromium.

`check-consumer.mjs` builds an independent consuming module on JS and Wasm GC.
After publishing, `node scripts/check-consumer.mjs --registry` downloads the
public package and checks its source against this checkout before running it.

```sh
moon run examples/basic --target js
moon run examples/editor --target wasm-gc
moon run examples/transaction --target js
moon run examples/standards --target js
moon run examples/standards --target wasm-gc
node scripts/serve.mjs
```

The server binds `127.0.0.1:4173`. The website uses the compiler-generated JS
engine. `web/build-info.json` records version, source commit, compiler and engine
SHA-256. Build after committing when preparing release provenance. Generated
files, dependencies and temporary outputs are ignored by Git. The metadata also
records full toolchain output, dirty status, active core version and notice/license
hashes. Generated distribution notices come from the active core installation.

## Release reproduction

Use a clean committed revision, then run `python scripts/package-release.py`.
It rebuilds the JS engine, requires matching clean provenance, packages tracked
sources plus the compiled engine and notices, verifies ZIP integrity, and writes
`dist/moonjsonc-0.2.0.zip` plus `dist/SHA256SUMS.txt`. The ZIP includes a
`RELEASE.json` and per-file `FILES.sha256`; the source and generated assets can
be audited without trusting a separate download. The precompiled CLI and local
workbench require only Node.js 22+ to run after extraction.

Publish to Mooncakes only after the same implementation passes CI and the actual
archive audit. Then run `node scripts/check-consumer.mjs --registry` to compare
downloaded sources and version and test both backends. Publishing a GitHub
Release triggers the separate Linux/Windows registry workflow. Release tags
identify the implementation; later documentation-only commits can record final
online verification without changing immutable package versions.

## Source layout

- `scanner.mbt`, `parser.mbt`, `tree.mbt`: syntax and diagnostics.
- `location.mbt`, `visitor.mbt`: editor/navigation integration.
- `strip.mbt`, `format.mbt`: lexical cleanup and whitespace patches.
- `edits.mbt`, `modify.mbt`, `transaction.mbt`: validated structural changes.
- `protocol/`: bounded JSON transport, shared by hosts.
- `bridge/`, `cli/`, `web/`: exports, filesystem adapter and interactive demo.
- `examples/`: configuration, editor, transaction and standards examples,
  plus an independent installation example.
- `*_test.mbt`, `tests/`: backend tests, reference/model checks, CLI and browser.

Substantive changes belong in focused commits with regression evidence. CI
checks formatting, public interfaces, both targets, independent installation,
reference comparisons, CLI workflows and the browser. Package publication is
separate from CI and should follow a successful validation of the same revision.
