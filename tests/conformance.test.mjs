import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {mkdirSync, writeFileSync} from 'node:fs';
import {dirname, resolve} from 'node:path';
import {fileURLToPath, pathToFileURL} from 'node:url';
import {
  readCorpus, auditCase, summarize, decodeFixture, readImplementationPolicy,
  engineDescription,
} from './support/json-testsuite.mjs';

const engineURL = process.env.MOONJSONC_CONFORMANCE_ENGINE
  ? process.env.MOONJSONC_CONFORMANCE_ENGINE.startsWith('file:')
    ? new URL(process.env.MOONJSONC_CONFORMANCE_ENGINE)
    : pathToFileURL(resolve(process.env.MOONJSONC_CONFORMANCE_ENGINE))
  : new URL('../web/moonjsonc.mjs', import.meta.url);
const cli = process.env.MOONJSONC_CONFORMANCE_CLI
  ? process.env.MOONJSONC_CONFORMANCE_CLI.startsWith('file:')
    ? fileURLToPath(process.env.MOONJSONC_CONFORMANCE_CLI)
    : resolve(process.env.MOONJSONC_CONFORMANCE_CLI)
  : fileURLToPath(new URL('../cli/moonjsonc.mjs', import.meta.url));
const {process:engine} = await import(engineURL.href);
const corpus = readCorpus();
const policy = readImplementationPolicy();
const results = corpus.cases.map(entry => auditCase(entry, engine));
const report = {
  suite:corpus.manifest.suite, upstreamCommit:corpus.manifest.commit,
  node:process.version, engine:engineDescription(engineURL),
  options:{maxDepth:128}, summary:summarize(results), results,
};
const reportPath = process.env.MOONJSONC_CONFORMANCE_REPORT
  ? resolve(process.env.MOONJSONC_CONFORMANCE_REPORT)
  : fileURLToPath(new URL('../dist/conformance-results.json', import.meta.url));
mkdirSync(dirname(reportPath), {recursive:true});
writeFileSync(reportPath, JSON.stringify(report, null, 2) + '\n');

function failures(category, expected) {
  return results.filter(item => item.category === category && (item.error || item.accepted !== expected));
}

test('external JSONTestSuite corpus is complete and byte-exact at its fixed upstream commit', () => {
  // readCorpus verifies every original file's SHA-256, Git blob hash, byte size
  // and exact file set before any result can count as a conformance observation.
  assert.deepEqual(corpus.manifest.counts, {y:95, n:188, i:35});
  assert.equal(corpus.cases.length, 318);
});

test('all 95 upstream y_ cases are accepted with source spans and scalar fidelity', () => {
  assert.equal(results.filter(item => item.category === 'y').length, 95);
  assert.deepEqual(failures('y', true), []);
});

test('all 188 upstream n_ cases are rejected without crashes or omitted inputs', () => {
  assert.equal(results.filter(item => item.category === 'n').length, 188);
  assert.deepEqual(failures('n', false), []);
});

test('all 35 upstream i_ cases are recorded against explicit implementation policies', () => {
  const observations = results.filter(item => item.category === 'i');
  assert.equal(observations.length, 35);
  assert.equal(policy.defaultMaxDepth, 128);
  assert.deepEqual(Object.keys(policy.cases).sort(), observations.map(item => item.name).sort());
  for (const observation of observations) {
    const expected = policy.cases[observation.name];
    assert.equal(observation.error, null, observation.name);
    assert.equal(observation.accepted, expected.accepted, observation.name);
    assert.equal(observation.stage, expected.stage, observation.name);
    if (expected.diagnosticCodes) {
      for (const code of expected.diagnosticCodes) {
        assert.ok(observation.diagnosticCodes.includes(code), `${observation.name}: ${code}`);
      }
    }
  }
  // These are implementation choices, not additional mandatory passes.
  assert.deepEqual(report.summary.i, {total:35, accepted:20, rejected:15, utf8Rejected:13, exceptions:0});
});

test('all 25 malformed-UTF8 corpus files are rejected by the actual CLI byte boundary', {timeout:60000}, () => {
  const malformed = corpus.cases.filter(entry => decodeFixture(entry.bytes).source === null);
  assert.equal(malformed.length, 25);
  for (const entry of malformed) {
    const result = spawnSync(process.execPath, [cli, 'check-json', '-'], {
      input:entry.bytes, encoding:'utf8', timeout:5000, maxBuffer:4 * 1024 * 1024,
    });
    assert.equal(result.error, undefined, entry.name);
    assert.equal(result.signal, null, entry.name);
    assert.equal(result.status, 2, `${entry.name}: ${result.stderr}`);
    assert.equal(result.stdout, '', entry.name);
    assert.match(result.stderr, /Invalid UTF-8 in stdin/, entry.name);
  }
});

test('the corpus BOM is preserved at decoding and rejected by strict CLI syntax', () => {
  const entry = corpus.cases.find(item => item.name === 'i_structure_UTF-8_BOM_empty_object.json');
  assert.equal(decodeFixture(entry.bytes).source.charCodeAt(0), 0xFEFF);
  const result = spawnSync(process.execPath, [cli, 'check-json', '-'], {
    input:entry.bytes, encoding:'utf8', timeout:5000,
  });
  assert.equal(result.error, undefined);
  assert.equal(result.status, 1);
  assert.equal(result.stdout, '');
  assert.equal(JSON.parse(result.stderr).valid, false);
});

test('the optional deep corpus case respects the documented configurable nesting bound', () => {
  const entry = corpus.cases.find(item => item.name === 'i_structure_500_nested_arrays.json');
  const configured = auditCase(entry, engine, {maxDepth:512});
  assert.equal(configured.error, null, configured.error);
  assert.equal(configured.accepted, true);
});

test('upstream duplicate-name cases retain both source properties and last-key-wins projection', () => {
  for (const name of ['y_object_duplicated_key.json','y_object_duplicated_key_and_value.json']) {
    const source = decodeFixture(corpus.cases.find(item => item.name === name).bytes).source;
    const result = JSON.parse(engine(JSON.stringify({op:'parse-json', source})));
    assert.equal(result.valid, true, name);
    assert.equal(result.tree.children.length, 2, name);
    assert.deepEqual(result.tree.children.map(property => property.children[0].value), ['a','a']);
    assert.equal(result.tree.value.a, result.tree.children[1].children[1].value);
  }
});
