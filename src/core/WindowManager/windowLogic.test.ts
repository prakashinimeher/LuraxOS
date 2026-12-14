import test from 'node:test';
import assert from 'node:assert/strict';
import {
  clampWindowRect,
  computeCascadePosition,
  computeSnapRect,
  getNextZIndex,
  getTopWindowId,
} from './windowLogic';
import type { WindowState } from '../../types/os';

test('clampWindowRect keeps title bar accessible within viewport', () => {
  const bounds = { width: 1440, height: 900, taskbarHeight: 56 };
  const clamped = clampWindowRect(
    { x: -1000, y: 2000, width: 700, height: 500, minWidth: 320, minHeight: 240 },
    bounds
  );
  assert.ok(clamped.x >= -580);
  assert.ok(clamped.y <= 900 - 56 - 40);
  assert.ok(clamped.y >= 0);
});

test('clampWindowRect shrinks window if viewport is smaller than default', () => {
  const bounds = { width: 390, height: 844, taskbarHeight: 64 };
  const clamped = clampWindowRect(
    { x: 50, y: 50, width: 900, height: 700, minWidth: 320, minHeight: 240 },
    bounds
  );
  assert.equal(clamped.width, 390);
  assert.equal(clamped.height, 700);
});

test('computeCascadePosition offsets sequential windows cleanly', () => {
  const bounds = { width: 1440, height: 900, taskbarHeight: 56 };
  const pos0 = computeCascadePosition(0, { width: 640, height: 480 }, bounds);
  const pos1 = computeCascadePosition(1, { width: 640, height: 480 }, bounds);
  assert.equal(pos1.x - pos0.x, 28);
  assert.equal(pos1.y - pos0.y, 28);
});

test('computeSnapRect computes left/right half tiling respecting dock insets', () => {
  const bounds = { width: 1440, height: 900, taskbarHeight: 0, leftInset: 64, topInset: 0 };
  const left = computeSnapRect('left', bounds);
  const right = computeSnapRect('right', bounds);
  assert.equal(left.x, 64);
  assert.equal(left.width, 688);
  assert.equal(right.x, 752);
  assert.equal(right.width, 688);
});

test('getNextZIndex and getTopWindowId track active window properly', () => {
  const windows: WindowState[] = [
    {
      id: 'w1',
      appId: 'notes',
      title: 'Notes',
      x: 10,
      y: 10,
      width: 400,
      height: 300,
      minWidth: 300,
      minHeight: 220,
      isMinimized: false,
      isMaximized: false,
      zIndex: 12,
      workspaceId: 'ws-1',
    },
    {
      id: 'w2',
      appId: 'calculator',
      title: 'Calculator',
      x: 40,
      y: 40,
      width: 360,
      height: 480,
      minWidth: 300,
      minHeight: 380,
      isMinimized: true,
      isMaximized: false,
      zIndex: 18,
      workspaceId: 'ws-1',
    },
  ];
  assert.equal(getNextZIndex(windows), 19);
  assert.equal(getTopWindowId(windows, 'ws-1'), 'w1');
});
