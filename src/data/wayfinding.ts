import { StoreItem, ENTRANCES, FloorLevel, formatFloorLabel } from './plazaData';

export interface WayNode {
  id: string;
  label: string;
  floor: FloorLevel;
  pos: [number, number, number];
  neighbors: string[];
  isStairs?: boolean;
}

const YM1 = -4.95; // Nivel Subterráneo / Sótano (Cinépolis y Estacionamiento)
const Y0 = 0.45; // Planta Baja walkable elevation
const Y1 = 5.65; // Planta Alta walkable elevation

export const WAY_NODES: Record<string, WayNode> = {
  // Entrances
  'ent-south': {
    id: 'ent-south',
    label: 'Pórtico Principal (Av. México)',
    floor: 0,
    pos: [4, Y0, 18.5],
    neighbors: ['g-south-center', 'ent-chedraui', 'ent-east'],
  },
  'ent-chedraui': {
    id: 'ent-chedraui',
    label: 'Acceso Chedraui Selecto',
    floor: 0,
    pos: [-38, Y0, 18.5],
    neighbors: ['ent-south', 'chedraui-door', 'g-south-west'],
  },
  'chedraui-door': {
    id: 'chedraui-door',
    label: 'Entrada Pick Up Chedraui Selecto',
    floor: 0,
    pos: [-38, Y0, 14.5],
    neighbors: ['ent-chedraui', 'g-west-south'],
  },
  'ent-north': {
    id: 'ent-north',
    label: 'Pórtico Suburbia (Norte)',
    floor: 0,
    pos: [4, Y0, -29.5],
    neighbors: ['g-north-center'],
  },
  'ent-east': {
    id: 'ent-east',
    label: 'Acceso Paseo Gastronómico',
    floor: 0,
    pos: [37, Y0, 18.5],
    neighbors: ['ent-south', 'zone-g-food', 'zone-h'],
  },
  'zone-h': {
    id: 'zone-h',
    label: "Pabellón Carl's Jr.",
    floor: 0,
    pos: [44, Y0, 23.5],
    neighbors: ['ent-east'],
  },

  // Ground floor main gallery ring
  'g-south-center': {
    id: 'g-south-center',
    label: 'Vestíbulo Sur (Zona A)',
    floor: 0,
    pos: [4, Y0, 9.6],
    neighbors: ['ent-south', 'atrium-south', 'g-south-west', 'g-south-east'],
  },
  'g-south-west': {
    id: 'g-south-west',
    label: 'Galería Sur-Poniente (Zona A)',
    floor: 0,
    pos: [-11.5, Y0, 9.6],
    neighbors: ['g-south-center', 'g-west-south', 'ent-chedraui'],
  },
  'g-south-east': {
    id: 'g-south-east',
    label: 'Galería Sur-Oriente (Farmacias GDL / Zaragoza)',
    floor: 0,
    pos: [17.5, Y0, 9.6],
    neighbors: ['g-south-center', 'g-east-south', 'zone-g-food'],
  },

  // Central Atrium
  'atrium-south': {
    id: 'atrium-south',
    label: 'Atrio Central Sur',
    floor: 0,
    pos: [4, Y0, 3.8],
    neighbors: ['g-south-center', 'atrium-center', 'g-west-south', 'g-east-south'],
  },
  'atrium-center': {
    id: 'atrium-center',
    label: 'Atrio Central (Fuente y Eventos)',
    floor: 0,
    pos: [4, Y0, -2.5],
    neighbors: ['atrium-south', 'atrium-north', 'stairs-west-bottom', 'stairs-east-bottom'],
  },
  'atrium-north': {
    id: 'atrium-north',
    label: 'Atrio Central Norte (Bajada a Cinépolis)',
    floor: 0,
    pos: [4, Y0, -10.5],
    neighbors: ['atrium-center', 'g-north-center', 'g-west-north', 'g-east-north', 'stairs-cine-top'],
  },

  // Subterranean Escalator & Sótano Level (Cinépolis + Underground Parking)
  'stairs-cine-top': {
    id: 'stairs-cine-top',
    label: 'Escaleras al Nivel Subterráneo (Cinépolis)',
    floor: 0,
    pos: [2.5, Y0, -12.6],
    neighbors: ['atrium-north', 'g-north-center', 'stairs-cine-bottom'],
    isStairs: true,
  },
  'stairs-cine-bottom': {
    id: 'stairs-cine-bottom',
    label: 'Vestíbulo Subterráneo (Nivel Sótano)',
    floor: -1,
    pos: [2.5, YM1, -15.6],
    neighbors: ['stairs-cine-top', 'sotano-cinepolis', 'sotano-corridor'],
    isStairs: true,
  },
  'sotano-cinepolis': {
    id: 'sotano-cinepolis',
    label: 'Lobby y Taquilla Cinépolis (Subterráneo)',
    floor: -1,
    pos: [-4, YM1, -17.5],
    neighbors: ['stairs-cine-bottom', 'sotano-corridor'],
  },
  'sotano-corridor': {
    id: 'sotano-corridor',
    label: 'Pasillo Subterráneo (Conexión Estacionamiento)',
    floor: -1,
    pos: [-15, YM1, -10.5],
    neighbors: ['stairs-cine-bottom', 'sotano-cinepolis', 'sotano-parking'],
  },
  'sotano-parking': {
    id: 'sotano-parking',
    label: 'Estacionamiento Subterráneo (Sótano)',
    floor: -1,
    pos: [-24, YM1, -6.0],
    neighbors: ['sotano-corridor'],
  },

  // West Gallery (Zona B)
  'g-west-south': {
    id: 'g-west-south',
    label: 'Galería Poniente Sur (Zona B)',
    floor: 0,
    pos: [-16.6, Y0, 2.5],
    neighbors: ['g-south-west', 'atrium-south', 'g-west-mid', 'chedraui-door', 'stairs-west-bottom'],
  },
  'g-west-mid': {
    id: 'g-west-mid',
    label: 'Galería Poniente (Zona B)',
    floor: 0,
    pos: [-16.6, Y0, -6.5],
    neighbors: ['g-west-south', 'g-west-north', 'stairs-west-bottom'],
  },
  'g-west-north': {
    id: 'g-west-north',
    label: 'Galería Poniente Norte (Zona B)',
    floor: 0,
    pos: [-16.6, Y0, -15.5],
    neighbors: ['g-west-mid', 'atrium-north', 'g-north-center'],
  },

  // East Gallery (Zona C)
  'g-east-south': {
    id: 'g-east-south',
    label: 'Pasaje Oriente Sur (Zona C)',
    floor: 0,
    pos: [23.8, Y0, 2.5],
    neighbors: ['g-south-east', 'atrium-south', 'g-east-mid', 'zone-g-food', 'stairs-east-bottom'],
  },
  'g-east-mid': {
    id: 'g-east-mid',
    label: 'Pasaje Oriente (Zona C)',
    floor: 0,
    pos: [23.8, Y0, -6.5],
    neighbors: ['g-east-south', 'g-east-north', 'zone-g-north', 'stairs-east-bottom'],
  },
  'g-east-north': {
    id: 'g-east-north',
    label: 'Pasaje Oriente Norte (Zona C)',
    floor: 0,
    pos: [23.8, Y0, -15.5],
    neighbors: ['g-east-mid', 'atrium-north', 'g-north-east'],
  },

  // North Corridor (Zona E/J)
  'g-north-center': {
    id: 'g-north-center',
    label: 'Corredor Norte (Hacia Pórtico Suburbia)',
    floor: 0,
    pos: [4, Y0, -21.5],
    neighbors: ['ent-north', 'atrium-north', 'g-west-north', 'g-north-east'],
  },
  'g-north-east': {
    id: 'g-north-east',
    label: 'Pasillo Norte-Oriente (Zonas E y J)',
    floor: 0,
    pos: [16.5, Y0, -21.5],
    neighbors: ['g-north-center', 'g-east-north'],
  },

  // East Wing (Zona G)
  'zone-g-food': {
    id: 'zone-g-food',
    label: 'Paseo Gastronómico (Zona G)',
    floor: 0,
    pos: [37, Y0, 7.2],
    neighbors: ['ent-east', 'g-south-east', 'g-east-south', 'zone-g-north'],
  },
  'zone-g-north': {
    id: 'zone-g-north',
    label: 'Pórtico Hogar China (Local G)',
    floor: 0,
    pos: [35.5, Y0, -7.5],
    neighbors: ['zone-g-food', 'g-east-mid'],
  },

  // Escalators / Stairs connecting Planta Baja <-> Planta Alta
  'stairs-west-bottom': {
    id: 'stairs-west-bottom',
    label: 'Escaleras Poniente (Planta Baja)',
    floor: 0,
    pos: [-8.5, Y0, -2.5],
    neighbors: ['atrium-center', 'g-west-mid', 'g-west-south', 'stairs-west-top'],
    isStairs: true,
  },
  'stairs-west-top': {
    id: 'stairs-west-top',
    label: 'Escaleras Poniente (Planta Alta)',
    floor: 1,
    pos: [-11.5, Y1, -2.5],
    neighbors: ['stairs-west-bottom', 'u-west-mid', 'u-west-south', 'u-west-north'],
    isStairs: true,
  },
  'stairs-east-bottom': {
    id: 'stairs-east-bottom',
    label: 'Escaleras Eléctricas Oriente (Planta Baja)',
    floor: 0,
    pos: [16.5, Y0, -2.5],
    neighbors: ['atrium-center', 'g-east-mid', 'g-east-south', 'stairs-east-top'],
    isStairs: true,
  },
  'stairs-east-top': {
    id: 'stairs-east-top',
    label: 'Escaleras Eléctricas Oriente (Planta Alta)',
    floor: 1,
    pos: [18.5, Y1, -2.5],
    neighbors: ['stairs-east-bottom', 'u-east-mid', 'u-east-south', 'u-east-north'],
    isStairs: true,
  },

  // Upper Floor Mezzanine Ring (Planta Alta — Zona D & D33)
  'u-west-south': {
    id: 'u-west-south',
    label: 'Mezzanine Poniente Sur (Planta Alta)',
    floor: 1,
    pos: [-11.8, Y1, 7.5],
    neighbors: ['stairs-west-top', 'u-west-mid', 'u-south-center'],
  },
  'u-west-mid': {
    id: 'u-west-mid',
    label: 'Mezzanine Poniente (Pro Fitness Gym)',
    floor: 1,
    pos: [-11.8, Y1, -5.5],
    neighbors: ['stairs-west-top', 'u-west-south', 'u-west-north'],
  },
  'u-west-north': {
    id: 'u-west-north',
    label: 'Mezzanine Norte-Poniente (Steren / Cinépolis)',
    floor: 1,
    pos: [-11.8, Y1, -14.2],
    neighbors: ['stairs-west-top', 'u-west-mid', 'u-north-west'],
  },
  'u-north-west': {
    id: 'u-north-west',
    label: 'Lobby Cinépolis (Planta Alta)',
    floor: 1,
    pos: [-2, Y1, -14.2],
    neighbors: ['u-west-north', 'u-north-east'],
  },
  'u-north-east': {
    id: 'u-north-east',
    label: 'Galería Norte Alta (Cafés Moka / Zona D)',
    floor: 1,
    pos: [12, Y1, -14.2],
    neighbors: ['u-north-west', 'u-east-north'],
  },
  'u-east-north': {
    id: 'u-east-north',
    label: 'Mezzanine Oriente Norte (Zona D)',
    floor: 1,
    pos: [21.5, Y1, -14.2],
    neighbors: ['u-north-east', 'u-east-mid', 'stairs-east-top'],
  },
  'u-east-mid': {
    id: 'u-east-mid',
    label: 'Mezzanine Oriente (Zona D)',
    floor: 1,
    pos: [21.5, Y1, -4.5],
    neighbors: ['stairs-east-top', 'u-east-north', 'u-east-south'],
  },
  'u-east-south': {
    id: 'u-east-south',
    label: 'Mezzanine Oriente Sur (Acceso D33)',
    floor: 1,
    pos: [21.5, Y1, 8.8],
    neighbors: ['stairs-east-top', 'u-east-mid', 'u-south-east'],
  },
  'u-south-east': {
    id: 'u-south-east',
    label: 'Pasaje Boutique D33 (Planta Alta)',
    floor: 1,
    pos: [13, Y1, 8.8],
    neighbors: ['u-east-south', 'u-south-center'],
  },
  'u-south-center': {
    id: 'u-south-center',
    label: 'Balcón Sur sobre Atrio (Planta Alta)',
    floor: 1,
    pos: [2, Y1, 8.8],
    neighbors: ['u-south-east', 'u-west-south'],
  },
};

