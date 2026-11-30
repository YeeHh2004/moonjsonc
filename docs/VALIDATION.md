# Validation evidence

The reproducible commands are in [DEVELOPMENT](DEVELOPMENT.md). Current hosted
results are linked from [GitHub Actions](https://github.com/YeeHh2004/moonjsonc/actions).
Counts below describe test groups or generated cases, not a percentage claim
of full reference compatibility or a guarantee of contest acceptance.

| Check | Evidence |
|---|---|
| MoonBit core | 72 tests run independently on JS and Wasm GC with warnings denied; includes 9 standard-JSON regression groups alongside scanning, parsing, formatting, path lookup, edits and transactions |
| Coverage | MoonBit core report: 937/1029 measured points (91.06%) in the 0.2.0 local verification with RC1; compiler instrumentation changed from the 0.1.x report. CI regenerates and uploads its report |
| Reference comparison | 360 seeded generated JSONC documents; scanner spans/values, tree values, formatting invariants/idempotence, stripping and visitors |
| Structural editing oracle | 1,080 generated set/remove/insert operations compared with Microsoft's jsonc-parser 3.3.1 |
| Invalid input | 180 generated damaged documents plus depth, diagnostic-budget, 20,000-error-token and 2,000-level nesting regressions |
| Exact source | Big integers, negative zero, large/small exponents, CRLF, comments, escaped/lone surrogates and UTF-16 range boundaries |
| Host behavior | 52 Node test groups including reference/adversarial cases, strict-JSON commands, bounded tree/token/event responses, malformed UTF-8, actual bounded file reads and closed-pipe handling |
| Adversarial edits | 67 fixed probes checked with both parsers and original-source patch replay, including comment-heavy deletion, empty containers and failed transactions |
| Browser | 29 desktop/mobile interaction checks: four presets, strict/JSONC switching, exact-number syntax trees, preview invalidation, budget diagnostics, edits, adoption, failed transactions, downloads and no page errors |
| Independent consumer | A separate module tests the strict public API on JS/Wasm GC (2 consumer tests; workspace execution also runs 72 library tests); `--registry` repeats against the published archive |
| Packaging | `scripts/check-mooncake.py` validates the generated ZIP, required sources/docs/licenses and exclusion of build outputs/dependencies/credentials |
| Independent standards corpus | All 318 fixed upstream JSONTestSuite files are integrity-checked; 95 mandatory accepts and 188 mandatory rejects pass, 35 implementation-defined choices are recorded. All 25 malformed-UTF8 files also run through the real CLI |
| Transaction composition | Seed `0x51a7e923`: 160 scenarios, 2,996 successful operations matched against a separate JS value model; original-source patch replay and untouched text checked; 320 intentional failures after successful prefixes return no partial result |
| Dependency advisory snapshot | `npm audit --json` returned zero known advisories for the locked development dependencies on 2026-11-30; there are no npm runtime dependencies in the library |

The workbench and CLI use the same compiled MoonBit engine. CI builds it from
the checked-out revision. Pages deployment consumes the successful CI artifact
and rejects superseded builds, so a separate JavaScript mock cannot satisfy the
browser checks.

[Standard mapping and exact input/output cases](STANDARDS.md) define the ordinary
JSON target, the separate JSONC extensions, duplicate-name policies and resource
limits. `examples/standards` executes in both backends in CI; protocol regressions
also reproduce the proposal's parsing, patch and transaction examples.

Differences from the test oracle are explicit in [COMPATIBILITY](COMPATIBILITY.md),
including numeric test semantics, range-formatting rules, duplicate keys and
two reference token/context quirks. Error recovery is useful but is not treated
as permission to edit invalid source.
