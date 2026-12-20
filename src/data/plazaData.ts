export type CategoryId =
  | 'all'
  | 'autoservicio'
  | 'gastronomia'
  | 'moda'
  | 'entretenimiento'
  | 'deportes'
  | 'salud'
  | 'belleza'
  | 'opticas'
  | 'servicios'
  | 'uniformes'
  | 'tecnologia'
  | 'escuelas'
  | 'hogar';

export type FloorLevel = -1 | 0 | 1; // -1 = Nivel Subterráneo, 0 = Planta Baja, 1 = Planta Alta

export function formatFloorLabel(floor: FloorLevel, short = false): string {
  if (floor === -1) return short ? 'Subterráneo' : 'Nivel Subterráneo';
  if (floor === 1) return short ? 'P. Alta' : 'Planta Alta';
  return short ? 'P. Baja' : 'Planta Baja';
}

export type ZoneId = 'A' | 'B' | 'C' | 'D' | 'D33' | 'E' | 'F' | 'G' | 'H' | 'J';

export interface CategoryMeta {
  id: CategoryId;
  label: string;
  shortLabel: string;
  color: string;
  accentBg: string;
  description: string;
}

export interface StoreItem {
  id: string;
  name: string;
  category: Exclude<CategoryId, 'all'>;
  local: string;
  zone: ZoneId;
  floor: FloorLevel;
  description: string;
  hours?: string;
  phone?: string;
  whatsapp?: string;
  website?: string;
  featured?: boolean;
  anchor?: boolean;
  open24h?: boolean;
  /** 3D center [x, baseElevation, z] inside the architectural model */
  position: [number, number, number];
  /** Storefront dimensions [width, height, depth] */
  size: [number, number, number];
  /** Direction the storefront entrance faces ('S'=+Z, 'N'=-Z, 'E'=+X, 'W'=-X) */
  facing: 'N' | 'S' | 'E' | 'W';
  /** Nearest walkable corridor node ID */
  wayNode: string;
  /** Door threshold [x, z] on the corridor side for clean non-clipping route endpoints */
  doorPoint: [number, number];
}

export interface ZoneMeta {
  id: ZoneId;
  name: string;
  shortTitle: string;
  subtitle: string;
  floorLabel: string;
  color: string;
  focusPos: [number, number, number];
  cameraPos: [number, number, number];
}

export interface EntrancePoint {
  id: string;
  name: string;
  shortName: string;
  description: string;
  nodeId: string;
  position: [number, number, number];
}

export interface MallEvent {
  id: string;
  title: string;
  schedule: string;
  location: string;
  tag: string;
  description: string;
  focusPos: [number, number, number];
  cameraPos: [number, number, number];
}

export const PLAZA_INFO = {
  name: 'Plaza México',
  city: 'Guadalajara, Jalisco',
  tagline: 'La plaza por tradición · Todo lo que buscas en un solo lugar',
  address: 'Av. México #3300, Col. Monraz, C.P. 44670, Guadalajara, Jal.',
  coordinates: { lat: 20.679652, lng: -103.401815 },
  generalHours: 'Lunes a Domingo · 8:00 am – 9:30 pm',
  porticoHours: 'Pórtico Suburbia · 9:00 am – 11:00 pm',
  phones: ['+52 (33) 3813-2488', '+52 (33) 3813-2689'],
  email: 'info@plazamexicogdl.mx',
  website: 'https://plazamexicogdl.mx/',
  socials: {
    facebook: 'https://www.facebook.com/PlazaMexicoGdl',
    instagram: 'https://www.instagram.com/plazamexicoguadalajara/',
    tiktok: 'https://www.tiktok.com/@plazamexicogdl',
  },
  mapsUrl: 'https://www.google.com/maps/search/?api=1&query=20.679652,-103.401815',
  wazeUrl: 'https://waze.com/ul?ll=20.679652,-103.401815&navigate=yes',
};

export const CATEGORIES: CategoryMeta[] = [
  {
    id: 'all',
    label: 'Todas las categorías',
    shortLabel: 'Todas',
    color: '#00AB1A',
    accentBg: 'rgba(0, 171, 26, 0.14)',
    description: 'Directorio completo de Plaza México Guadalajara',
  },
  {
    id: 'autoservicio',
    label: 'Autoservicio',
    shortLabel: 'Autoservicio',
    color: '#E86A1F',
    accentBg: 'rgba(232, 106, 31, 0.15)',
    description: 'Supermercado gourmet Chedraui Selecto con Pick Up',
  },
  {
    id: 'gastronomia',
    label: 'Gastronomía',
    shortLabel: 'Gastronomía',
    color: '#D9483B',
    accentBg: 'rgba(217, 72, 59, 0.15)',
    description: 'Restaurantes, cafeterías, crepas, antojitos y comida rápida',
  },
  {
    id: 'entretenimiento',
    label: 'Entretenimiento',
    shortLabel: 'Cine & Ocio',
    color: '#1D5FD6',
    accentBg: 'rgba(29, 95, 214, 0.15)',
    description: 'Cinépolis Subterráneo, Librerías Gonvill y música',
  },
  {
    id: 'moda',
    label: 'Moda y Accesorios',
    shortLabel: 'Moda',
    color: '#B8458A',
    accentBg: 'rgba(184, 69, 138, 0.15)',
    description: 'Boutiques, joyería, artesanías y accesorios',
  },
  {
    id: 'deportes',
    label: 'Deportes y Fitness',
    shortLabel: 'Deportes',
    color: '#0D9488',
    accentBg: 'rgba(13, 148, 136, 0.15)',
    description: 'Martí, Pro Fitness Gym, Garmin, GNC y OMM Center',
  },
  {
    id: 'salud',
    label: 'Salud y Bienestar',
    shortLabel: 'Salud',
    color: '#059669',
    accentBg: 'rgba(5, 150, 105, 0.15)',
    description: 'Farmacias Guadalajara 24H, clínicas, haloterapia y dermatología',
  },
  {
    id: 'belleza',
    label: 'Salones de Belleza',
    shortLabel: 'Belleza',
    color: '#DB2777',
    accentBg: 'rgba(219, 39, 119, 0.15)',
    description: 'Estudios de estilismo, barberías y nail bars',
  },
  {
    id: 'tecnologia',
    label: 'Tecnología',
    shortLabel: 'Tecnología',
    color: '#2563EB',
    accentBg: 'rgba(37, 99, 235, 0.15)',
    description: 'Steren Shop, Telcel, reparación Apple y cómputo',
  },
  {
    id: 'servicios',
    label: 'Servicios y Bancos',
    shortLabel: 'Servicios',
    color: '#6366F1',
    accentBg: 'rgba(99, 102, 241, 0.15)',
    description: 'Banco Actinver, viajes, inversiones, relojería y más',
  },
  {
    id: 'opticas',
    label: 'Ópticas',
    shortLabel: 'Ópticas',
    color: '#0284C7',
    accentBg: 'rgba(2, 132, 199, 0.15)',
    description: 'Salud visual, lentes oftálmicos y de sol',
  },
  {
    id: 'uniformes',
    label: 'Uniformes y Danza',
    shortLabel: 'Uniformes',
    color: '#7C3AED',
    accentBg: 'rgba(124, 58, 237, 0.15)',
    description: 'Uniformes escolares, médicos, deportivos y danza',
  },
  {
    id: 'escuelas',
    label: 'Escuelas y Academias',
    shortLabel: 'Escuelas',
    color: '#CA8A04',
    accentBg: 'rgba(202, 138, 4, 0.15)',
    description: 'Música, danza, cosmetología y formación',
  },
  {
    id: 'hogar',
    label: 'Casa y Hogar',
    shortLabel: 'Hogar',
    color: '#9A6B3F',
    accentBg: 'rgba(154, 107, 63, 0.15)',
    description: 'Hogar China, jabones artesanales y decoración para tu hogar',
  },
];

export const CATEGORY_MAP: Record<CategoryId, CategoryMeta> = CATEGORIES.reduce(
  (acc, item) => {
    acc[item.id] = item;
    return acc;
  },
  {} as Record<CategoryId, CategoryMeta>
);

