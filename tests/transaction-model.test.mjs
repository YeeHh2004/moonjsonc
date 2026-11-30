import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {mkdirSync, readFileSync, writeFileSync} from 'node:fs';
import {dirname, resolve} from 'node:path';
import {fileURLToPath, pathToFileURL} from 'node:url';

const engineURL = process.env.MOONJSONC_MODEL_ENGINE
  ? process.env.MOONJSONC_MODEL_ENGINE.startsWith('file:')
    ? new URL(process.env.MOONJSONC_MODEL_ENGINE)
    : pathToFileURL(resolve(process.env.MOONJSONC_MODEL_ENGINE))
  : new URL('../web/moonjsonc.mjs', import.meta.url);
const {process:engine} = await import(engineURL.href);
const run = request => JSON.parse(engine(JSON.stringify(request)));
const seed = 0x51A7E923;
let randomState = seed;
function next() {
  randomState ^= randomState << 13;
  randomState ^= randomState >>> 17;
  randomState ^= randomState << 5;
  return randomState >>> 0;
}
const integer = max => next() % max;
const choose = items => items[integer(items.length)];
const clone = value => structuredClone(value);
const isObject = value => value !== null && typeof value === 'object';

// This model manipulates JavaScript values only. It knows nothing about token
// spans, whitespace, comments, MoonBit formatting or the editor's patch strategy.
function valueAt(root, path) {
  let value = root;
  for (const key of path) {
    assert.ok(isObject(value));
    assert.ok(Object.hasOwn(value, key));
    value = value[key];
  }
  return value;
}
function applyModel(root, operation) {
  if (operation.op === 'test') {
    assert.deepEqual(valueAt(root, operation.path), JSON.parse(operation.value));
  } else if (operation.op === 'insert') {
    const array = valueAt(root, operation.path);
    assert.ok(Array.isArray(array));
    assert.ok(operation.index >= 0 && operation.index <= array.length);
    array.splice(operation.index, 0, JSON.parse(operation.value));
  } else {
    assert.ok(operation.path.length > 0);
    const key = operation.path.at(-1);
    const parent = valueAt(root, operation.path.slice(0, -1));
    if (Array.isArray(parent)) {
      assert.ok(Number.isInteger(key) && key >= 0 && key < parent.length);
      if (operation.op === 'remove') parent.splice(key, 1);
      else parent[key] = JSON.parse(operation.value);
    } else {
      assert.ok(isObject(parent) && typeof key === 'string');
      if (operation.op === 'remove') {
        assert.ok(Object.hasOwn(parent, key));
        delete parent[key];
      } else parent[key] = JSON.parse(operation.value);
    }
  }
}
function pathsWithinData(root) {
  const paths = [];
  const pending = [{path:['data'], value:root.data}];
  while (pending.length) {
    const entry = pending.pop();
    paths.push(entry);
    if (Array.isArray(entry.value)) {
      for (let index = 0; index < entry.value.length; index++) {
        pending.push({path:[...entry.path,index], value:entry.value[index]});
      }
    } else if (isObject(entry.value)) {
      for (const [key, value] of Object.entries(entry.value)) {
        pending.push({path:[...entry.path,key], value});
      }
    }
  }
  return paths;
}
function scalar() {
  return choose([null, true, false, integer(200) - 100,
    `entry-${integer(30)}`, `中文😀-${integer(10)}`, 'quote"\\line\n']);
}
function insertedValue() {
  return choose([scalar(), [scalar(),scalar()], {value:scalar(), flags:[true,false]}]);
}
function reordered(value) {
  if (Array.isArray(value)) return value.map(reordered);
  if (isObject(value)) return Object.fromEntries(Object.entries(value).reverse().map(([key,item]) => [key,reordered(item)]));
  return value;
}

function scenario(index) {
  const data = {
    revision:index,
    settings:{enabled:false, retries:2, label:'initial😀', '0':'string key', extra:{mode:'dev'}},
    queues:[
      {name:'east', jobs:[{id:1, tags:['one','two']},{id:2, tags:[]}]},
      {name:'west', jobs:[{id:3, tags:['three']}]},
    ],
    matrix:[[1,2,3],[4,5],[6]],
  };
  const prefix = `/* immutable scenario ${index} 😀 */\r\n`;
  const suffix = '\r\n// immutable footer\r\n';
  const sentinel = '"sentinel" : {"id":9007199254740993,"negativeZero":-0,"exponent":1.2300E+02,"escaped":"A\\u0042"}';
  const note = '"note" : "unchanged\\u0020field"';
  const body = `{\r\n  ${sentinel},\r\n  "data" : ${JSON.stringify(data)},\r\n  ${note}\r\n}`;
  const source = prefix + body + suffix;
  const initial = JSON.parse(body);
  const expected = clone(initial);
  const operations = [];
  function emit(operation) {
    applyModel(expected, operation);
    operations.push(operation);
  }
  emit({op:'test', path:['data','revision'], value:String(index)});
  emit({op:'set', path:['data','revision'], value:String(index + 1000)});
  const cycles = 3 + integer(3);
  for (let cycle = 0; cycle < cycles; cycle++) {
    const target = choose(pathsWithinData(expected));
    emit({op:'test', path:target.path, value:JSON.stringify(reordered(target.value))});
    if (integer(2) === 0) {
      const leaf = choose(pathsWithinData(expected).filter(item => !isObject(item.value)));
      emit({op:'set', path:leaf.path, value:JSON.stringify(scalar())});
    } else {
      const object = choose(pathsWithinData(expected).filter(item => isObject(item.value) && !Array.isArray(item.value)));
      emit({op:'set', path:[...object.path,`added_${index}_${cycle}`], value:JSON.stringify(insertedValue())});
    }
    const array = choose(pathsWithinData(expected).filter(item => Array.isArray(item.value)));
    emit({op:'insert', path:array.path, index:integer(array.value.length + 1), value:JSON.stringify(insertedValue())});
    // Keep the top-level foundations so later operations always have valid
    // objects/arrays; everything below them may be inserted, removed or mixed.
    const removable = pathsWithinData(expected).filter(item => item.path.length >= 3);
    const removed = choose(removable);
    emit({op:'remove', path:removed.path});
  }
  emit({op:'test', path:['data'], value:JSON.stringify(reordered(expected.data))});
  return {index, source, prefix, suffix, sentinel, note, initial, expected, operations};
}
const scenarios = Array.from({length:160}, (_, index) => scenario(index));

