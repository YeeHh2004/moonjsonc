# JSONTestSuite test-only corpus

Original author: Nicolas Seriot. Upstream:
https://github.com/nst/JSONTestSuite

Fixed commit: `1ef36fa01286573e846ac449e8683f8833c5b26a`
(2024-11-22). This is the author's upstream repository; the
`nlohmann/json_test_data` collection also attributes JSONTestSuite to this source.

`test_parsing/` contains **all 318 original files**, unchanged bytes:
95 `y_` must-accept cases, 188 `n_` must-reject cases, and 35 `i_`
implementation-defined cases. No case is excluded. `LICENSE` and
`UPSTREAM-README.md` are unchanged copies from that same commit. The upstream
MIT license is Copyright (c) 2016 Nicolas Seriot.

`manifest.json` records the fixed commit, per-file source URL, byte length,
SHA-256 and upstream Git blob SHA-1. The harness verifies these before running;
`.gitattributes` prevents newline conversion of the original bytes, including
malformed UTF-8 and deliberately unusual line endings. Do not parse and rewrite
these JSON files or normalize their encoding. This directory is test data, not
an npm/runtime dependency. The repository's `tests/` exclusion keeps it out of
the Mooncakes package.

Run after building the current bridge:

```sh
node --test tests/conformance.test.mjs
```

The harness uses strict `check-json`, verifies source spans, decoded string
values and exact numeric lexemes, and writes full observations to
`dist/conformance-results.json`. It decodes raw bytes with fatal UTF-8 before
calling the String API, then additionally sends **all 25 malformed-UTF-8 files**
through the actual CLI as bytes. No replacement decoding is counted as valid
input. A leading UTF-8 BOM is preserved and passed to strict syntax checking.

`implementation-policy.json` records a decision and reason for each `i_` file.
Under the documented defaults: 10 large/range-extreme numeric cases retain
their source lexemes; 10 escaped-surrogate cases retain UTF-16 units; 13 invalid
UTF-8 cases fail at the byte boundary; a leading BOM fails strict grammar; and
500 nested arrays exceed the default depth 128. The depth case is also checked
separately with the supported bound 512. These 20 accept / 15 reject choices
are not mandatory conformance passes, and do not imply interoperable numeric
arithmetic or Unicode behavior beyond the documented contract.

For an isolated bridge/CLI snapshot, set `MOONJSONC_CONFORMANCE_ENGINE` and
`MOONJSONC_CONFORMANCE_CLI` to their paths (or file URLs). An optional
`MOONJSONC_CONFORMANCE_REPORT` selects the evidence file. This does not change
the fixture set or expected mandatory outcomes. Passing this finite corpus is
regression evidence, not formal proof of all RFC 8259 inputs.