export const ZONES: ZoneMeta[] = [
  {
    id: 'F',
    name: 'Zona F · Chedraui Selecto',
    shortTitle: 'Chedraui Selecto',
    subtitle: 'Ancla Oeste · Supermercado Gourmet & Pick Up',
    floorLabel: 'Planta Baja',
    color: '#E86A1F',
    focusPos: [-42, 4.5, 2],
    cameraPos: [-32, 24, 42],
  },
  {
    id: 'A',
    name: 'Zona A · Galería Av. México',
    shortTitle: 'Galería Av. México',
    subtitle: 'Farmacias GDL 24H, Martí, Zaragoza, Gonvill y Actinver',
    floorLabel: 'Planta Baja',
    color: '#00AB1A',
    focusPos: [4, 2.5, 11],
    cameraPos: [4, 22, 42],
  },
  {
    id: 'B',
    name: 'Zona B · Galería Poniente',
    shortTitle: 'Galería Poniente',
    subtitle: 'Gastronomía casera, Sálika, salones y hogar',
    floorLabel: 'Planta Baja',
    color: '#D9483B',
    focusPos: [-16, 2.5, -6],
    cameraPos: [-2, 26, 20],
  },
  {
    id: 'C',
    name: 'Zona C · Pasaje Oriente',
    shortTitle: 'Pasaje Oriente',
    subtitle: 'Moda, Joyería, Punto Telcel, Musicalerías y Yeti Market',
    floorLabel: 'Planta Baja',
    color: '#B8458A',
    focusPos: [23, 2.5, -6],
    cameraPos: [44, 26, 18],
  },
  {
    id: 'D',
    name: 'Zona D · Cinépolis Subterráneo',
    shortTitle: 'Cinépolis (Sótano)',
    subtitle: 'Salas 1–4 subterráneas, Taquilla y Estacionamiento',
    floorLabel: 'Nivel Subterráneo',
    color: '#1D5FD6',
    focusPos: [-8, -3.5, -16],
    cameraPos: [16, 22, 16],
  },
  {
    id: 'D33',
    name: 'Zona D33 · Galería Planta Alta',
    shortTitle: 'Planta Alta & D33',
    subtitle: 'Pro Fitness, Steren, Cafés Moka y Pasaje Boutique D33',
    floorLabel: 'Planta Alta',
    color: '#DB2777',
    focusPos: [6, 7.5, -4],
    cameraPos: [10, 32, 34],
  },
  {
    id: 'G',
    name: 'Zona G · Hogar China & Gastronomía',
    shortTitle: 'Hogar & Gastronomía',
    subtitle: 'Ancla Oriente y terraza culinaria con cafés y restaurantes',
    floorLabel: 'Planta Baja',
    color: '#C8763C',
    focusPos: [44, 3.5, 0],
    cameraPos: [68, 25, 24],
  },
  {
    id: 'H',
    name: "Zona H · Pabellón Carl's Jr.",
    shortTitle: "Pabellón Carl's Jr.",
    subtitle: 'Pabellón exterior sobre Av. México con Drive-Thru',
    floorLabel: 'Exterior Av. México',
    color: '#DC2626',
    focusPos: [46, 2.5, 28.5],
    cameraPos: [64, 18, 50],
  },
];

export const ENTRANCES: EntrancePoint[] = [
  {
    id: 'portico-principal',
    name: 'Pórtico Principal (Av. México)',
    shortName: 'Pórtico Av. México',
    description: 'Acceso principal frente a estacionamiento sur y +Visión',
    nodeId: 'ent-south',
    position: [4, 0.4, 18.2],
  },
  {
    id: 'acceso-chedraui',
    name: 'Acceso Chedraui Selecto',
    shortName: 'Estac. Chedraui',
    description: 'Rampa y escalinata poniente junto a zona Pick Up',
    nodeId: 'ent-chedraui',
    position: [-36, 0.4, 18.2],
  },
  {
    id: 'portico-suburbia',
    name: 'Pórtico Suburbia (Norte)',
    shortName: 'Pórtico Norte',
    description: 'Acceso trasero norte con horario extendido hasta 11:00 pm',
    nodeId: 'ent-north',
    position: [4, 0.4, -29.8],
  },
  {
    id: 'paseo-gastronomico',
    name: 'Acceso Paseo Gastronómico',
    shortName: 'Paseo Gastronómico',
    description: 'Entrada oriente junto a Carl’s Jr. y terraza de restaurantes',
    nodeId: 'ent-east',
    position: [41, 0.4, 18.2],
  },
  {
    id: 'atrio-central',
    name: 'Atrio Central (Fuente)',
    shortName: 'Atrio Central',
    description: 'Corazón de la plaza, junto a la fuente y bajada a Cinépolis',
    nodeId: 'atrium-center',
    position: [4, 0.4, -2.5],
  },
  {
    id: 'estacionamiento-subterraneo',
    name: 'Estacionamiento Subterráneo (Sótano)',
    shortName: 'Estac. Subterráneo',
    description: 'Acceso directo en nivel subterráneo junto a lobby de Cinépolis',
    nodeId: 'sotano-parking',
    position: [-24, -4.95, -6.5],
  },
];

export const MALL_EVENTS: MallEvent[] = [
  {
    id: 'loteria-familiar',
    title: 'Tardes de Lotería Familiar',
    schedule: 'Sábados seleccionados · 4:30 pm – 7:00 pm',
    location: 'Atrio Central · Planta Baja',
    tag: 'Tradición GDL',
    description:
      'Nuestro clásico encuentro comunitario en el corazón de Plaza México con premios de marcas participantes, música ambiental y convivencia para toda la familia.',
    focusPos: [3, 1.8, -3],
    cameraPos: [14, 16, 14],
  },
  {
    id: 'domingos-pet-friendly',
    title: 'Domingos Pet Friendly en el Paseo',
    schedule: 'Todos los domingos · 9:00 am – 6:00 pm',
    location: 'Atrio Central y Paseo Gastronómico',
    tag: 'Pet Friendly',
    description:
      'Estaciones de hidratación en pasillos exteriores y terrazas gastronómicas abiertas para que disfrutes un desayuno o café en compañía de tu mascota.',
    focusPos: [43, 2, 7.8],
    cameraPos: [62, 18, 24],
  },
  {
    id: 'estrenos-cinepolis',
    title: 'Noches de Estreno Cinépolis',
    schedule: 'Jueves a Domingo · Cartelera continua',
    location: 'Nivel Subterráneo · Local D-8',
    tag: 'Entretenimiento',
    description:
      'Disfruta los estrenos de la semana en las tradicionales salas subterráneas de Cinépolis Plaza México, con bajada directa desde el Atrio Central y conexión al estacionamiento subterráneo.',
    focusPos: [-4, -3.6, -18.5],
    cameraPos: [18, 20, 14],
  },
  {
    id: 'talleres-arte-cafe',
    title: 'Talleres Creativos & Repostería',
    schedule: 'Fines de semana · Cupo limitado',
    location: 'Galería A & Local 21-A',
    tag: 'Comunidad',
    description:
      'Clases de música en Musicalerías, meditación en OMM Center y cursos de repostería artesanal en Taide’s Cupcakes.',
    focusPos: [-12, 2.2, 6],
    cameraPos: [2, 18, 24],
  },
];

export const PET_FRIENDLY_RULES: { title: string; detail: string }[] = [
  {
    title: 'Correa, collar y bozal de ser necesario',
    detail: 'Tu mascota debe portar siempre collar con placa de identificación y correa corta en áreas comunes.',
  },
  {
    title: 'Nunca dejarlas solas en autos o accesos',
    detail: 'Por seguridad y bienestar animal, queda estrictamente prohibido dejar mascotas dentro de vehículos o atadas fuera de locales.',
  },
  {
    title: 'Supervisión constante de un adulto',
    detail: 'Toda mascota deberá permanecer bajo el cuidado responsable de una persona mayor de edad durante la visita.',
  },
  {
    title: 'Kit de limpieza obligatorio',
    detail: 'Lleva siempre bolsas biodegradables y toallas para recoger cualquier residuo de inmediato.',
  },
  {
    title: 'Verifica el acceso por tienda',
    detail: 'Los pasillos y terrazas son Pet Friendly; consulta el distintivo de cada local antes de ingresar al interior.',
  },
  {
    title: 'Responsabilidad del tutor',
    detail: 'El propietario es responsable del comportamiento de su mascota y de cualquier daño a terceros o instalaciones.',
  },
  {
    title: 'Derecho de admisión',
    detail: 'Plaza México se reserva el derecho de solicitar el retiro de mascotas que muestren conducta agresiva para proteger a todos los visitantes.',
  },
];

/**
 * Architectural bay slot specification guaranteeing ZERO overlaps between any two stores,
 * columns, escalators, or corridors!
 */
interface BaySlot {
  pos: [number, number, number];
  size: [number, number, number];
  facing: 'N' | 'S' | 'E' | 'W';
  wayNode: string;
}

interface RawStoreInput {
  id: string;
  name: string;
  category: Exclude<CategoryId, 'all'>;
  local: string;
  zone: ZoneId;
  floor: FloorLevel;
  description: string;
  hours?: string;
  phone?: string;
  whatsapp?: string;
  website?: string;
  featured?: boolean;
  anchor?: boolean;
  open24h?: boolean;
  /** Explicit architectural bay for hero anchors & front-row stores */
  slot?: BaySlot;
}

function computeDoorPoint(slot: BaySlot): [number, number] {
  const [x, , z] = slot.pos;
  const [w, , d] = slot.size;
  const pad = 0.9;
  if (slot.facing === 'S') return [x, z + d / 2 + pad];
  if (slot.facing === 'N') return [x, z - d / 2 - pad];
  if (slot.facing === 'E') return [x + w / 2 + pad, z];
  return [x - w / 2 - pad, z];
}