export interface ComputedRoute {
  points: [number, number, number][];
  steps: string[];
  distanceMeters: number;
  walkMinutes: number;
  changesFloor: boolean;
  originName: string;
  destination: StoreItem;
}

function dist3(a: [number, number, number], b: [number, number, number]): number {
  const dx = a[0] - b[0];
  const dy = (a[1] - b[1]) * 1.4; // slight cost penalty for stairs
  const dz = a[2] - b[2];
  return Math.sqrt(dx * dx + dy * dy + dz * dz);
}

export function computeWayfindingRoute(entranceId: string, destination: StoreItem): ComputedRoute {
  const entrance = ENTRANCES.find((e) => e.id === entranceId) ?? ENTRANCES[0];
  const startId = entrance.nodeId;
  const targetId = WAY_NODES[destination.wayNode] ? destination.wayNode : 'atrium-center';

  // Dijkstra
  const distances: Record<string, number> = {};
  const previous: Record<string, string | null> = {};
  const unvisited = new Set<string>(Object.keys(WAY_NODES));

  for (const key of unvisited) {
    distances[key] = Infinity;
    previous[key] = null;
  }
  distances[startId] = 0;

  while (unvisited.size > 0) {
    let closest: string | null = null;
    let best = Infinity;
    for (const id of unvisited) {
      if (distances[id] < best) {
        best = distances[id];
        closest = id;
      }
    }
    if (!closest || closest === targetId || best === Infinity) break;
    unvisited.delete(closest);

    const node = WAY_NODES[closest];
    for (const neighborId of node.neighbors) {
      if (!unvisited.has(neighborId) || !WAY_NODES[neighborId]) continue;
      const alt = distances[closest] + dist3(node.pos, WAY_NODES[neighborId].pos);
      if (alt < distances[neighborId]) {
        distances[neighborId] = alt;
        previous[neighborId] = closest;
      }
    }
  }

  const nodePath: WayNode[] = [];
  let curr: string | null = targetId;
  while (curr) {
    nodePath.unshift(WAY_NODES[curr]);
    curr = previous[curr];
  }
  if (nodePath.length === 0 || nodePath[0].id !== startId) {
    nodePath.length = 0;
    nodePath.push(WAY_NODES[startId], WAY_NODES[targetId]);
  }

  const points: [number, number, number][] = nodePath.map((n) => [...n.pos]);

  // Add final step right up to the destination storefront elevation
  const finalY = destination.floor === 1 ? Y1 : destination.floor === -1 ? YM1 : Y0;
  const lastPt = points[points.length - 1];
  const destPt: [number, number, number] = [destination.position[0], finalY, destination.position[2]];
  if (dist3(lastPt, destPt) > 1.2) {
    // Move slightly toward front of store rather than center of huge anchor
    const pull = destination.anchor ? 0.55 : 0.78;
    points.push([
      lastPt[0] + (destPt[0] - lastPt[0]) * pull,
      finalY,
      lastPt[2] + (destPt[2] - lastPt[2]) * pull,
    ]);
  }

  let totalUnits = 0;
  for (let i = 1; i < points.length; i++) {
    totalUnits += dist3(points[i - 1], points[i]);
  }
  const distanceMeters = Math.max(12, Math.round(totalUnits * 1.65));
  const walkMinutes = Math.max(1, Math.round(distanceMeters / 68));

  const uniqueFloors = new Set(nodePath.map((n) => n.floor));
  const changesFloor = uniqueFloors.size > 1;

  const steps: string[] = [];
  steps.push(`Inicia en ${entrance.name}`);
  for (let i = 1; i < nodePath.length; i++) {
    const prev = nodePath[i - 1];
    const next = nodePath[i];
    if (next.floor > prev.floor) {
      steps.push(`Sube por ${prev.label} hacia ${formatFloorLabel(next.floor)}`);
    } else if (next.floor < prev.floor) {
      steps.push(`Baja por ${prev.label} hacia ${formatFloorLabel(next.floor)}`);
    } else if (i === nodePath.length - 1 || i % 2 === 1) {
      steps.push(`Continúa por ${next.label}`);
    }
  }
  steps.push(
    `Llegas a ${destination.name} (Local ${destination.local} · ${formatFloorLabel(destination.floor)})`
  );

  return {
    points,
    steps,
    distanceMeters,
    walkMinutes,
    changesFloor,
    originName: entrance.name,
    destination,
  };
}
