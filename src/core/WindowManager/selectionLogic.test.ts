import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeMarqueeRect, rectsIntersect } from './selectionLogic';

test('normalizeMarqueeRect handles negative drag directions', () => {
  const rect = normalizeMarqueeRect(200, 180, 80, 40);
  assert.deepEqual(rect, { x: 80, y: 40, width: 120, height: 140 });
});

test('rectsIntersect detects overlapping and disjoint rectangles', () => {
  const marquee = { x: 20, y: 20, width: 100, height: 100 };
  const inside = { x: 40, y: 40, width: 50, height: 50 };
  const edgeOverlap = { x: 110, y: 110, width: 40, height: 40 };
  const outside = { x: 130, y: 20, width: 40, height: 40 };

  assert.equal(rectsIntersect(marquee, inside), true);
  assert.equal(rectsIntersect(marquee, edgeOverlap), true);
  assert.equal(rectsIntersect(marquee, outside), false);
});
