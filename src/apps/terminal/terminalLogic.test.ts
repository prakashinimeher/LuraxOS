import test from 'node:test';
import assert from 'node:assert/strict';
import {
  diffTextLines,
  formatHexDump,
  parseDosColorAttr,
  primeFactors,
  renderCalendarMonth,
  renderDosDirRecursive,
  renderVfsTree,
  runTextTransform,
} from './terminalLogic';
import type { VfsNode } from '../../types/os';

const SAMPLE_NODES: VfsNode[] = [
  {
    id: 'home',
    name: 'Home',
    parentId: null,
    kind: 'folder',
    mimeType: 'inode/directory',
    size: 0,
    createdAt: 1700000000000,
    updatedAt: 1700000000000,
  },
  {
    id: 'docs',
    name: 'Documents',
    parentId: 'home',
    kind: 'folder',
    mimeType: 'inode/directory',
    size: 0,
    createdAt: 1700000000000,
    updatedAt: 1700000000000,
  },
  {
    id: 'f1',
    name: 'notes.txt',
    parentId: 'docs',
    kind: 'file',
    mimeType: 'text/plain',
    size: 120,
    createdAt: 1700000000000,
    updatedAt: 1700000000000,
  },
];

test('parseDosColorAttr supports DOS color codes and reset', () => {
  const green = parseDosColorAttr('a');
  assert.equal(green?.fg, '#4ade80');
  const matrix = parseDosColorAttr('0a');
  assert.equal(matrix?.bg, '#020617');
  assert.equal(matrix?.fg, '#4ade80');
  assert.equal(parseDosColorAttr('00'), null);
  assert.equal(parseDosColorAttr('reset')?.fg, '#e2e8f0');
});

test('renderDosDirRecursive and renderVfsTree list nested folders and files', () => {
  const dir = renderDosDirRecursive(SAMPLE_NODES, 'home', 'C:\\Home');
  assert.equal(dir.fileCount, 1);
  assert.equal(dir.dirCount, 1);
  assert.equal(dir.totalBytes, 120);
  assert.match(dir.output, /C:\\Home\\Documents/);
  assert.match(dir.output, /notes\.txt/);

  const tree = renderVfsTree(SAMPLE_NODES, 'home', 'Home');
  assert.match(tree, /└── Documents\//);
  assert.match(tree, /└── notes\.txt/);
});

test('runTextTransform and diffTextLines process sort, uniq, sed, awk, and diff', () => {
  assert.equal(runTextTransform('sort', [], 'b\na\nc'), 'a\nb\nc');
  assert.equal(runTextTransform('uniq', [], 'a\na\nb\nb\na'), 'a\nb\na');
  assert.equal(runTextTransform('sed', ['s/foo/bar/g'], 'foo one foo'), 'bar one bar');
  assert.equal(runTextTransform('awk', ['{print $2}'], 'alpha beta gamma'), 'beta');
  assert.match(diffTextLines('hello\nworld', 'hello\nlurax'), /< 2: world/);
});

test('formatHexDump, primeFactors, and renderCalendarMonth produce valid output', () => {
  const hex = formatHexDump('ABC');
  assert.match(hex, /41 42 43/);
  assert.match(hex, /\|ABC\|/);
  assert.deepEqual(primeFactors(84), [2, 2, 3, 7]);
  const cal = renderCalendarMonth(new Date('2026-12-14T10:00:00Z'));
  assert.match(cal, /December 2026/);
});