const RAW_STORES: RawStoreInput[] = [
  // ======================== HERO ANCHORS ========================
  {
    id: 'chedraui-selecto',
    name: 'Chedraui Selecto',
    category: 'autoservicio',
    local: 'F',
    zone: 'F',
    floor: 0,
    description:
      'Supermercado gourmet y autoservicio principal con productos selectos, panadería artesanal y servicio Pick Up.',
    hours: 'Lunes a Domingo · 7:00 am – 11:00 pm',
    phone: '33 3852 3695',
    featured: true,
    anchor: true,
    slot: { pos: [-41.5, 0, -1.0], size: [29, 8.8, 30], facing: 'S', wayNode: 'ent-chedraui' },
  },
  {
    id: 'hogar-china',
    name: 'Hogar China (Minutomi)',
    category: 'hogar',
    local: 'G',
    zone: 'G',
    floor: 0,
    description:
      'Tienda de gran formato con artículos para el hogar, importación, decoración y novedades al mayoreo y menudeo.',
    hours: 'Lunes a Domingo · 9:00 am – 9:00 pm',
    phone: '33 3443 6918',
    featured: true,
    anchor: true,
    slot: { pos: [45.0, 0, -10.5], size: [18.5, 7.6, 20.5], facing: 'W', wayNode: 'zone-g-north' },
  },
  {
    id: 'cinepolis',
    name: 'Cinépolis',
    category: 'entretenimiento',
    local: 'D-8',
    zone: 'D',
    floor: -1,
    description:
      'Complejo tradicional de salas de cine subterráneas en Plaza México Guadalajara con taquilla, dulcería y conexión directa desde el Atrio Central y el estacionamiento subterráneo.',
    hours: 'Lunes a Domingo · 11:00 am – 11:00 pm',
    phone: '33 3852 3631 / 33 3852 3633',
    featured: true,
    anchor: true,
    slot: { pos: [-3.0, -5.4, -19.2], size: [25, 4.6, 12.6], facing: 'S', wayNode: 'sotano-cinepolis' },
  },
  {
    id: 'carls-jr',
    name: "Carl's Jr.",
    category: 'gastronomia',
    local: 'H',
    zone: 'H',
    floor: 0,
    description:
      'Hamburguesas a la parrilla, malteadas y desayunos en pabellón exterior con terraza y servicio Drive-Thru sobre Av. México.',
    hours: 'Lunes a Domingo · 8:00 am – 11:00 pm',
    featured: true,
    anchor: true,
    slot: { pos: [46.0, 0, 28.5], size: [11.6, 4.4, 8.6], facing: 'N', wayNode: 'zone-h' },
  },

  // ======================== AV. MÉXICO FRONT ROW (ZONA A, PLANTA BAJA, Z = 13.4, ZERO OVERLAP!) ========================
  // Left of Pórtico Principal (X: -23.5 .. -0.5)
  {
    id: 'librerias-gonvill',
    name: 'Librerías Gonvill',
    category: 'entretenimiento',
    local: 'A-24',
    zone: 'A',
    floor: 0,
    description: 'Tradicional librería tapatía con novedades editoriales, literatura, textos académicos y papelería selecta.',
    hours: 'Lunes a Domingo · 10:00 am – 8:30 pm',
    phone: '33 3813 3428',
    featured: true,
    slot: { pos: [-20.4, 0, 13.2], size: [4.8, 3.8, 3.6], facing: 'S', wayNode: 'g-south-west' },
  },
  {
    id: 'marti',
    name: 'Martí',
    category: 'deportes',
    local: 'A-15',
    zone: 'A',
    floor: 0,
    description: 'Artículos, ropa y calzado deportivo de las mejores marcas internacionales.',
    hours: 'Lunes a Domingo · 10:00 am – 8:30 pm',
    phone: '33 3813 1681 / 33 3813 1937',
    featured: true,
    anchor: true,
    slot: { pos: [-13.6, 0, 13.2], size: [6.4, 3.8, 3.6], facing: 'S', wayNode: 'g-south-west' },
  },
  {
    id: 'garmin-mountravel',
    name: 'Tienda Garmin Mountravel',
    category: 'deportes',
    local: 'A-16',
    zone: 'A',
    floor: 0,
    description: 'Relojes deportivos GPS Garmin, ciclocomputadoras y equipo especializado para aventura y running.',
    phone: '33 2153 6362 / 33 2310 6165',
    slot: { pos: [-7.6, 0, 13.2], size: [3.6, 3.8, 3.6], facing: 'S', wayNode: 'g-south-west' },
  },
  {
    id: 'gnc',
    name: 'GNC',
    category: 'deportes',
    local: 'A-13 A',
    zone: 'A',
    floor: 0,
    description: 'Suplementos nutricionales, vitaminas, proteínas y asesoría para el bienestar deportivo.',
    phone: '33 3813 1829',
    slot: { pos: [-3.2, 0, 13.2], size: [3.6, 3.8, 3.6], facing: 'S', wayNode: 'g-south-center' },
  },
  // Right of Pórtico Principal (X: +8.5 .. +31.8)
  {
    id: 'mas-vision',
    name: 'Más Visión',
    category: 'opticas',
    local: 'A-4',
    zone: 'A',
    floor: 0,
    description:
      'Examen visual profesional y amplia colección de armazones oftálmicos y lentes solares junto al Pórtico Principal.',
    phone: '33 3813 1680',
    slot: { pos: [10.4, 0, 13.2], size: [3.8, 3.8, 3.6], facing: 'S', wayNode: 'g-south-center' },
  },
  {
    id: 'farmacias-guadalajara',
    name: 'Farmacias Guadalajara',
    category: 'salud',
    local: 'A-10',
    zone: 'A',
    floor: 0,
    description: 'Súper Farmacia con servicio 24 horas: medicamentos, fotografía, panadería y conveniencia.',
    hours: 'Abierto 24 HORAS · Todos los días',
    phone: '33 3813 2343',
    featured: true,
    anchor: true,
    open24h: true,
    slot: { pos: [16.4, 0, 13.2], size: [6.4, 3.8, 3.6], facing: 'S', wayNode: 'g-south-east' },
  },
  {
    id: 'banco-actinver',
    name: 'Banco Actinver',
    category: 'servicios',
    local: 'A-5',
    zone: 'A',
    floor: 0,
    description: 'Banca patrimonial, asesoría en inversiones, fondos y servicios financieros.',
    hours: 'Lunes a Viernes · 8:30 am – 6:00 pm',
    phone: '33 3813 3099',
    featured: true,
    slot: { pos: [22.6, 0, 13.2], size: [4.4, 3.8, 3.6], facing: 'S', wayNode: 'g-south-east' },
  },
  {
    id: 'zaragoza',
    name: 'Zaragoza',
    category: 'moda',
    local: 'A-7',
    zone: 'A',
    floor: 0,
    description: 'Reconocida boutique departamental de moda y marcas exclusivas en Plaza México.',
    hours: 'L–S 10:00 am–8:00 pm · D 11:00 am–8:00 pm',
    phone: '33 2169 0431',
    featured: true,
    anchor: true,
    slot: { pos: [28.6, 0, 13.2], size: [6.0, 3.8, 3.6], facing: 'S', wayNode: 'g-south-east' },
  },

  // ======================== PASEO GASTRONÓMICO (ZONA G-1 a G-10, ZERO OVERLAP!) ========================
  {
    id: 'casa-real',
    name: 'Casa Real',
    category: 'gastronomia',
    local: 'G-1',
    zone: 'G',
    floor: 0,
    description: 'Restaurante familiar de desayunos tradicionales y comidas corridas en el Paseo Gastronómico.',
    hours: 'Lunes a Domingo · 9:00 am – 6:00 pm',
    phone: '33 3813 5123',
    slot: { pos: [37.2, 0, 3.2], size: [3.6, 3.5, 3.2], facing: 'S', wayNode: 'zone-g-food-w' },
  },
  {
    id: 'los-calderon',
    name: 'Los Calderón',
    category: 'gastronomia',
    local: 'G-2',
    zone: 'G',
    floor: 0,
    description: 'Antojitos mexicanos tradicionales, pozole, enchiladas y cocina tapatía.',
    hours: 'Lunes a Sábado · 9:00 am – 6:00 pm',
    phone: '33 1201 4889',
    slot: { pos: [41.8, 0, 3.2], size: [3.6, 3.5, 3.2], facing: 'S', wayNode: 'zone-g-food-mid' },
  },
  {
    id: 'nutricius',
    name: 'Nutricius',
    category: 'gastronomia',
    local: 'G-3',
    zone: 'G',
    floor: 0,
    description: 'Restaurante de cocina saludable, ensaladas frescas, bowls balanceados y jugos naturales.',
    hours: 'Lunes a Sábado · 9:00 am – 5:00 pm',
    phone: '33 3813 0740',
    slot: { pos: [46.4, 0, 3.2], size: [3.6, 3.5, 3.2], facing: 'S', wayNode: 'zone-g-food-e' },
  },
  {
    id: 'tentacion-mia',
    name: 'Tentación Mía',
    category: 'gastronomia',
    local: 'G-8',
    zone: 'G',
    floor: 0,
    description: 'Postres artesanales, snacks dulces y antojos recién elaborados.',
    hours: 'Lunes a Domingo · 11:00 am – 8:00 pm',
    slot: { pos: [51.0, 0, 3.2], size: [3.6, 3.5, 3.2], facing: 'S', wayNode: 'zone-g-food-e' },
  },
  {
    id: 'la-creperia-monraz',
    name: 'La Crepería Monraz',
    category: 'gastronomia',
    local: 'G-6',
    zone: 'G',
    floor: 0,
    description: 'Crepas dulces y saladas artesanales, postres recién hechos y nieves gourmet.',
    hours: 'Lunes a Domingo · 11:00 am – 8:30 pm',
    phone: '33 3472 4062',
    slot: { pos: [38.2, 0, 12.6], size: [3.8, 3.5, 3.2], facing: 'N', wayNode: 'zone-g-food-w' },
  },
  {
    id: 'il-gino',
    name: 'Il Gino',
    category: 'gastronomia',
    local: 'G-7',
    zone: 'G',
    floor: 0,
    description: 'Cocina italiana artesanal: lasañas al horno, pastas frescas y selección de vinos.',
    hours: 'Martes a Domingo · 1:00 pm – 9:00 pm',
    phone: '33 1581 4492',
    slot: { pos: [43.2, 0, 12.6], size: [3.8, 3.5, 3.2], facing: 'N', wayNode: 'zone-g-food-mid' },
  },
  {
    id: 'coffee-art',
    name: 'Coffee Art',
    category: 'gastronomia',
    local: 'G-10',
    zone: 'G',
    floor: 0,
    description: 'Cafetería de especialidad, espresso artesanal, bebidas frías y repostería en terraza.',
    hours: 'Lunes a Domingo · 11:00 am – 8:00 pm',
    phone: '33 3106 0771',
    slot: { pos: [48.2, 0, 12.6], size: [3.8, 3.5, 3.2], facing: 'N', wayNode: 'zone-g-food-e' },
  },

  // ======================== PLANTA ALTA HEROES (ZONA D) ========================
  {
    id: 'pro-fitness-gym',
    name: 'Pro Fitness Gym',
    category: 'deportes',
    local: 'D-1',
    zone: 'D',
    floor: 1,
    description: 'Gimnasio equipado con áreas de cardio, peso integrado, clases grupales y entrenadores.',
    hours: 'L–V 5:30 am–11:00 pm · S 7:00 am–7:00 pm · D 10:00 am–2:00 pm',
    anchor: true,
    slot: { pos: [-20.4, 5.38, -2.5], size: [5.4, 3.4, 9.2], facing: 'E', wayNode: 'u-west-mid' },
  },
  {
    id: 'steren-shop',
    name: 'Steren Shop',
    category: 'tecnologia',
    local: 'D-3',
    zone: 'D',
    floor: 1,
    description: 'Soluciones en electrónica, audio, automatización inteligente, cables, redes y gadgets.',
    hours: 'Lunes a Domingo · 10:00 am – 8:00 pm',
    phone: '33 4545 8553',
    featured: true,
    slot: { pos: [-20.4, 5.38, -11.5], size: [5.4, 3.4, 4.6], facing: 'E', wayNode: 'u-west-north' },
  },

  // ======================== REMAINING ZONA A STORES (16 stores -> 16 dedicated inner south bays) ========================
  {
    id: 'omm-center',
    name: 'OMM Center Guadalajara',
    category: 'deportes',
    local: 'A 4-2',
    zone: 'A',
    floor: 0,
    description: 'Centro integral de meditación, yoga, tai chi y bienestar consciente.',
    phone: '33 3197 0710',
  },
  {
    id: 'qina-ntl',
    name: 'Qina NTL',
    category: 'salud',
    local: 'A-1',
    zone: 'A',
    floor: 0,
    description: 'Tienda naturista con herbolaria, suplementos orgánicos y alimentación consciente.',
    whatsapp: '33 2667 4773',
  },
  {
    id: 'salud-masiva-dentista',
    name: 'Salud Masiva - Centauro Dental',
    category: 'salud',
    local: 'A-6',
    zone: 'A',
    floor: 0,
    description: 'Clínica dental integral con especialistas en odontología preventiva y estética.',
    phone: '33 2696 4906',
  },
  {
    id: 'sani-ortopedia',
    name: 'Sani Ortopedia y Podólogos',
    category: 'salud',
    local: 'A-29',
    zone: 'A',
    floor: 0,
    description: 'Atención podológica profesional, plantillas personalizadas y artículos ortopédicos.',
    phone: '33 3813 0269',
  },
  {
    id: 'gm-garage-mac',
    name: 'GM Garage Mac',
    category: 'tecnologia',
    local: 'A-18',
    zone: 'A',
    floor: 0,
    description: 'Servicio técnico especializado en reparación y mantenimiento de equipos Apple Mac e iPhone.',
    phone: '33 1393 7725',
  },
  {
    id: 'entorno-simple',
    name: 'Entorno Simple Store',
    category: 'tecnologia',
    local: 'A-26',
    zone: 'A',
    floor: 0,
    description: 'Equipos de cómputo, accesorios tecnológicos y soluciones prácticas para oficina y hogar.',
    phone: '33 2153 4469',
  },
  {
    id: 'telcel-officel',
    name: 'Telcel Officel',
    category: 'tecnologia',
    local: 'A-22',
    zone: 'A',
    floor: 0,
    description: 'Centro autorizado de telefonía móvil, recargas y renovaciones Telcel.',
    phone: '33 3813 4383',
  },
  {
    id: 'dejavu-boutique',
    name: 'Dejavu Boutique',
    category: 'moda',
    local: 'A 4-5',
    zone: 'A',
    floor: 0,
    description: 'Moda femenina de temporada, conjuntos casuales y accesorios.',
  },
  {
    id: 'angel-joyeros',
    name: 'Ángel Expertos Joyeros',
    category: 'moda',
    local: 'A-25',
    zone: 'A',
    floor: 0,
    description: 'Alta joyería en oro, diamantes, hechuras finas y compostura profesional.',
  },
  {
    id: 'jubelle-salon',
    name: 'Jubelle Salón',
    category: 'belleza',
    local: 'A-23',
    zone: 'A',
    floor: 0,
    description: 'Salón de belleza integral: corte, colorimetría, peinado y tratamientos capilares.',
    phone: '33 3813 0410',
  },
  {
    id: 'ez-loterias',
    name: 'EZ Loterías',
    category: 'servicios',
    local: 'A-2',
    zone: 'A',
    floor: 0,
    description: 'Agencia oficial de pronósticos deportivos y billetes de Lotería Nacional.',
    phone: '33 3813 2488',
  },
  {
    id: 'salud-masiva-uniformes',
    name: 'Salud Masiva Uniformes Médicos',
    category: 'uniformes',
    local: 'A-17',
    zone: 'A',
    floor: 0,
    description: 'Uniformes quirúrgicos, batas médicas y calzado clínico de alta comodidad.',
    phone: '33 3656 3979',
  },
  {
    id: 'la-estrellita-uniformes',
    name: 'La Estrellita Uniformes',
    category: 'uniformes',
    local: 'A 21-B',
    zone: 'A',
    floor: 0,
    description: 'Uniformes escolares y confección tradicional para colegios de la zona.',
    phone: '33 3613 9900',
  },
  {
    id: 'dayuzo-danza',
    name: "D'Ayuzo Danza",
    category: 'uniformes',
    local: 'A-11',
    zone: 'A',
    floor: 0,
    description: 'Todo para la danza: zapatillas de ballet, leotardos, vestuario y accesorios.',
    phone: '33 3121 8164',
  },
  {
    id: 'musicalerias-academia',
    name: 'Musicalerías Academia de Música',
    category: 'escuelas',
    local: 'A-18B',
    zone: 'A',
    floor: 0,
    description: 'Clases de piano, guitarra, batería, canto y teoría musical para niños y adultos.',
    phone: '33 3813 0648',
  },
  {
    id: 'miid-academia-danza',
    name: 'Miid Academia de Danza',
    category: 'escuelas',
    local: 'A-20',
    zone: 'A',
    floor: 0,
    description: 'Formación en danza contemporánea, ballet, jazz y expresión escénica.',
    phone: '33 1306 6352',
  },
  {
    id: 'taides-cupcakes',
    name: "Taide's Cupcakes",
    category: 'gastronomia',
    local: '21-A',
    zone: 'A',
    floor: 0,
    description: 'Repostería creativa, cupcakes gourmet, pasteles sobre pedido y cursos de decoración.',
    hours: 'L–V 9:00 am – 7:30 pm · S 9:00 am – 5:30 pm',
    phone: '33 3474 3332',
  },

  // ======================== ZONA B STORES (15 stores -> 16 West Gallery bays) ========================
  {
    id: 'la-sazon-cocina',
    name: 'La Sazón Cocina',
    category: 'gastronomia',
    local: 'B-14',
    zone: 'B',
    floor: 0,
    description: 'Comida mexicana casera recién preparada con menú diario y sazón de hogar.',
    hours: 'Lunes a Sábado · 9:00 am – 5:00 pm',
    phone: '33 1816 0594 / 33 1661 4996',
    website: 'https://lasazoncocina.com',
  },
  {
    id: 'lion-comida-oriental',
    name: 'Lion Comida Oriental',
    category: 'gastronomia',
    local: 'B-16',
    zone: 'B',
    floor: 0,
    description: 'Especialidades de cocina oriental, arroz frito, platillos al wok y combos diarios.',
    hours: 'Lunes a Domingo · 12:30 pm – 6:00 pm',
    phone: '33 1578 8273',
  },
  {
    id: 'corralia',
    name: 'Corralia',
    category: 'gastronomia',
    local: 'B-16B',
    zone: 'B',
    floor: 0,
    description: 'Productos frescos de pollo, cortes preparados y rosticería de calidad.',
    hours: 'Lunes a Domingo · 9:30 am – 7:00 pm',
    phone: '33 2180 2890',
  },
  {
    id: 'chirlos-birlos',
    name: 'Chirlos Birlos',
    category: 'gastronomia',
    local: 'B-3',
    zone: 'B',
    floor: 0,
    description: 'Helados artesanales, paletas y nieves de sabores tradicionales.',
    hours: 'Lunes a Domingo · 11:00 am – 8:00 pm',
  },
  {
    id: 'salika-cuevas-de-sal',
    name: 'Sálika Cuevas de Sal',
    category: 'salud',
    local: 'B-18',
    zone: 'B',
    floor: 0,
    description: 'Terapia natural de haloterapia en cuevas de sal para el bienestar respiratorio y relajación.',
    phone: '33 1670 3486',
  },
  {
    id: 'lisama-perfetto',
    name: 'Lisama by Perfetto',
    category: 'salud',
    local: 'B-11',
    zone: 'B',
    floor: 0,
    description: 'Clínica de tratamientos faciales, corporales y aparatología estética.',
    phone: '33 3813 4417',
  },
  {
    id: 'perfetto-paulina',
    name: 'Perfetto by Paulina Sánchez',
    category: 'salud',
    local: 'B-11-A',
    zone: 'B',
    floor: 0,
    description: 'Cuidado estético personalizado, faciales clínicos y protocolos de rejuvenecimiento.',
    phone: '33 3813 4417',
  },
  {
    id: 'laila-intima',
    name: 'Laila Íntima',
    category: 'moda',
    local: 'B-10 A',
    zone: 'B',
    floor: 0,
    description: 'Lencería fina, ropa de descanso y corsetería de marcas selectas.',
    hours: 'Lunes a Sábado · 11:00 am – 8:00 pm',
    phone: '33 3813 1760 / 33 3813 0642',
  },
  {
    id: 'rodriguez-joyas',
    name: 'Rodríguez Joyas y Empeño',
    category: 'moda',
    local: 'B-1',
    zone: 'B',
    floor: 0,
    description: 'Joyería fina, compra-venta de metales preciosos y servicios de empeño.',
    phone: '33 3813 0534',
  },
  {
    id: 'joshua-trujillo',
    name: 'Joshua Trujillo Hair Studio',
    category: 'belleza',
    local: 'B-8',
    zone: 'B',
    floor: 0,
    description: 'Estudio de estilismo de autor, diseño de color y cuidado capilar.',
    phone: '33 1523 0864',
  },
  {
    id: 'el-silloncito',
    name: 'El Silloncito',
    category: 'belleza',
    local: 'B-4',
    zone: 'B',
    floor: 0,
    description: 'Peluquería infantil diseñada para que el corte de los más pequeños sea divertido.',
    phone: '33 3813 2731',
  },
  {
    id: 'tuo-salon',
    name: 'Tuo Salón',
    category: 'belleza',
    local: 'B-19',
    zone: 'B',
    floor: 0,
    description: 'Salón profesional de cabello, maquillaje y tratamientos de salón.',
    phone: '33 3330 5251',
  },
  {
    id: 'brava-donna',
    name: 'Brava Donna',
    category: 'belleza',
    local: 'B-2',
    zone: 'B',
    floor: 0,
    description: 'Especialistas en extensiones de cabello natural y volumen capilar.',
    phone: '33 3480 1967',
  },
  {
    id: 'enfoque-20-20',
    name: 'Enfoque 20/20',
    category: 'opticas',
    local: 'B-13',
    zone: 'B',
    floor: 0,
    description: 'Óptica especializada en optometría clínica y lentes de contacto.',
    phone: '33 2635 4914',
  },
  {
    id: 'byou-constructores',
    name: 'Byou Constructores',
    category: 'servicios',
    local: 'B-18 A',
    zone: 'B',
    floor: 0,
    description: 'Proyectos de arquitectura, remodelación y construcción.',
  },
  {
    id: '4to-de-bano',
    name: '4to de Baño',
    category: 'hogar',
    local: 'B-17',
    zone: 'B',
    floor: 0,
    description: 'Jabones artesanales, aromas, textiles y detalles elegantes para el hogar y baño.',
    phone: '33 3813 5725',
  },

  // ======================== ZONA C STORES (14 stores -> 16 East Gallery bays) ========================
  {
    id: 'musicalerias-store',
    name: 'Musicalerías Store',
    category: 'entretenimiento',
    local: 'C-6',
    zone: 'C',
    floor: 0,
    description: 'Tienda especializada en instrumentos musicales, guitarras, teclados, audio profesional y accesorios.',
    hours: 'Lunes a Sábado · 10:00 am – 7:30 pm',
    phone: '33 3813 0648',
  },
  {
    id: 'beauty-and-laser',
    name: 'Beauty and Laser Studio',
    category: 'salud',
    local: 'C-12',
    zone: 'C',
    floor: 0,
    description: 'Estudio especializado en depilación láser definitiva y tratamientos avanzados de piel.',
    phone: '33 2970 7773',
  },
  {
    id: 'androsfem',
    name: 'AndrosFem',
    category: 'salud',
    local: 'C-11-A',
    zone: 'C',
    floor: 0,
    description: 'Material médico especializado e insumos clínicos profesionales.',
    phone: '33 1427 5048',
  },
  {
    id: 'punto-telcel',
    name: 'Punto Telcel',
    category: 'tecnologia',
    local: 'C-7',
    zone: 'C',
    floor: 0,
    description: 'Planes tarifarios, equipos celulares, accesorios originales y atención Telcel.',
    phone: '33 1380 3350',
  },
  {
    id: 'jentico',
    name: 'JENTICO.',
    category: 'moda',
    local: 'C-4',
    zone: 'C',
    floor: 0,
    description: 'Joyería contemporánea, piezas de diseño fino y regalos memorables.',
  },
  {
    id: 'velour',
    name: 'Velour',
    category: 'moda',
    local: 'C-2',
    zone: 'C',
    floor: 0,
    description: 'Boutique de ropa femenina con siluetas modernas y colecciones exclusivas.',
    phone: '33 3813 2494',
    whatsapp: '33 2496 0911',
  },
  {
    id: 'konarte',
    name: 'Konarte',
    category: 'moda',
    local: 'C-3',
    zone: 'C',
    floor: 0,
    description: 'Joyas de autor y accesorios artesanales de estilo contemporáneo.',
    phone: '33 3021 2053',
  },
  {
    id: 'barcino-joyeria',
    name: 'Barcino Joyería',
    category: 'moda',
    local: 'C-8',
    zone: 'C',
    floor: 0,
    description: 'Bisutería fina, aretes, collares y complementos de tendencia.',
    phone: '33 3641 6462',
  },
  {
    id: 'iselas',
    name: "Isela's",
    category: 'moda',
    local: 'C-5-A',
    zone: 'C',
    floor: 0,
    description: 'Ropa fina para dama con atención personalizada.',
  },
  {
    id: 'la-tanzanita',
    name: 'La Tanzanita Joyería',
    category: 'moda',
    local: 'C-9-A',
    zone: 'C',
    floor: 0,
    description: 'Joyería con gemas naturales, plata y diseños exclusivos.',
  },
  {
    id: 'yeti-market-mx',
    name: 'Yeti Market MX',
    category: 'servicios',
    local: 'C-10',
    zone: 'C',
    floor: 0,
    description: 'Termos, hieleras y accesorios originales Yeti y Stanley con grabado personalizado.',
    phone: '33 3851 6533',
  },
  {
    id: 'esmeraldas-uniformes',
    name: 'Esmeraldas Uniformes',
    category: 'uniformes',
    local: 'C-12B',
    zone: 'C',
    floor: 0,
    description: 'Uniformes clínicos, ejecutivos y escolares con bordado personalizado.',
    phone: '33 1841 2216',
  },
  {
    id: 'undo-skin',
    name: 'Undo Skin',
    category: 'uniformes',
    local: 'C-11-B',
    zone: 'C',
    floor: 0,
    description: 'Indumentaria especializada y textiles funcionales de cuidado profesional.',
    phone: '33 1841 2216',
  },
  {
    id: 'deportek',
    name: 'Deportek',
    category: 'uniformes',
    local: 'C-5',
    zone: 'C',
    floor: 0,
    description: 'Uniformes deportivos, escolares y equipamiento para equipos.',
    phone: '33 3813 4241',
  },
  {
    id: 'instituto-elite-cosmetologia',
    name: 'Instituto Élite de Cosmetología',
    category: 'escuelas',
    local: 'C-1',
    zone: 'C',
    floor: 0,
    description: 'Formación profesional y diplomados en cosmetología y cosmiatría.',
  },

  // ======================== ZONA E & J (PLANTA BAJA NORTH CORRIDOR) ========================
  {
    id: 'confianza-metlife',
    name: 'Confianza (MetLife Seguros)',
    category: 'servicios',
    local: 'E-3',
    zone: 'E',
    floor: 0,
    description: 'Asesoría en seguros de vida, gastos médicos mayores y protección familiar.',
    slot: { pos: [-6.5, 0, -24.5], size: [4.2, 3.6, 3.4], facing: 'S', wayNode: 'g-north-west' },
  },
  {
    id: 'gemma',
    name: 'Gemma',
    category: 'gastronomia',
    local: 'J-3',
    zone: 'J',
    floor: 0,
    description: 'Delicias gastronómicas, cafetería y bocadillos frescos en pasillo norte.',
    hours: 'Lunes a Domingo · 11:00 am – 8:00 pm',
    phone: '33 3813 4227',
    slot: { pos: [14.5, 0, -24.5], size: [4.2, 3.6, 3.4], facing: 'S', wayNode: 'g-north-east' },
  },

  // ======================== REMAINING ZONA D STORES (20 stores -> 22 Planta Alta North & East bays) ========================
  {
    id: 'cafes-moka',
    name: 'Cafés Moka',
    category: 'gastronomia',
    local: 'D-11',
    zone: 'D',
    floor: 1,
    description: 'Venta de café de grano tostado, molido al momento, insumos para baristas y cafetería.',
    hours: 'Lunes a Sábado · 10:00 am – 6:00 pm',
    phone: '33 3813 0142',
    website: 'https://cafesmoka.mx',
  },
  {
    id: 'quimica-renova',
    name: 'Química Renova',
    category: 'salud',
    local: 'D-20',
    zone: 'D',
    floor: 1,
    description: 'Cosmética profesional, fórmulas dermatológicas y productos para el cuidado de la piel.',
    phone: '33 1452 8263',
  },
  {
    id: 'pedicuristas-manicure',
    name: 'Pedicuristas, Manicure y Uñas',
    category: 'salud',
    local: 'D-28',
    zone: 'D',
    floor: 1,
    description: 'Servicios especializados de pedicure clínico, manicure y decorado profesional.',
  },
  {
    id: 'ezt-laptops',
    name: 'EZT Laptops y Más',
    category: 'tecnologia',
    local: 'D-29',
    zone: 'D',
    floor: 1,
    description: 'Venta y soporte de laptops, componentes y accesorios de cómputo.',
  },
  {
    id: '2-digital-tech',
    name: '2 Digital',
    category: 'tecnologia',
    local: 'D-5 A',
    zone: 'D',
    floor: 1,
    description: 'Fotografía digital profesional de carreras, triatlones, eventos y servicios multimedia.',
    phone: '33 3968 8493',
  },
  {
    id: 'amara-di-passi',
    name: 'Amara di Passi',
    category: 'moda',
    local: 'D-19',
    zone: 'D',
    floor: 1,
    description: 'Boutique de asesoría nupcial, vestidos de novia y diseño de ceremonia.',
    hours: 'Ma–V 12:00–7:00 pm · S 11:00 am–3:00 pm',
    phone: '33 1082 7682',
  },
  {
    id: 'el-desvan-catherine',
    name: 'El Desván de Catherine',
    category: 'moda',
    local: 'D-24-25',
    zone: 'D',
    floor: 1,
    description: 'Zapatería, artículos religiosos y piezas selectas de decoración.',
    phone: '33 3813 1703',
  },
  {
    id: 'nyle-boutique',
    name: 'Nyle Boutique',
    category: 'moda',
    local: 'D-22',
    zone: 'D',
    floor: 1,
    description: 'Vestidos de fiesta, moda casual chic y asesoría de imagen.',
    phone: '33 3619 4940',
  },
  {
    id: 'catalina-vargas',
    name: 'Catalina Vargas Boutique',
    category: 'moda',
    local: 'D-35-C',
    zone: 'D',
    floor: 1,
    description: 'Boutique exclusiva de diseño femenino y prendas de ocasión.',
    phone: '33 3813 0661',
  },
  {
    id: 'tisu',
    name: 'Tisú',
    category: 'moda',
    local: 'D-2 A',
    zone: 'D',
    floor: 1,
    description: 'Bisutería fina en chapa de oro y colecciones delicadas.',
    whatsapp: '33 2009 2872',
  },
  {
    id: 'peninsula',
    name: 'Península',
    category: 'moda',
    local: 'D-13',
    zone: 'D',
    floor: 1,
    description: 'Boutique for men: sastrería casual, camisas y estilo masculino.',
  },
  {
    id: 'alfaparf-milano',
    name: 'ALFAPARF MILANO',
    category: 'belleza',
    local: 'D-7',
    zone: 'D',
    floor: 1,
    description: 'Productos italianos profesionales de cuidado capilar y coloración.',
    phone: '33 3813 0525',
  },
  {
    id: 'selene-hair-studio',
    name: 'Selene Hair Studio',
    category: 'belleza',
    local: 'D-35-B',
    zone: 'D',
    floor: 1,
    description: 'Estudio de belleza especializado en balayage, cortes modernos y tratamientos.',
    phone: '33 3813 2661',
  },
  {
    id: 'unas-yadira',
    name: 'Uñas Yadira',
    category: 'belleza',
    local: 'D-1B',
    zone: 'D',
    floor: 1,
    description: 'Aplicación de uñas acrílicas, esculturales y gel semipermanente.',
  },
  {
    id: 'centro-optico-gdl',
    name: 'Centro Óptico de Guadalajara',
    category: 'opticas',
    local: 'D-2',
    zone: 'D',
    floor: 1,
    description: 'Tradición óptica tapatía con asesoría personalizada y graduación precisa.',
    phone: '33 1524 9234',
  },
  {
    id: 'knob-studio',
    name: 'Knob Studio',
    category: 'servicios',
    local: 'D-5',
    zone: 'D',
    floor: 1,
    description: 'Estudio profesional de producción musical, mezcla, audio y DJ.',
    phone: '33 3616 7532',
  },
  {
    id: 'cool-tours',
    name: 'Cool Tours',
    category: 'servicios',
    local: 'D-27',
    zone: 'D',
    floor: 1,
    description: 'Agencia de viajes con paquetes vacacionales, vuelos y cruceros.',
    phone: '33 3809 4621',
  },
  {
    id: 'monedas-briggs',
    name: 'Monedas Briggs',
    category: 'servicios',
    local: 'D-21',
    zone: 'D',
    floor: 1,
    description: 'Especialistas en numismática, monedas antiguas, medallas y filatelia.',
    phone: '33 3813 1299',
  },
  {
    id: 'orourke',
    name: "O'ROURKE Fondos de Inversión",
    category: 'servicios',
    local: 'D-35',
    zone: 'D',
    floor: 1,
    description: 'Asesoría financiera y fondos de inversión patrimonial.',
    phone: '33 3001 9800',
  },
  {
    id: 'acceso-viajes',
    name: 'Acceso Viajes',
    category: 'servicios',
    local: 'D-35-A',
    zone: 'D',
    floor: 1,
    description: 'Agencia de viajes corporativos y experiencias turísticas a la medida.',
    phone: '33 3400 7074',
  },
  {
    id: 'claudia-ramirez',
    name: 'Claudia Ramírez Cocinas y Estilo',
    category: 'servicios',
    local: 'D-30',
    zone: 'D',
    floor: 1,
    description: 'Diseño de cocinas integrales, interiorismo y proyectos residenciales.',
    phone: '33 3100 0525',
  },
  {
    id: 'baruchos-educadoras',
    name: "Barucho's La Casa de las Educadoras",
    category: 'escuelas',
    local: 'D-17',
    zone: 'D',
    floor: 1,
    description: 'Material didáctico, papelería pedagógica y recursos para docentes.',
    phone: '33 1593 8068',
  },

  // ======================== ZONA D33 STORES (14 stores -> 14 South Mezzanine Boutique bays) ========================
  {
    id: 'sanapiel',
    name: 'Sanapiel Farmacia Dermatológica',
    category: 'salud',
    local: 'D33-9',
    zone: 'D33',
    floor: 1,
    description: 'Farmacia dermatológica con marcas líderes en dermocosmética y fórmulas recetadas.',
    phone: '33 3044 0501',
  },
  {
    id: 'flor-de-pina',
    name: 'Flor de Piña',
    category: 'moda',
    local: 'D33-1',
    zone: 'D33',
    floor: 1,
    description: 'Artesanías mexicanas contemporáneas, textiles bordados y diseño tradicional.',
    hours: 'Lunes a Sábado · 11:00 am – 7:00 pm',
    phone: '33 1964 5498',
  },
  {
    id: 'secret-romanza',
    name: 'Secret Romanza',
    category: 'moda',
    local: 'D33-16',
    zone: 'D33',
    floor: 1,
    description: 'Especialistas en fajas moldeadoras, postquirúrgicas y prendas de soporte.',
    phone: '33 3321 8741',
  },
  {
    id: 'casa-peques',
    name: 'Casa Peques',
    category: 'moda',
    local: 'D33-2',
    zone: 'D33',
    floor: 1,
    description: 'Boutique especializada en ropa, regalos y accesorios para bebé.',
    phone: '33 2357 9550',
  },
  {
    id: 'sigvaris-group',
    name: 'Sigvaris Group',
    category: 'moda',
    local: 'D33-3',
    zone: 'D33',
    floor: 1,
    description: 'Prendas de compresión médica suiza para salud circulatoria y confort diario.',
    phone: '33 3813 1314',
  },
  {
    id: 'lorant-boutique',
    name: 'Lorant Boutique',
    category: 'moda',
    local: 'D33-4-5',
    zone: 'D33',
    floor: 1,
    description: 'Moda femenina contemporánea y accesorios de pasarela.',
  },
  {
    id: 'hilos-viejos',
    name: 'Hilos Viejos',
    category: 'moda',
    local: 'D33-13',
    zone: 'D33',
    floor: 1,
    description: 'Prendas textiles con carácter artesanal y moda curada.',
  },
  {
    id: 'boss-buckles',
    name: 'Boss Buckles',
    category: 'moda',
    local: 'D33-14',
    zone: 'D33',
    floor: 1,
    description: 'Boutique de cinturones, hebillas de diseño y complementos de piel.',
    whatsapp: '33 1531 6935',
  },
  {
    id: 'verenice-gildo',
    name: 'Verenice Gildo',
    category: 'moda',
    local: 'D33-7',
    zone: 'D33',
    floor: 1,
    description: 'Bolsas de diseño, marroquinería y accesorios elegantes.',
  },
  {
    id: 'nail-bar-salon-66',
    name: 'Nail Bar Salón 66',
    category: 'belleza',
    local: 'D33-11',
    zone: 'D33',
    floor: 1,
    description: 'Barra de uñas, gelish, manicure spa y diseño nail art.',
    phone: '33 2353 7519',
  },
  {
    id: 'salon-griselda-caro',
    name: 'Salón Griselda Caro',
    category: 'belleza',
    local: 'D33-12',
    zone: 'D33',
    floor: 1,
    description: 'Estilismo profesional, peinado social y cuidado capilar.',
    phone: '33 1332 2542',
  },
  {
    id: 'vip-dandy',
    name: 'VIP Dandy Barber Shop',
    category: 'belleza',
    local: 'D33-15',
    zone: 'D33',
    floor: 1,
    description: 'Barbería clásica y contemporánea: corte masculino, perfilado de barba y ritual toalla caliente.',
    phone: '33 4302 1904',
  },
  {
    id: 'rosa-tenue',
    name: 'Rosa Tenue Nails & Beauty',
    category: 'belleza',
    local: 'D33-15B',
    zone: 'D33',
    floor: 1,
    description: 'Estudio de uñas, pestañas y servicios de belleza femenina.',
    phone: '33 1488 3416',
  },
  {
    id: 'cronos-relojeria',
    name: 'Cronos Relojería',
    category: 'servicios',
    local: 'D33-17',
    zone: 'D33',
    floor: 1,
    description: 'Servicio experto de relojería fina, cambio de baterías, correas y mantenimiento.',
    phone: '33 1333 9138',
  },
  {
    id: 'casa-xavier',
    name: 'Casa Xavier',
    category: 'servicios',
    local: 'D33-10',
    zone: 'D33',
    floor: 1,
    description: 'Artículos promocionales corporativos y personalización empresarial.',
    phone: '33 3813 1434',
  },
];

