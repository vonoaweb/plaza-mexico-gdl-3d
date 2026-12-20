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

/**
 * Exact corridor centerline waypoints (100% obstacle-free!):
 * - Exterior South Promenade: Z = 17.6 (clear of front storefronts Z <= 15.0, clear of parking stalls Z >= 20.5!)
 * - Planta Baja South Interior Corridor: Z = 9.0
 * - Planta Baja West Corridor: X = -15.6
 * - Planta Baja East Corridor: X = +23.6
 * - Planta Baja North Corridor: Z = -19.2
 * - Paseo Gastronómico Center Promenade: Z = 7.8
 * - Planta Alta South Balcony: Z = 7.4
 * - Planta Alta West Corridor: X = -14.8
 * - Planta Alta East Corridor: X = +23.2
 * - Planta Alta North Corridor: Z = -16.8
 */
export const WAY_NODES: Record<string, WayNode> = {
  // Exterior South Promenade (clear of palms & cars)
  'ent-south': {
    id: 'ent-south',
    label: 'Pórtico Principal (Av. México)',
    floor: 0,
    pos: [4.0, Y0, 17.6],
    neighbors: ['g-south-center', 'ext-south-west', 'ext-south-east'],
  },
  'ext-south-west': {
    id: 'ext-south-west',
    label: 'Andador Exterior Poniente (Zona A)',
    floor: 0,
    pos: [-13.6, Y0, 17.6],
    neighbors: ['ent-south', 'ent-chedraui'],
  },
  'ent-chedraui': {
    id: 'ent-chedraui',
    label: 'Acceso Chedraui Selecto (Pick Up)',
    floor: 0,
    pos: [-36.0, Y0, 17.6],
    neighbors: ['ext-south-west', 'chedraui-breeze'],
  },
  'chedraui-breeze': {
    id: 'chedraui-breeze',
    label: 'Pasaje Conexión Chedraui',
    floor: 0,
    pos: [-25.0, Y0, 9.0],
    neighbors: ['ent-chedraui', 'g-south-west'],
  },
  'ext-south-east': {
    id: 'ext-south-east',
    label: 'Andador Exterior Oriente (Farmacias GDL / Zaragoza)',
    floor: 0,
    pos: [22.0, Y0, 17.6],
    neighbors: ['ent-south', 'ent-east'],
  },
  'ent-east': {
    id: 'ent-east',
    label: 'Acceso Paseo Gastronómico',
    floor: 0,
    pos: [35.0, Y0, 17.6],
    neighbors: ['ext-south-east', 'zone-g-food-w', 'zone-h-approach'],
  },
  'zone-h-approach': {
    id: 'zone-h-approach',
    label: "Andador hacia Carl's Jr.",
    floor: 0,
    pos: [45.0, Y0, 20.4],
    neighbors: ['ent-east', 'zone-h'],
  },
  'zone-h': {
    id: 'zone-h',
    label: "Pabellón Carl's Jr.",
    floor: 0,
    pos: [46.0, Y0, 23.0],
    neighbors: ['zone-h-approach'],
  },
  'ent-north': {
    id: 'ent-north',
    label: 'Pórtico Suburbia (Norte)',
    floor: 0,
    pos: [4.0, Y0, -29.2],
    neighbors: ['g-north-center'],
  },

  // Planta Baja Interior South Corridor (Z = 9.0)
  'g-south-center': {
    id: 'g-south-center',
    label: 'Vestíbulo Sur (Zona A)',
    floor: 0,
    pos: [4.0, Y0, 9.0],
    neighbors: ['ent-south', 'atrium-south', 'g-south-west', 'g-south-east'],
  },
  'g-south-west': {
    id: 'g-south-west',
    label: 'Galería Sur-Poniente (Zona A)',
    floor: 0,
    pos: [-15.6, Y0, 9.0],
    neighbors: ['g-south-center', 'g-west-south', 'chedraui-breeze'],
  },
  'g-south-east': {
    id: 'g-south-east',
    label: 'Galería Sur-Oriente (Zona A)',
    floor: 0,
    pos: [23.6, Y0, 9.0],
    neighbors: ['g-south-center', 'g-east-south', 'zone-g-food-w'],
  },

  // Central Atrium Promenade (clear of central fountain at [4, -2.5] radius 3.1!)
  'atrium-south': {
    id: 'atrium-south',
    label: 'Atrio Central Sur',
    floor: 0,
    pos: [4.0, Y0, 3.0],
    neighbors: ['g-south-center', 'atrium-east', 'atrium-west'],
  },
  'atrium-west': {
    id: 'atrium-west',
    label: 'Atrio Central Poniente',
    floor: 0,
    pos: [-1.8, Y0, -2.5],
    neighbors: ['atrium-south', 'atrium-north', 'stairs-west-bottom'],
  },
  'atrium-east': {
    id: 'atrium-east',
    label: 'Atrio Central Oriente',
    floor: 0,
    pos: [9.8, Y0, -2.5],
    neighbors: ['atrium-south', 'atrium-north', 'stairs-east-bottom', 'stairs-cine-top'],
  },
  'atrium-center': {
    id: 'atrium-center',
    label: 'Atrio Central (Fuente y Eventos)',
    floor: 0,
    pos: [4.0, Y0, 2.2],
    neighbors: ['atrium-south', 'atrium-west', 'atrium-east'],
  },
  'atrium-north': {
    id: 'atrium-north',
    label: 'Atrio Central Norte',
    floor: 0,
    pos: [4.0, Y0, -8.5],
    neighbors: ['atrium-west', 'atrium-east', 'g-north-center', 'stairs-cine-top'],
  },

  // Subterranean Escalator & Sótano Level (Cinépolis + Estacionamiento Subterráneo)
  'stairs-cine-top': {
    id: 'stairs-cine-top',
    label: 'Escaleras Eléctricas al Nivel Subterráneo (Cinépolis)',
    floor: 0,
    pos: [10.6, Y0, -6.2],
    neighbors: ['atrium-east', 'atrium-north', 'stairs-cine-bottom'],
    isStairs: true,
  },
  'stairs-cine-bottom': {
    id: 'stairs-cine-bottom',
    label: 'Vestíbulo Subterráneo (Sótano)',
    floor: -1,
    pos: [10.6, YM1, -11.4],
    neighbors: ['stairs-cine-top', 'sotano-cinepolis'],
    isStairs: true,
  },
  'sotano-cinepolis': {
    id: 'sotano-cinepolis',
    label: 'Lobby y Taquilla Cinépolis (Nivel Subterráneo)',
    floor: -1,
    pos: [-3.0, YM1, -11.4],
    neighbors: ['stairs-cine-bottom', 'sotano-corridor'],
  },
  'sotano-corridor': {
    id: 'sotano-corridor',
    label: 'Andador Peatonal Subterráneo',
    floor: -1,
    pos: [-15.0, YM1, -10.5],
    neighbors: ['sotano-cinepolis', 'sotano-parking'],
  },
  'sotano-parking': {
    id: 'sotano-parking',
    label: 'Estacionamiento Subterráneo (Sótano)',
    floor: -1,
    pos: [-24.5, YM1, -6.5],
    neighbors: ['sotano-corridor'],
  },

  // West Gallery Corridor (X = -15.6)
  'g-west-south': {
    id: 'g-west-south',
    label: 'Galería Poniente Sur (Zona B)',
    floor: 0,
    pos: [-15.6, Y0, 2.0],
    neighbors: ['g-south-west', 'g-west-mid'],
  },
  'g-west-mid': {
    id: 'g-west-mid',
    label: 'Galería Poniente (Zona B)',
    floor: 0,
    pos: [-15.6, Y0, -7.6],
    neighbors: ['g-west-south', 'g-west-north'],
  },
  'g-west-north': {
    id: 'g-west-north',
    label: 'Galería Poniente Norte (Zona B)',
    floor: 0,
    pos: [-15.6, Y0, -20.6],
    neighbors: ['g-west-mid', 'g-north-west'],
  },

  // East Gallery Corridor (X = +23.6)
  'g-east-south': {
    id: 'g-east-south',
    label: 'Pasaje Oriente Sur (Zona C)',
    floor: 0,
    pos: [23.6, Y0, 2.0],
    neighbors: ['g-south-east', 'g-east-mid'],
  },
  'g-east-mid': {
    id: 'g-east-mid',
    label: 'Pasaje Oriente (Zona C)',
    floor: 0,
    pos: [23.6, Y0, -7.6],
    neighbors: ['g-east-south', 'g-east-north'],
  },
  'g-east-north': {
    id: 'g-east-north',
    label: 'Pasaje Oriente Norte (Zona C)',
    floor: 0,
    pos: [23.6, Y0, -20.6],
    neighbors: ['g-east-mid', 'g-north-east'],
  },

  // North Corridor (Z = -20.6)
  'g-north-west': {
    id: 'g-north-west',
    label: 'Corredor Norte-Poniente (Zona E)',
    floor: 0,
    pos: [-6.5, Y0, -20.6],
    neighbors: ['g-west-north', 'g-north-center'],
  },
  'g-north-center': {
    id: 'g-north-center',
    label: 'Corredor Norte (Hacia Pórtico Suburbia)',
    floor: 0,
    pos: [4.0, Y0, -20.6],
    neighbors: ['ent-north', 'atrium-north', 'g-north-west', 'g-north-east'],
  },
  'g-north-east': {
    id: 'g-north-east',
    label: 'Corredor Norte-Oriente (Zona J)',
    floor: 0,
    pos: [14.5, Y0, -20.6],
    neighbors: ['g-north-center', 'g-east-north'],
  },

  // East Wing — Paseo Gastronómico Center Promenade (Z = 7.8) & Hogar China
  'zone-g-food-w': {
    id: 'zone-g-food-w',
    label: 'Paseo Gastronómico Poniente (Zona G)',
    floor: 0,
    pos: [33.5, Y0, 7.8],
    neighbors: ['ent-east', 'g-south-east', 'zone-g-food-mid', 'zone-g-north'],
  },
  'zone-g-food-mid': {
    id: 'zone-g-food-mid',
    label: 'Paseo Gastronómico Central (Zona G)',
    floor: 0,
    pos: [42.5, Y0, 7.8],
    neighbors: ['zone-g-food-w', 'zone-g-food-e'],
  },
  'zone-g-food-e': {
    id: 'zone-g-food-e',
    label: 'Paseo Gastronómico Oriente (Zona G)',
    floor: 0,
    pos: [49.0, Y0, 7.8],
    neighbors: ['zone-g-food-mid'],
  },
  'zone-g-north': {
    id: 'zone-g-north',
    label: 'Pórtico Hogar China (Local G)',
    floor: 0,
    pos: [33.5, Y0, -10.5],
    neighbors: ['zone-g-food-w'],
  },

  // Escalators connecting Planta Baja <-> Planta Alta (clean open mezzanine portals!)
  'stairs-west-bottom': {
    id: 'stairs-west-bottom',
    label: 'Escaleras Eléctricas Poniente (Planta Baja)',
    floor: 0,
    pos: [-6.0, Y0, -2.5],
    neighbors: ['atrium-west', 'stairs-west-top'],
    isStairs: true,
  },
  'stairs-west-top': {
    id: 'stairs-west-top',
    label: 'Escaleras Eléctricas Poniente (Planta Alta)',
    floor: 1,
    pos: [-12.0, Y1, -2.5],
    neighbors: ['stairs-west-bottom', 'u-west-mid'],
    isStairs: true,
  },
  'stairs-east-bottom': {
    id: 'stairs-east-bottom',
    label: 'Escaleras Eléctricas Oriente (Planta Baja)',
    floor: 0,
    pos: [14.0, Y0, -2.5],
    neighbors: ['atrium-east', 'stairs-east-top'],
    isStairs: true,
  },
  'stairs-east-top': {
    id: 'stairs-east-top',
    label: 'Escaleras Eléctricas Oriente (Planta Alta)',
    floor: 1,
    pos: [20.0, Y1, -2.5],
    neighbors: ['stairs-east-bottom', 'u-east-mid'],
    isStairs: true,
  },

  // Planta Alta Mezzanine Ring (cleanly centered inside wide upper balconies!)
  'u-west-south': {
    id: 'u-west-south',
    label: 'Mezzanine Poniente Sur (Planta Alta)',
    floor: 1,
    pos: [-14.8, Y1, 7.4],
    neighbors: ['u-west-mid', 'u-south-center'],
  },
  'u-west-mid': {
    id: 'u-west-mid',
    label: 'Mezzanine Poniente (Pro Fitness Gym)',
    floor: 1,
    pos: [-14.8, Y1, -2.5],
    neighbors: ['stairs-west-top', 'u-west-south', 'u-west-north'],
  },
  'u-west-north': {
    id: 'u-west-north',
    label: 'Mezzanine Norte-Poniente (Steren Shop)',
    floor: 1,
    pos: [-14.8, Y1, -16.8],
    neighbors: ['u-west-mid', 'u-north-west'],
  },
  'u-north-west': {
    id: 'u-north-west',
    label: 'Galería Norte Alta Poniente (Zona D)',
    floor: 1,
    pos: [-5.0, Y1, -16.8],
    neighbors: ['u-west-north', 'u-north-east'],
  },
  'u-north-east': {
    id: 'u-north-east',
    label: 'Galería Norte Alta Oriente (Cafés Moka / Zona D)',
    floor: 1,
    pos: [10.0, Y1, -16.8],
    neighbors: ['u-north-west', 'u-east-north'],
  },
  'u-east-north': {
    id: 'u-east-north',
    label: 'Mezzanine Oriente Norte (Zona D)',
    floor: 1,
    pos: [23.2, Y1, -16.8],
    neighbors: ['u-north-east', 'u-east-mid'],
  },
  'u-east-mid': {
    id: 'u-east-mid',
    label: 'Mezzanine Oriente (Zona D)',
    floor: 1,
    pos: [23.2, Y1, -2.5],
    neighbors: ['stairs-east-top', 'u-east-north', 'u-east-south'],
  },
  'u-east-south': {
    id: 'u-east-south',
    label: 'Mezzanine Oriente Sur (Acceso D33)',
    floor: 1,
    pos: [23.2, Y1, 7.4],
    neighbors: ['u-east-mid', 'u-south-east'],
  },
  'u-south-east': {
    id: 'u-south-east',
    label: 'Pasaje Boutique D33 Oriente (Planta Alta)',
    floor: 1,
    pos: [14.0, Y1, 7.4],
    neighbors: ['u-east-south', 'u-south-center'],
  },
  'u-south-center': {
    id: 'u-south-center',
    label: 'Balcón Sur sobre Atrio (Pasaje D33)',
    floor: 1,
    pos: [-2.0, Y1, 7.4],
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
  const dy = (a[1] - b[1]) * 1.4;
  const dz = a[2] - b[2];
  return Math.sqrt(dx * dx + dy * dy + dz * dz);
}

export function computeWayfindingRoute(entranceId: string, destination: StoreItem): ComputedRoute {
  const entrance = ENTRANCES.find((e) => e.id === entranceId) ?? ENTRANCES[0];
  const startId = entrance.nodeId;

  // Front-row exterior stores facing South on Av. México can be reached directly along the outer promenade!
  const exteriorTargetMap: Record<string, string> = {
    'librerias-gonvill': 'ext-south-west',
    marti: 'ext-south-west',
    'garmin-mountravel': 'ext-south-west',
    gnc: 'ent-south',
    'mas-vision': 'ent-south',
    'farmacias-guadalajara': 'ext-south-east',
    'banco-actinver': 'ext-south-east',
    zaragoza: 'ext-south-east',
  };

  const targetId =
    exteriorTargetMap[destination.id] ??
    (WAY_NODES[destination.wayNode] ? destination.wayNode : 'atrium-south');

  // Dijkstra shortest corridor path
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

  // Clean L-shaped approach right up to the storefront door threshold (NEVER cutting through adjacent stores!)
  const finalY = destination.floor === 1 ? Y1 : destination.floor === -1 ? YM1 : Y0;
  const lastPt = points[points.length - 1];
  const [dx, dz] = destination.doorPoint;

  // Slide along corridor axis first, then turn perpendicular into the storefront door!
  if (destination.facing === 'N' || destination.facing === 'S') {
    if (Math.abs(dx - lastPt[0]) > 0.6) {
      points.push([dx, finalY, lastPt[2]]);
    }
    if (Math.abs(dz - lastPt[2]) > 0.5) {
      points.push([dx, finalY, dz]);
    }
  } else {
    if (Math.abs(dz - lastPt[2]) > 0.6) {
      points.push([lastPt[0], finalY, dz]);
    }
    if (Math.abs(dx - lastPt[0]) > 0.5) {
      points.push([dx, finalY, dz]);
    }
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