function replay(original, edits) {
  assert.ok(Array.isArray(edits));
  const ordered = [...edits].sort((a,b) => a.offset - b.offset);
  let previousEnd = 0;
  for (const edit of ordered) {
    assert.ok(Number.isInteger(edit.offset) && Number.isInteger(edit.length));
    assert.ok(edit.offset >= previousEnd && edit.length >= 0 && edit.offset + edit.length <= original.length);
    assert.equal(typeof edit.content, 'string');
    previousEnd = edit.offset + edit.length;
  }
  let result = original;
  for (const edit of ordered.reverse()) {
    result = result.slice(0,edit.offset) + edit.content + result.slice(edit.offset + edit.length);
  }
  return result;
}
function assertSuccessful(item, result) {
  const label = `seed=${seed.toString(16)}, scenario=${item.index}`;
  assert.equal(result.ok, true, `${label}: ${JSON.stringify(result)}`);
  assert.equal(result.applied, item.operations.length, label);
  assert.equal(replay(item.source, result.edits), result.source, `${label}: original-source replay`);
  assert.ok(result.source.startsWith(item.prefix) && result.source.endsWith(item.suffix), label);
  assert.ok(result.source.includes(item.sentinel), `${label}: untouched exact-number subtree`);
  assert.ok(result.source.includes(item.note), `${label}: untouched escaped spelling`);
  assert.equal(result.source.split('9007199254740993').length, 2, label);
  const body = result.source.slice(item.prefix.length, result.source.length - item.suffix.length);
  assert.deepEqual(JSON.parse(body), item.expected, `${label}: independent value model`);
}
function execute(item, operations = item.operations) {
  return run({op:'transaction', source:item.source, expectedSource:item.source, operations});
}
function assertAtomicFailure(item, result, code) {
  assert.equal(result.ok, false, `scenario ${item.index}`);
  assert.equal(result.code, code, `scenario ${item.index}`);
  assert.equal(Object.hasOwn(result, 'source'), false, 'Failure must not return partial text');
  assert.equal(Object.hasOwn(result, 'edits'), false, 'Failure must not return partial patches');
}

const evidence = {seed:`0x${seed.toString(16)}`, scenarios:scenarios.length,
  successfulTransactions:0, lateTestFailures:0, latePathFailures:0,
  operations:scenarios.reduce((count,item) => count + item.operations.length, 0),
  engineSha256:createHash('sha256').update(readFileSync(fileURLToPath(engineURL))).digest('hex')};
function writeEvidence() {
  const path = fileURLToPath(new URL('../dist/transaction-model-results.json', import.meta.url));
  mkdirSync(dirname(path), {recursive:true});
  writeFileSync(path, JSON.stringify(evidence, null, 2) + '\n');
}

test('160 seeded multi-step transactions agree with an independent nested JSON value model', () => {
  for (const item of scenarios) {
    const request = {source:item.source, operations:item.operations};
    const before = JSON.stringify(request);
    const result = execute(item);
    assertSuccessful(item, result);
    assert.equal(JSON.stringify(request), before, 'The caller source and operations remain unchanged');
    evidence.successfulTransactions++;
  }
  writeEvidence();
});

test('a false Test after every successful multi-step prefix returns no partial transaction', () => {
  for (const item of scenarios) {
    const current = item.expected.data.revision;
    const wrong = current === null ? true : null;
    const failure = execute(item, [...item.operations,
      {op:'test',path:['data','revision'],value:JSON.stringify(wrong)}]);
    assertAtomicFailure(item, failure, 'Conflict');
    assertSuccessful(item, execute(item));
    evidence.lateTestFailures++;
  }
  writeEvidence();
});

test('an invalid scalar-parent Set after successful operations also rejects the whole batch', () => {
  for (const item of scenarios) {
    assert.equal(isObject(item.expected.data.revision), false);
    const failure = execute(item, [...item.operations,
      {op:'set',path:['data','revision','impossible'],value:'1'}]);
    assertAtomicFailure(item, failure, 'InvalidPath');
    evidence.latePathFailures++;
  }
  writeEvidence();
});
