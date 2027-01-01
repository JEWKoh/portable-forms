/** The modules an SVG code draws, read back from the text of its path, so a test needs no image decoder. */
export function modulesOf(svg: Element): boolean[][] {
  const [, , w] = (svg.getAttribute('viewBox') ?? '').split(' ').map(Number);
  const size = (w ?? 0) - 8;
  const grid = Array.from({ length: size }, () => Array.from({ length: size }, () => false));
  for (const m of (svg.querySelector('path')?.getAttribute('d') ?? '').matchAll(/M(\d+) (\d+)h(\d+)v1h-\d+z/g)) {
    const [x, y, run] = [Number(m[1]) - 4, Number(m[2]) - 4, Number(m[3])];
    for (let i = 0; i < run; i++) (grid[y] as boolean[])[x + i] = true;
  }
  return grid;
}
