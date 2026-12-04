export type GraphPoint = { x: number; y: number };

type ForcesNode = { x: number; y: number; vx: number; vy: number };

/**
 * Deterministic force-directed layout. Runs a fixed number of iterations so
 * the same graph always renders in the same place, and samples repulsion for
 * large graphs to keep the work per tick bounded.
 */
export function layoutGraph(
  nodes: Array<{ id: string }>,
  edges: Array<{ source: string; target: string }>,
  width: number,
  height: number,
): Record<string, GraphPoint> {
  const count = nodes.length;
  if (count === 0) return {};

  const safeWidth = Math.max(320, width);
  const safeHeight = Math.max(320, height);
  const centerX = safeWidth / 2;
  const centerY = safeHeight / 2;
  const padding = Math.min(56, Math.max(24, Math.min(safeWidth, safeHeight) * 0.07));

  const positions: ForcesNode[] = nodes.map((_, index) => {
    if (count === 1) {
      return { x: centerX, y: centerY, vx: 0, vy: 0 };
    }
    const angle = index * 2.399963229728653;
    const radius =
      Math.min(safeWidth, safeHeight) * (0.12 + 0.32 * Math.sqrt((index + 0.5) / count));
    return {
      x: centerX + Math.cos(angle) * radius,
      y: centerY + Math.sin(angle) * radius,
      vx: 0,
      vy: 0,
    };
  });

  const indexById = new Map(nodes.map((node, index) => [node.id, index]));
  const neighbors: number[][] = Array.from({ length: count }, () => []);
  const springs: Array<[number, number]> = [];
  for (const edge of edges) {
    const source = indexById.get(edge.source);
    const target = indexById.get(edge.target);
    if (source === undefined || target === undefined || source === target) continue;
    springs.push([source, target]);
    neighbors[source].push(target);
    neighbors[target].push(source);
  }

  const ideal = Math.min(
    160,
    Math.max(64, Math.sqrt((safeWidth * safeHeight) / Math.max(1, count)) * 0.5),
  );
  const charge = Math.max(1400, ideal * ideal * 0.35);
  const sampleCount = Math.min(
    count - 1,
    count > 800 ? 20 : count > 300 ? 32 : Math.max(0, count - 1),
  );
  const iterations = count > 800 ? 140 : count > 300 ? 190 : 260;
  const maxStep = Math.max(6, ideal * 0.3);

  for (let step = 0; step < iterations; step += 1) {
    const alpha = 1 - step / iterations;

    for (let index = 0; index < count; index += 1) {
      const point = positions[index];
      point.vx += (centerX - point.x) * 0.0022 * alpha;
      point.vy += (centerY - point.y) * 0.0022 * alpha;
    }

    if (count > 1 && sampleCount > 0) {
      for (let index = 0; index < count; index += 1) {
        for (let sample = 0; sample < sampleCount; sample += 1) {
          const offset = Math.floor((sample * (count - 1)) / sampleCount);
          const other = (index + 1 + offset) % count;
          if (other === index) continue;
          repel(positions, index, other, charge, alpha);
        }
        for (const neighbor of neighbors[index]) {
          if (neighbor <= index) continue;
          repel(positions, index, neighbor, charge, alpha);
        }
      }
    }

    for (const [source, target] of springs) {
      const a = positions[source];
      const b = positions[target];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const distance = Math.hypot(dx, dy) || 0.01;
      const force = (distance - ideal) * 0.014 * alpha;
      const fx = (dx / distance) * force;
      const fy = (dy / distance) * force;
      a.vx += fx;
      a.vy += fy;
      b.vx -= fx;
      b.vy -= fy;
    }

    for (const point of positions) {
      point.vx *= 0.82;
      point.vy *= 0.82;
      const speed = Math.hypot(point.vx, point.vy);
      if (speed > maxStep) {
        point.vx = (point.vx / speed) * maxStep;
        point.vy = (point.vy / speed) * maxStep;
      }
      point.x = clamp(point.x + point.vx, padding, safeWidth - padding);
      point.y = clamp(point.y + point.vy, padding, safeHeight - padding);
    }
  }

  const result: Record<string, GraphPoint> = {};

  if (count > 1) {
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    for (const point of positions) {
      minX = Math.min(minX, point.x);
      maxX = Math.max(maxX, point.x);
      minY = Math.min(minY, point.y);
      maxY = Math.max(maxY, point.y);
    }
    const spanX = maxX - minX;
    const spanY = maxY - minY;
    if (spanX > 1 || spanY > 1) {
      const fit = Math.min(
        (safeWidth - padding * 2) / Math.max(spanX, 1),
        (safeHeight - padding * 2) / Math.max(spanY, 1),
      );
      const scale = Math.min(1.9, Math.max(0.7, fit));
      const midX = (minX + maxX) / 2;
      const midY = (minY + maxY) / 2;
      for (const point of positions) {
        point.x = clamp(centerX + (point.x - midX) * scale, padding, safeWidth - padding);
        point.y = clamp(centerY + (point.y - midY) * scale, padding, safeHeight - padding);
      }
    }
  }

  nodes.forEach((node, index) => {
    result[node.id] = {
      x: Math.round(positions[index].x * 100) / 100,
      y: Math.round(positions[index].y * 100) / 100,
    };
  });
  return result;
}

function repel(
  positions: ForcesNode[],
  index: number,
  other: number,
  charge: number,
  alpha: number,
) {
  const a = positions[index];
  const b = positions[other];
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  const distanceSquared = dx * dx + dy * dy;
  if (distanceSquared < 0.01) {
    a.vx += (index % 2 === 0 ? 0.5 : -0.5) * alpha;
    a.vy += (other % 2 === 0 ? 0.5 : -0.5) * alpha;
    return;
  }
  const distance = Math.sqrt(distanceSquared);
  const force = (charge / distanceSquared) * alpha;
  const fx = (dx / distance) * force;
  const fy = (dy / distance) * force;
  a.vx += fx;
  a.vy += fy;
  b.vx -= fx;
  b.vy -= fy;
}

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}