/**
 * Strictly non-overlapping architectural retail bay grids!
 * Corridor centers:
 * - Planta Baja:
 *   South corridor Z = 9.0 (bays at Z = 13.2 facing S, and inner bays at Z = 5.6 facing S)
 *   West corridor X = -15.6 (outer bays at X = -20.8 facing E, inner bays at X = -10.8 facing W)
 *   East corridor X = +23.6 (inner bays at X = +18.8 facing E, outer bays at X = +28.8 facing W)
 *   North corridor Z = -19.0 (north wall bays at Z = -24.5 facing S)
 *   Open Atrium void: X = -8.0..+16.0, Z = -10.2..+3.8 (completely clear!)
 * - Planta Alta (Y = 5.38):
 *   South balcony Z = 7.4 (D33 bays cleanly along outer South wall Z = 12.6 facing N — ZERO column collision!)
 *   West corridor X = -14.8 (Pro Fitness + Steren at X = -20.4 facing E)
 *   North corridor Z = -16.8 (D bays along North wall Z = -23.6 facing S & inner North-side at Z = -12.8 facing N)
 *   East corridor X = +23.2 (D bays along outer East wall X = +28.4 facing W)
 */
const WING_BAYS: Record<ZoneId, BaySlot[]> = {
  // 17 slots for remaining 17 Zona A stores (Z = 5.8 facing South corridor Z = 9.0, + inner flanks, ZERO Atrium/column overlap!)
  A: [
    // South-West inner row (Z = 5.8, X: -21.2 .. -10.8, 4 bays x 3.2w)
    { pos: [-21.0, 0, 5.8], size: [3.0, 3.6, 2.8], facing: 'S', wayNode: 'g-south-west' },
    { pos: [-17.4, 0, 5.8], size: [3.0, 3.6, 2.8], facing: 'S', wayNode: 'g-south-west' },
    { pos: [-13.8, 0, 5.8], size: [3.0, 3.6, 2.8], facing: 'S', wayNode: 'g-south-west' },
    { pos: [-10.2, 0, 5.8], size: [2.8, 3.6, 2.8], facing: 'S', wayNode: 'g-south-center' },
    // South-East inner row (Z = 5.8, X: +18.4 .. +29.4, 4 bays x 3.0w)
    { pos: [18.6, 0, 5.8], size: [2.8, 3.6, 2.8], facing: 'S', wayNode: 'g-south-east' },
    { pos: [22.0, 0, 5.8], size: [3.0, 3.6, 2.8], facing: 'S', wayNode: 'g-south-east' },
    { pos: [25.6, 0, 5.8], size: [3.0, 3.6, 2.8], facing: 'S', wayNode: 'g-south-east' },
    { pos: [29.2, 0, 5.8], size: [3.0, 3.6, 2.8], facing: 'S', wayNode: 'g-south-east' },
    // North-Gallery West-Side bays (Z = -24.5, X: -18.0 .. -10.0, facing S onto North corridor Z = -20.6)
    { pos: [-17.8, 0, -24.5], size: [3.0, 3.6, 3.2], facing: 'S', wayNode: 'g-west-north' },
    { pos: [-14.2, 0, -24.5], size: [3.0, 3.6, 3.2], facing: 'S', wayNode: 'g-north-west' },
    { pos: [-10.6, 0, -24.5], size: [2.8, 3.6, 3.2], facing: 'S', wayNode: 'g-north-west' },
    { pos: [-2.0, 0, -14.8], size: [3.2, 3.6, 2.8], facing: 'N', wayNode: 'g-north-center' },
    // North-Gallery East-Side bays (Z = -24.5, X: +18.6 .. +26.0, facing S onto North corridor)
    { pos: [18.6, 0, -24.5], size: [3.0, 3.6, 3.2], facing: 'S', wayNode: 'g-north-east' },
    { pos: [22.2, 0, -24.5], size: [3.0, 3.6, 3.2], facing: 'S', wayNode: 'g-north-east' },
    { pos: [25.8, 0, -24.5], size: [3.0, 3.6, 3.2], facing: 'S', wayNode: 'g-east-north' },
    { pos: [6.0, 0, -14.8], size: [3.2, 3.6, 2.8], facing: 'N', wayNode: 'g-north-center' },
    // Inner North-West Atrium flank (Z = -14.8, X = -6.0, facing N onto North corridor)
    { pos: [-6.0, 0, -14.8], size: [3.2, 3.6, 2.8], facing: 'N', wayNode: 'g-north-west' },
  ],

  // 16 spacious non-overlapping bays for 16 Zona B stores flanking West Corridor (X = -15.6)
  B: [
    // Outer West row (X = -20.8, facing E, 8 bays from Z = +2.0 to -20.4, pitch 3.2)
    { pos: [-20.8, 0, 2.0], size: [3.4, 3.6, 2.8], facing: 'E', wayNode: 'g-west-south' },
    { pos: [-20.8, 0, -1.2], size: [3.4, 3.6, 2.8], facing: 'E', wayNode: 'g-west-south' },
    { pos: [-20.8, 0, -4.4], size: [3.4, 3.6, 2.8], facing: 'E', wayNode: 'g-west-mid' },
    { pos: [-20.8, 0, -7.6], size: [3.4, 3.6, 2.8], facing: 'E', wayNode: 'g-west-mid' },
    { pos: [-20.8, 0, -10.8], size: [3.4, 3.6, 2.8], facing: 'E', wayNode: 'g-west-mid' },
    { pos: [-20.8, 0, -14.0], size: [3.4, 3.6, 2.8], facing: 'E', wayNode: 'g-west-north' },
    { pos: [-20.8, 0, -17.2], size: [3.4, 3.6, 2.8], facing: 'E', wayNode: 'g-west-north' },
    { pos: [-21.4, 0, -24.5], size: [3.0, 3.6, 3.2], facing: 'S', wayNode: 'g-west-north' },
    // Inner West row (X = -11.0, facing W, clear of Atrium edge X = -8.2! 8 bays from Z = +2.0 to -16.8)
    { pos: [-11.0, 0, 2.0], size: [3.0, 3.6, 2.8], facing: 'W', wayNode: 'g-west-south' },
    { pos: [-11.0, 0, -1.2], size: [3.0, 3.6, 2.8], facing: 'W', wayNode: 'g-west-south' },
    { pos: [-11.0, 0, -4.4], size: [3.0, 3.6, 2.8], facing: 'W', wayNode: 'g-west-mid' },
    { pos: [-11.0, 0, -7.6], size: [3.0, 3.6, 2.8], facing: 'W', wayNode: 'g-west-mid' },
    { pos: [-11.0, 0, -10.8], size: [3.0, 3.6, 2.8], facing: 'W', wayNode: 'g-west-mid' },
    { pos: [-11.0, 0, -14.0], size: [3.0, 3.6, 2.8], facing: 'W', wayNode: 'g-west-north' },
    { pos: [-11.0, 0, -17.2], size: [3.0, 3.6, 2.8], facing: 'W', wayNode: 'g-west-north' },
    { pos: [-2.0, 0, -24.5], size: [3.2, 3.6, 3.2], facing: 'S', wayNode: 'g-north-center' },
  ],

  // 16 spacious non-overlapping bays for 15 Zona C stores flanking East Corridor (X = +23.6)
  C: [
    // Inner East row (X = +19.0, facing E, clear of Atrium edge X = +16.2!)
    { pos: [19.0, 0, 2.0], size: [3.0, 3.6, 2.8], facing: 'E', wayNode: 'g-east-south' },
    { pos: [19.0, 0, -1.2], size: [3.0, 3.6, 2.8], facing: 'E', wayNode: 'g-east-south' },
    { pos: [19.0, 0, -4.4], size: [3.0, 3.6, 2.8], facing: 'E', wayNode: 'g-east-mid' },
    { pos: [19.0, 0, -7.6], size: [3.0, 3.6, 2.8], facing: 'E', wayNode: 'g-east-mid' },
    { pos: [19.0, 0, -10.8], size: [3.0, 3.6, 2.8], facing: 'E', wayNode: 'g-east-mid' },
    { pos: [19.0, 0, -14.0], size: [3.0, 3.6, 2.8], facing: 'E', wayNode: 'g-east-north' },
    { pos: [19.0, 0, -17.2], size: [3.0, 3.6, 2.8], facing: 'E', wayNode: 'g-east-north' },
    // Outer East row (X = +28.8, facing W)
    { pos: [28.8, 0, 2.0], size: [3.4, 3.6, 2.8], facing: 'W', wayNode: 'g-east-south' },
    { pos: [28.8, 0, -1.2], size: [3.4, 3.6, 2.8], facing: 'W', wayNode: 'g-east-south' },
    { pos: [28.8, 0, -4.4], size: [3.4, 3.6, 2.8], facing: 'W', wayNode: 'g-east-mid' },
    { pos: [28.8, 0, -7.6], size: [3.4, 3.6, 2.8], facing: 'W', wayNode: 'g-east-mid' },
    { pos: [28.8, 0, -10.8], size: [3.4, 3.6, 2.8], facing: 'W', wayNode: 'g-east-mid' },
    { pos: [28.8, 0, -14.0], size: [3.4, 3.6, 2.8], facing: 'W', wayNode: 'g-east-north' },
    { pos: [28.8, 0, -17.2], size: [3.4, 3.6, 2.8], facing: 'W', wayNode: 'g-east-north' },
    { pos: [29.4, 0, -24.5], size: [2.8, 3.6, 3.2], facing: 'S', wayNode: 'g-east-north' },
    { pos: [10.0, 0, -24.5], size: [3.2, 3.6, 3.2], facing: 'S', wayNode: 'g-north-east' },
  ],

  // 23 spacious non-overlapping bays for 22 Zona D stores on Planta Alta (Y = 5.38, h = 3.4 -> top at 8.98, WELL below roof at 10.15!)
  D: [
    // North outer row (Z = -23.6, facing S onto upper North corridor Z = -16.8, 13 bays from X = -20.2 .. +25.4, pitch 3.8)
    { pos: [-20.2, 5.38, -23.6], size: [3.2, 3.4, 3.4], facing: 'S', wayNode: 'u-west-north' },
    { pos: [-16.4, 5.38, -23.6], size: [3.2, 3.4, 3.4], facing: 'S', wayNode: 'u-west-north' },
    { pos: [-12.6, 5.38, -23.6], size: [3.2, 3.4, 3.4], facing: 'S', wayNode: 'u-north-west' },
    { pos: [-8.8, 5.38, -23.6], size: [3.2, 3.4, 3.4], facing: 'S', wayNode: 'u-north-west' },
    { pos: [-5.0, 5.38, -23.6], size: [3.2, 3.4, 3.4], facing: 'S', wayNode: 'u-north-west' },
    { pos: [-1.2, 5.38, -23.6], size: [3.2, 3.4, 3.4], facing: 'S', wayNode: 'u-north-west' },
    { pos: [2.6, 5.38, -23.6], size: [3.2, 3.4, 3.4], facing: 'S', wayNode: 'u-north-east' },
    { pos: [6.4, 5.38, -23.6], size: [3.2, 3.4, 3.4], facing: 'S', wayNode: 'u-north-east' },
    { pos: [10.2, 5.38, -23.6], size: [3.2, 3.4, 3.4], facing: 'S', wayNode: 'u-north-east' },
    { pos: [14.0, 5.38, -23.6], size: [3.2, 3.4, 3.4], facing: 'S', wayNode: 'u-north-east' },
    { pos: [17.8, 5.38, -23.6], size: [3.2, 3.4, 3.4], facing: 'S', wayNode: 'u-east-north' },
    { pos: [21.6, 5.38, -23.6], size: [3.2, 3.4, 3.4], facing: 'S', wayNode: 'u-east-north' },
    { pos: [25.4, 5.38, -23.6], size: [3.2, 3.4, 3.4], facing: 'S', wayNode: 'u-east-north' },
    // East outer row (X = +28.4, facing W onto upper East corridor X = +23.0, 8 bays from Z = -19.2 .. +6.0, pitch 3.6)
    { pos: [28.4, 5.38, -19.2], size: [3.4, 3.4, 3.0], facing: 'W', wayNode: 'u-east-north' },
    { pos: [28.4, 5.38, -15.6], size: [3.4, 3.4, 3.0], facing: 'W', wayNode: 'u-east-north' },
    { pos: [28.4, 5.38, -12.0], size: [3.4, 3.4, 3.0], facing: 'W', wayNode: 'u-east-mid' },
    { pos: [28.4, 5.38, -8.4], size: [3.4, 3.4, 3.0], facing: 'W', wayNode: 'u-east-mid' },
    { pos: [28.4, 5.38, -4.8], size: [3.4, 3.4, 3.0], facing: 'W', wayNode: 'u-east-mid' },
    { pos: [28.4, 5.38, -1.2], size: [3.4, 3.4, 3.0], facing: 'W', wayNode: 'u-east-mid' },
    { pos: [28.4, 5.38, 2.4], size: [3.4, 3.4, 3.0], facing: 'W', wayNode: 'u-east-south' },
    { pos: [28.4, 5.38, 6.0], size: [3.4, 3.4, 3.0], facing: 'W', wayNode: 'u-east-south' },
    // West outer South bays (X = -20.4, Z = +5.2 and -17.2, completely clear of Pro Fitness & Steren!)
    { pos: [-20.4, 5.38, 5.4], size: [4.2, 3.4, 3.2], facing: 'E', wayNode: 'u-west-south' },
    { pos: [-20.4, 5.38, -17.4], size: [4.2, 3.4, 3.2], facing: 'E', wayNode: 'u-west-north' },
  ],

  // 15 spacious non-overlapping bays for 15 Zona D33 stores along Planta Alta South Promenade (Z = +12.6, facing N onto wide open balcony Z = +7.4!)
  D33: [
    { pos: [-20.2, 5.38, 12.6], size: [3.0, 3.4, 3.2], facing: 'N', wayNode: 'u-west-south' },
    { pos: [-16.6, 5.38, 12.6], size: [3.0, 3.4, 3.2], facing: 'N', wayNode: 'u-west-south' },
    { pos: [-13.0, 5.38, 12.6], size: [3.0, 3.4, 3.2], facing: 'N', wayNode: 'u-west-south' },
    { pos: [-9.4, 5.38, 12.6], size: [3.0, 3.4, 3.2], facing: 'N', wayNode: 'u-south-center' },
    { pos: [-5.8, 5.38, 12.6], size: [3.0, 3.4, 3.2], facing: 'N', wayNode: 'u-south-center' },
    { pos: [-2.2, 5.38, 12.6], size: [3.0, 3.4, 3.2], facing: 'N', wayNode: 'u-south-center' },
    { pos: [1.4, 5.38, 12.6], size: [3.0, 3.4, 3.2], facing: 'N', wayNode: 'u-south-center' },
    { pos: [5.0, 5.38, 12.6], size: [3.0, 3.4, 3.2], facing: 'N', wayNode: 'u-south-center' },
    { pos: [8.6, 5.38, 12.6], size: [3.0, 3.4, 3.2], facing: 'N', wayNode: 'u-south-east' },
    { pos: [12.2, 5.38, 12.6], size: [3.0, 3.4, 3.2], facing: 'N', wayNode: 'u-south-east' },
    { pos: [15.8, 5.38, 12.6], size: [3.0, 3.4, 3.2], facing: 'N', wayNode: 'u-south-east' },
    { pos: [19.4, 5.38, 12.6], size: [3.0, 3.4, 3.2], facing: 'N', wayNode: 'u-south-east' },
    { pos: [23.0, 5.38, 12.6], size: [3.0, 3.4, 3.2], facing: 'N', wayNode: 'u-south-east' },
    { pos: [26.6, 5.38, 12.6], size: [3.0, 3.4, 3.2], facing: 'N', wayNode: 'u-east-south' },
    { pos: [29.8, 5.38, 12.6], size: [2.6, 3.4, 3.2], facing: 'N', wayNode: 'u-east-south' },
  ],

  E: [],
  F: [],
  G: [],
  H: [],
  J: [],
};

