import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildBreadcrumbs,
  collectDescendantIds,
  formatBytes,
  inferMimeType,
  resolveUniqueName,
  sortVfsNodes,
} from './vfsLogic';
import type { VfsNode } from '../../types/os';

const makeNode = (overrides: Partial<VfsNode>): VfsNode => ({
  id: 'id',
  name: 'file.txt',
  parentId: 'home',
  kind: 'file',
  mimeType: 'text/plain',
  size: 100,
  createdAt: 1,
  updatedAt: 1,
  ...overrides,
});

test('sortVfsNodes puts folders before files and sorts by name', () => {
  const nodes = [
    makeNode({ id: '1', name: 'zebra.txt', kind: 'file' }),
    makeNode({ id: '2', name: 'Docs', kind: 'folder' }),
    makeNode({ id: '3', name: 'alpha.txt', kind: 'file' }),
  ];
  const sorted = sortVfsNodes(nodes, 'name', 'asc');
  assert.deepEqual(
    sorted.map((n) => n.id),
    ['2', '3', '1']
  );
});

test('buildBreadcrumbs and collectDescendantIds work recursively', () => {
  const nodes = [
    makeNode({ id: 'home', name: 'Home', parentId: null, kind: 'folder' }),
    makeNode({ id: 'docs', name: 'Documents', parentId: 'home', kind: 'folder' }),
    makeNode({ id: 'proj', name: 'Projects', parentId: 'docs', kind: 'folder' }),
    makeNode({ id: 'f1', name: 'spec.md', parentId: 'proj', kind: 'file' }),
  ];
  assert.deepEqual(
    buildBreadcrumbs(nodes, 'proj').map((n) => n.name),
    ['Home', 'Documents', 'Projects']
  );
  assert.deepEqual(collectDescendantIds(nodes, 'docs'), ['docs', 'proj', 'f1']);
});

test('resolveUniqueName avoids sibling collisions', () => {
  const siblings = [makeNode({ id: '1', name: 'notes.txt' }), makeNode({ id: '2', name: 'notes (2).txt' })];
  assert.equal(resolveUniqueName('notes.txt', siblings), 'notes (3).txt');
  assert.equal(resolveUniqueName('unique.txt', siblings), 'unique.txt');
});

test('formatBytes and inferMimeType format cleanly', () => {
  assert.equal(formatBytes(0), '0 B');
  assert.equal(formatBytes(1536), '1.5 KB');
  assert.equal(inferMimeType('index.html'), 'text/html');
  assert.equal(inferMimeType('report.pdf'), 'application/pdf');
});
