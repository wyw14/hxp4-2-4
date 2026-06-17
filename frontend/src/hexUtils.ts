import { HexCoord, HexCell, HexType } from './types';

export const HEX_DIRECTIONS: HexCoord[] = [
  { q: 1, r: 0 },
  { q: 1, r: -1 },
  { q: 0, r: -1 },
  { q: -1, r: 0 },
  { q: -1, r: 1 },
  { q: 0, r: 1 },
];

export function coordKey(coord: HexCoord): string {
  return `${coord.q},${coord.r}`;
}

export function parseCoordKey(key: string): HexCoord {
  const [q, r] = key.split(',').map(Number);
  return { q, r };
}

export function hexDistance(a: HexCoord, b: HexCoord): number {
  return (Math.abs(a.q - b.q) + Math.abs(a.q + a.r - b.q - b.r) + Math.abs(a.r - b.r)) / 2;
}

export function getNeighbors(coord: HexCoord): HexCoord[] {
  return HEX_DIRECTIONS.map((d) => ({
    q: coord.q + d.q,
    r: coord.r + d.r,
  }));
}

export function isInRadius(coord: HexCoord, radius: number): boolean {
  const s = -coord.q - coord.r;
  return Math.abs(coord.q) <= radius && Math.abs(coord.r) <= radius && Math.abs(s) <= radius;
}

export function generateHexGrid(radius: number): HexCoord[] {
  const cells: HexCoord[] = [];
  for (let q = -radius; q <= radius; q++) {
    const r1 = Math.max(-radius, -q - radius);
    const r2 = Math.min(radius, -q + radius);
    for (let r = r1; r <= r2; r++) {
      cells.push({ q, r });
    }
  }
  return cells;
}

export function findPathAStar(
  start: HexCoord,
  goal: HexCoord,
  cells: Record<string, HexCell>,
  gridRadius: number,
  blockedTypes: HexType[] = [HexType.POLLUTED]
): HexCoord[] | null {
  const startKey = coordKey(start);
  const goalKey = coordKey(goal);

  if (startKey === goalKey) return [start];

  const openSet = new Map<string, { coord: HexCoord; f: number; g: number }>();
  const cameFrom = new Map<string, HexCoord>();
  const gScore = new Map<string, number>();

  openSet.set(startKey, { coord: start, f: hexDistance(start, goal), g: 0 });
  gScore.set(startKey, 0);

  while (openSet.size > 0) {
    let currentKey: string | null = null;
    let currentF = Infinity;

    for (const [key, val] of openSet) {
      if (val.f < currentF) {
        currentF = val.f;
        currentKey = key;
      }
    }

    if (!currentKey) break;

    const current = openSet.get(currentKey)!;

    if (currentKey === goalKey) {
      const path: HexCoord[] = [];
      let curr = goalKey;
      while (cameFrom.has(curr) || curr === startKey) {
        path.unshift(parseCoordKey(curr));
        if (curr === startKey) break;
        const prev = cameFrom.get(curr);
        if (!prev) break;
        curr = coordKey(prev);
      }
      return path;
    }

    openSet.delete(currentKey);

    const neighbors = getNeighbors(current.coord);

    for (const neighbor of neighbors) {
      if (!isInRadius(neighbor, gridRadius)) continue;

      const neighborKey = coordKey(neighbor);
      const cell = cells[neighborKey];

      if (cell && blockedTypes.includes(cell.type)) continue;

      const tentativeG = (gScore.get(currentKey) ?? Infinity) + 1;

      if (tentativeG < (gScore.get(neighborKey) ?? Infinity)) {
        cameFrom.set(neighborKey, current.coord);
        gScore.set(neighborKey, tentativeG);
        const f = tentativeG + hexDistance(neighbor, goal);
        openSet.set(neighborKey, { coord: neighbor, f, g: tentativeG });
      }
    }
  }

  return null;
}

export interface PixelCoord {
  x: number;
  y: number;
}

export function hexToPixel(coord: HexCoord, size: number): PixelCoord {
  const x = size * (3 / 2) * coord.q;
  const y = size * (Math.sqrt(3) / 2 * coord.q + Math.sqrt(3) * coord.r);
  return { x, y };
}