const bayCursor: Record<ZoneId, number> = {
  A: 0,
  B: 0,
  C: 0,
  D: 0,
  D33: 0,
  E: 0,
  F: 0,
  G: 0,
  H: 0,
  J: 0,
};

export const STORES: StoreItem[] = RAW_STORES.map((raw) => {
  let bay: BaySlot;
  if (raw.slot) {
    bay = raw.slot;
  } else {
    const list = WING_BAYS[raw.zone];
    const idx = bayCursor[raw.zone];
    if (idx >= list.length) {
      throw new Error(`Out of architectural bay slots in zone ${raw.zone} for ${raw.id}`);
    }
    bay = list[idx];
    bayCursor[raw.zone] += 1;
  }

  return {
    id: raw.id,
    name: raw.name,
    category: raw.category,
    local: raw.local,
    zone: raw.zone,
    floor: raw.floor,
    description: raw.description,
    hours: raw.hours ?? 'Lunes a Domingo · 10:00 am – 8:00 pm',
    phone: raw.phone,
    whatsapp: raw.whatsapp,
    website: raw.website,
    featured: raw.featured,
    anchor: raw.anchor,
    open24h: raw.open24h,
    position: bay.pos,
    size: bay.size,
    facing: bay.facing,
    wayNode: bay.wayNode,
    doorPoint: computeDoorPoint(bay),
  };
});

export const FEATURED_STORES = STORES.filter((s) => s.featured);
