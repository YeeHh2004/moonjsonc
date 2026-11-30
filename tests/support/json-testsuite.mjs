import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync, readdirSync} from 'node:fs';
import {performance} from 'node:perf_hooks';
import {fileURLToPath} from 'node:url';

export const fixtureRoot = new URL('../fixtures/json-testsuite/', import.meta.url);
export const upstreamCommit = '1ef36fa01286573e846ac449e8683f8833c5b26a';

export function readCorpus() {
  const manifest = JSON.parse(readFileSync(new URL('manifest.json', fixtureRoot), 'utf8'));
  assert.equal(manifest.repository, 'https://github.com/nst/JSONTestSuite');
  assert.equal(manifest.commit, upstreamCommit);
  assert.deepEqual(manifest.counts, {y:95, n:188, i:35});
  assert.equal(manifest.files.length, 320, '318 cases plus original LICENSE and README');
  const cases = [];
  for (const entry of manifest.files) {
    assert.ok(!entry.path.startsWith('/') && !entry.path.includes('\\'));
    assert.ok(entry.path.split('/').every(part => part !== '..' && part !== '' && part !== '.'));
    const bytes = readFileSync(new URL(entry.path.split('/').map(encodeURIComponent).join('/'), fixtureRoot));
    assert.equal(bytes.length, entry.bytes, entry.path);
    assert.equal(createHash('sha256').update(bytes).digest('hex'), entry.sha256, entry.path);
    const gitBlob = createHash('sha1').update(`blob ${bytes.length}\0`).update(bytes).digest('hex');
    assert.equal(gitBlob, entry.git_blob_sha1, entry.path);
    if (entry.path.startsWith('test_parsing/')) {
      const name = entry.path.slice('test_parsing/'.length);
      assert.match(name, /^[yni]_.+\.json$/);
      cases.push({name, category:name[0], bytes});
    }
  }
  assert.equal(cases.length, 318);
  assert.deepEqual(
    readdirSync(new URL('test_parsing/', fixtureRoot)).sort(),
    cases.map(entry => entry.name).sort(),
    'No upstream case may be omitted or silently added without provenance',
  );
  return {manifest, cases:cases.sort((a,b) => a.name.localeCompare(b.name))};
}

// The library takes String, not raw bytes. Reject malformed UTF-8 before the
// transport, preserving a BOM so the strict grammar makes its own decision.
export function decodeFixture(bytes) {
  try {
    return {source:new TextDecoder('utf-8', {fatal:true, ignoreBOM:true}).decode(bytes)};
  } catch {
    return {source:null};
  }
}

function verifyTree(source, root) {
  assert.ok(root && typeof root.kind === 'string', 'Accepted JSON needs a complete root');
  const pending = [root];
  while (pending.length) {
    const node = pending.pop();
    assert.ok(Number.isInteger(node.offset) && Number.isInteger(node.length));
    assert.ok(node.offset >= 0 && node.length > 0 && node.offset + node.length <= source.length);
    assert.equal(node.raw, source.slice(node.offset, node.offset + node.length), 'Original UTF-16 span');
    if (node.kind === 'number') assert.equal(node.value, node.raw, 'Exact numeric lexeme');
    if (node.kind === 'string') assert.equal(node.value, JSON.parse(node.raw), 'Decoded JSON string');
    if (node.kind === 'property') assert.equal(node.children.length, 2);
    pending.push(...node.children);
  }
}

export function auditCase(entry, engine, options = undefined) {
  const started = performance.now();
  const result = {name:entry.name, category:entry.category, bytes:entry.bytes.length,
    accepted:null, stage:null, diagnosticCodes:[], error:null};
  try {
    const {source} = decodeFixture(entry.bytes);
    if (source === null) {
      result.accepted = false;
      result.stage = 'utf8';
      result.diagnosticCodes = ['InvalidUTF8'];
    } else {
      const response = JSON.parse(engine(JSON.stringify({op:'check-json', source, ...(options ? {options} : {})})));
      assert.equal(response.ok, true, 'A valid transport request must be processed');
      assert.equal(typeof response.valid, 'boolean');
      assert.ok(Array.isArray(response.diagnostics));
      result.accepted = response.valid;
      result.stage = 'parser';
      result.diagnosticCodes = [...new Set(response.diagnostics.map(item => item.code))];
      if (response.valid) {
        assert.equal(response.diagnostics.length, 0);
        verifyTree(source, response.tree);
      } else {
        assert.ok(response.diagnostics.length > 0);
        assert.equal(response.tree, null, 'Strict rejection must not expose a success tree');
        for (const item of response.diagnostics) {
          assert.ok(Number.isInteger(item.offset) && Number.isInteger(item.length));
          assert.ok(item.offset >= 0 && item.length >= 0 && item.offset + item.length <= source.length);
        }
      }
    }
  } catch (error) {
    result.accepted = null;
    result.stage = 'exception';
    result.error = error.stack || String(error);
  }
  result.durationMs = Number((performance.now() - started).toFixed(3));
  return result;
}

export function summarize(results) {
  return Object.fromEntries(['y','n','i'].map(category => {
    const group = results.filter(item => item.category === category);
    return [category, {total:group.length, accepted:group.filter(item => item.accepted === true).length,
      rejected:group.filter(item => item.accepted === false).length,
      utf8Rejected:group.filter(item => item.stage === 'utf8').length,
      exceptions:group.filter(item => item.error !== null).length}];
  }));
}

export function readImplementationPolicy() {
  return JSON.parse(readFileSync(new URL('implementation-policy.json', fixtureRoot), 'utf8'));
}

export function engineDescription(url) {
  return {url:url.href, sha256:createHash('sha256').update(readFileSync(fileURLToPath(url))).digest('hex')};
}