export function hexCorners(center: PixelCoord, size: number): PixelCoord[] {
  const corners: PixelCoord[] = [];
  for (let i = 0; i < 6; i++) {
    const angle = (Math.PI / 180) * (60 * i - 30);
    corners.push({
      x: center.x + size * Math.cos(angle),
      y: center.y + size * Math.sin(angle),
    });
  }
  return corners;
}

export function hexCornersPath(center: PixelCoord, size: number): string {
  const corners = hexCorners(center, size);
  return corners.map((c, i) => `${i === 0 ? 'M' : 'L'} ${c.x} ${c.y}`).join(' ') + ' Z';
}

export interface NutrientAnalysis {
  nutrientId: string;
  coord: HexCoord;
  distance: number;
  path: HexCoord[];
  firstStep: HexCoord | null;
}

export interface StrategyResult {
  nutrientAnalyses: NutrientAnalysis[];
  recommendedTarget: NutrientAnalysis | null;
  recommendedFirstStep: HexCoord | null;
  recommendedDirection: string;
}

const DIRECTION_NAMES: { dir: HexCoord; name: string }[] = [
  { dir: { q: 1, r: 0 }, name: '东 →' },
  { dir: { q: 1, r: -1 }, name: '东北 ↗' },
  { dir: { q: 0, r: -1 }, name: '北 ↑' },
  { dir: { q: -1, r: 0 }, name: '西 ←' },
  { dir: { q: -1, r: 1 }, name: '西南 ↙' },
  { dir: { q: 0, r: 1 }, name: '南 ↓' },
];

export function getDirectionName(from: HexCoord, to: HexCoord): string {
  const dq = to.q - from.q;
  const dr = to.r - from.r;
  for (const { dir, name } of DIRECTION_NAMES) {
    if (dir.q === dq && dir.r === dr) {
      return name;
    }
  }
  return '附近';
}

export function analyzeStrategy(
  gameState: {
    cells: Record<string, HexCell>;
    myceliumCells: HexCoord[];
    nutrients: string[];
    connectedNutrients: string[];
    gridRadius: number;
  }
): StrategyResult {
  const { cells, myceliumCells, nutrients, connectedNutrients, gridRadius } = gameState;

  const unconnectedIds = nutrients.filter((id) => !connectedNutrients.includes(id));

  if (unconnectedIds.length === 0) {
    return {
      nutrientAnalyses: [],
      recommendedTarget: null,
      recommendedFirstStep: null,
      recommendedDirection: '所有营养源已连接！',
    };
  }

  const nutrientCells = Object.values(cells).filter(
    (c) => c.nutrientId && unconnectedIds.includes(c.nutrientId)
  );

  const myceliumSet = new Set(myceliumCells.map(coordKey));

  const analyses: NutrientAnalysis[] = [];

  for (const nutrientCell of nutrientCells) {
    if (!nutrientCell.nutrientId) continue;

    let bestPath: HexCoord[] | null = null;
    let bestDistance = Infinity;
    let bestFromMycelium: HexCoord | null = null;

    for (const myceliumCoord of myceliumCells) {
      const path = findPathAStar(
        myceliumCoord,
        nutrientCell.coord,
        cells,
        gridRadius,
        [HexType.POLLUTED]
      );

      if (path && path.length - 1 < bestDistance) {
        bestDistance = path.length - 1;
        bestPath = path;
        bestFromMycelium = myceliumCoord;
      }
    }

    if (bestPath && bestDistance < Infinity) {
      const firstStep = bestPath.length >= 2 ? bestPath[1] : null;
      analyses.push({
        nutrientId: nutrientCell.nutrientId,
        coord: nutrientCell.coord,
        distance: bestDistance,
        path: bestPath,
        firstStep,
      });
    }
  }

  analyses.sort((a, b) => a.distance - b.distance);

  const recommendedTarget = analyses.length > 0 ? analyses[0] : null;
  const recommendedFirstStep = recommendedTarget?.firstStep ?? null;

  let recommendedDirection = '暂无推荐';
  if (recommendedTarget && recommendedFirstStep) {
    const fromCoord = recommendedTarget.path[0];
    recommendedDirection = getDirectionName(fromCoord, recommendedFirstStep);
  }

  return {
    nutrientAnalyses: analyses,
    recommendedTarget,
    recommendedFirstStep,
    recommendedDirection,
  };
}
