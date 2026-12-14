export interface RectBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

/**
 * Normalizes a drag start and current pointer point into a positive-dimension marquee box.
 */
export function normalizeMarqueeRect(
  startX: number,
  startY: number,
  endX: number,
  endY: number
): RectBox {
  return {
    x: Math.min(startX, endX),
    y: Math.min(startY, endY),
    width: Math.abs(endX - startX),
    height: Math.abs(endY - startY),
  };
}

/**
 * Checks whether two axis-aligned rectangles overlap.
 */
export function rectsIntersect(a: RectBox, b: RectBox): boolean {
  return (
    a.x < b.x + b.width &&
    a.x + a.width > b.x &&
    a.y < b.y + b.height &&
    a.y + a.height > b.y
  );
}
