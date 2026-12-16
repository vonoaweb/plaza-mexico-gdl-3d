import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import {
  CATEGORY_MAP,
  CategoryId,
  STORES,
  StoreItem,
} from '../data/plazaData';
import { ComputedRoute } from '../data/wayfinding';
import {
  createAsphaltTexture,
  createFloorTileTexture,
  createMedallionTexture,
  createSignTexture,
  createSkyDomeMaterial,
  createStorefrontWindowTexture,
  createStuccoTexture,
  createTotemTexture,
  createWoodSlatsTexture,
} from './textures';

export type TimeOfDay = 'day' | 'sunset' | 'night';
export type FloorFilter = 'all' | 'sotano' | 'pb' | 'pa';
export type CameraMode = 'orbit' | 'tour' | 'walk';

export interface ProjectedMarker {
  id: string;
  label: string;
  sublabel?: string;
  color: string;
  x: number;
  y: number;
  visible: boolean;
  isSelected: boolean;
  isAnchor: boolean;
  storeId?: string;
  kind: 'store' | 'landmark';
}

export interface EngineCallbacks {
  onSelectStore: (store: StoreItem | null) => void;
  onHoverStore: (store: StoreItem | null, screenX: number, screenY: number) => void;
  onProjectMarkers: (markers: ProjectedMarker[]) => void;
}

interface AnimatedWalker {
  group: THREE.Group;
  leftLeg: THREE.Mesh;
  rightLeg: THREE.Mesh;
  path: THREE.Vector3[];
  segment: number;
  t: number;
  speed: number;
  dogTail?: THREE.Mesh;
}

interface AnimatedCar {
  group: THREE.Group;
  laneZ: number;
  dir: 1 | -1;
  speed: number;
}

interface TourKeyframe {
  pos: THREE.Vector3;
  target: THREE.Vector3;
  duration: number;
}

const DEFAULT_CAM_POS = new THREE.Vector3(6, 50, 90);
const DEFAULT_CAM_TARGET = new THREE.Vector3(2, 2, 3);

const TOUR_KEYFRAMES: TourKeyframe[] = [
  { pos: new THREE.Vector3(6, 50, 90), target: new THREE.Vector3(2, 2, 3), duration: 4.5 },
  { pos: new THREE.Vector3(-48, 16, 40), target: new THREE.Vector3(-38, 4.5, 8), duration: 5.5 }, // Chedraui Selecto
  { pos: new THREE.Vector3(6, 12, 34), target: new THREE.Vector3(4, 3.5, 13), duration: 5.0 }, // Pórtico Principal
  { pos: new THREE.Vector3(14, 15, 10), target: new THREE.Vector3(4, 2.2, -4), duration: 5.5 }, // Atrio Central
  { pos: new THREE.Vector3(66, 18, 22), target: new THREE.Vector3(43, 3.5, -2), duration: 5.5 }, // Hogar China & Paseo Gastronómico
  { pos: new THREE.Vector3(58, 14, 48), target: new THREE.Vector3(44, 2.8, 27), duration: 4.5 }, // Carl's Jr. & Av. México
];

export class PlazaSceneEngine {
  private container: HTMLElement;
  private callbacks: EngineCallbacks;

  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private controls: OrbitControls;
  private clock = new THREE.Clock();
  private animFrameId = 0;
  private disposed = false;

  // Lighting & Sky
  private skyMat: THREE.ShaderMaterial;
  private hemiLight: THREE.HemisphereLight;
  private sunLight: THREE.DirectionalLight;
  private fillLight: THREE.DirectionalLight;
  private nightLights: THREE.PointLight[] = [];
  private emissiveNightMaterials: { mat: THREE.MeshStandardMaterial; dayIntensity: number; nightIntensity: number }[] = [];
  private timeOfDay: TimeOfDay = 'day';
  private timeLerp = { current: 0 };

  // Structural cutaway groups
  private undergroundGroup = new THREE.Group();
  private groundFloorGroup = new THREE.Group();
  private upperFloorGroup = new THREE.Group();
  private roofGroup = new THREE.Group();
  private roofOpen = false;
  private floorFilter: FloorFilter = 'all';
  private roofLiftProgress = 0;
  private upperLiftProgress = 0;
  private groundLiftProgress = 0;

  // Interactive store lookup
  private pickableMeshes: THREE.Object3D[] = [];
  private storeById = new Map<string, StoreItem>();
  private storeHighlightMesh = new Map<string, THREE.Mesh>();
  private selectedStoreId: string | null = null;
  private hoveredStoreId: string | null = null;
  private activeCategory: CategoryId = 'all';

  // Selection beacon & hover ring
  private selectionBeacon: THREE.Group;
  private selectionRing: THREE.Mesh;

  // 3D Wayfinding path
  private routeGroup = new THREE.Group();
  private routeCurve: THREE.CatmullRomCurve3 | null = null;
  private routePulses: THREE.Mesh[] = [];

  // Living ambient actors
  private walkers: AnimatedWalker[] = [];
  private cars: AnimatedCar[] = [];
  private treesToSway: { obj: THREE.Object3D; phase: number; amp: number }[] = [];
  private fountainRings: THREE.Mesh[] = [];
  private fountainDroplets: THREE.Mesh[] = [];

  // Camera transition & modes
  private cameraMode: CameraMode = 'orbit';
  private camFlyActive = false;
  private camStartPos = new THREE.Vector3();
  private camEndPos = new THREE.Vector3();
  private targetStartPos = new THREE.Vector3();
  private targetEndPos = new THREE.Vector3();
  private camFlyProgress = 1;
  private camFlyDuration = 1.15;

  // Tour state
  private tourSegment = 0;
  private tourElapsed = 0;

  // First-person walk state
  private keysPressed = new Set<string>();
  private walkYaw = Math.PI; // facing North (-Z) from Av. Mexico into the plaza
  private walkPitch = -0.05;
  private isPointerDown = false;
  private pointerDownX = 0;
  private pointerDownY = 0;
  private pointerDragged = false;
  private lastPointerX = 0;
  private lastPointerY = 0;

  // Raycaster
  private raycaster = new THREE.Raycaster();
  private pointerNDC = new THREE.Vector2();

  // Fixed spatial landmarks for floating pills
  private landmarkAnchors: Array<{
    id: string;
    label: string;
    sublabel: string;
    color: string;
    pos: THREE.Vector3;
    storeId?: string;
    kind: 'landmark' | 'store';
  }> = [];

  // Reusable projection vector
  private projVec = new THREE.Vector3();
  private resizeObserver: ResizeObserver | null = null;

  constructor(container: HTMLElement, callbacks: EngineCallbacks) {
    this.container = container;
    this.callbacks = callbacks;

    STORES.forEach((s) => this.storeById.set(s.id, s));

    // Renderer
    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(container.clientWidth || window.innerWidth, container.clientHeight || window.innerHeight);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    container.appendChild(this.renderer.domElement);

    // Scene
    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.FogExp2('#DCECF9', 0.0032);

    // Camera
    this.camera = new THREE.PerspectiveCamera(
      44,
      (container.clientWidth || window.innerWidth) / (container.clientHeight || window.innerHeight),
      0.4,
      520
    );
    this.camera.position.copy(DEFAULT_CAM_POS);

    // OrbitControls
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.065;
    this.controls.maxPolarAngle = Math.PI / 2 - 0.045;
    this.controls.minPolarAngle = 0.14;
    this.controls.minDistance = 11;
    this.controls.maxDistance = 150;
    this.controls.target.copy(DEFAULT_CAM_TARGET);
    this.controls.panSpeed = 0.85;

    // Sky dome
    this.skyMat = createSkyDomeMaterial();
    const skyDome = new THREE.Mesh(new THREE.SphereGeometry(260, 32, 20), this.skyMat);
    this.scene.add(skyDome);

    // Lights
    this.hemiLight = new THREE.HemisphereLight('#DDF0FF', '#C9BBA3', 0.95);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight('#FFF6E3', 2.0);
    this.sunLight.position.set(52, 74, 58);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(2048, 2048);
    this.sunLight.shadow.camera.near = 10;
    this.sunLight.shadow.camera.far = 230;
    const d = 82;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.0005;
    this.sunLight.shadow.normalBias = 0.025;
    this.scene.add(this.sunLight);

    this.fillLight = new THREE.DirectionalLight('#B9DBFF', 0.45);
    this.fillLight.position.set(-56, 36, -42);
    this.scene.add(this.fillLight);

    // Structural groups
    this.scene.add(this.undergroundGroup);
    this.scene.add(this.groundFloorGroup);
    this.scene.add(this.upperFloorGroup);
    this.scene.add(this.roofGroup);
    this.scene.add(this.routeGroup);

    // Selection Beacon
    const { group, ring } = this.createSelectionBeacon();
    this.selectionBeacon = group;
    this.selectionRing = ring;
    this.selectionBeacon.visible = false;
    this.scene.add(this.selectionBeacon);

    // Build entire Plaza México Guadalajara 3D architectural environment
    this.buildCampusAndAvenue();
    this.buildUndergroundLevel();
    this.buildChedrauiSelectoWing();
    this.buildCentralMallStructure();
    this.buildHogarChinaAndGastronomyWing();
    this.buildCarlsJrPavilion();
    this.buildAllStoreUnits();
    this.buildLandscapingAndFoliage();
    this.buildAmbientWalkersAndPets();
    this.buildAvenueTraffic();
    this.registerLandmarks();

    // Events
    this.bindEvents();
    this.applyLightingImmediate('day');
    this.handleResize();

    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(() => this.handleResize());
      this.resizeObserver.observe(container);
    }

    // Start loop
    this.animate();
  }

  // ==================== BUILDERS ====================

  private registerNightEmissive(mat: THREE.MeshStandardMaterial, dayIntensity: number, nightIntensity: number) {
    this.emissiveNightMaterials.push({ mat, dayIntensity, nightIntensity });
  }

  private createSelectionBeacon() {
    const group = new THREE.Group();

    const ringGeo = new THREE.RingGeometry(1.4, 2.0, 36);
    ringGeo.rotateX(-Math.PI / 2);
    const ringMat = new THREE.MeshBasicMaterial({
      color: '#00E626',
      transparent: true,
      opacity: 0.9,
      side: THREE.DoubleSide,
    });
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.position.y = 0.35;
    group.add(ring);

    const beamGeo = new THREE.CylinderGeometry(0.14, 0.45, 7.5, 16, 1, true);
    const beamMat = new THREE.MeshBasicMaterial({
      color: '#00E626',
      transparent: true,
      opacity: 0.25,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const beam = new THREE.Mesh(beamGeo, beamMat);
    beam.position.y = 4.2;
    group.add(beam);

    const diamondGeo = new THREE.OctahedronGeometry(0.95, 0);
    const diamondMat = new THREE.MeshStandardMaterial({
      color: '#00E626',
      emissive: '#00AB1A',
      emissiveIntensity: 1.2,
      roughness: 0.2,
      metalness: 0.3,
    });
    const diamond = new THREE.Mesh(diamondGeo, diamondMat);
    diamond.position.y = 8.4;
    diamond.name = 'beaconDiamond';
    group.add(diamond);

    return { group, ring };
  }

  private buildCampusAndAvenue() {
    const asphaltTex = createAsphaltTexture(12, 6);
    const tileTex = createFloorTileTexture(22, 16);

    // Wide surrounding Monraz neighborhood base ground WITH clean architectural cutout over Sótano
    // Note: rotating ShapeGeometry by -PI/2 around X maps shape (x, y) -> world (x, 0, -y)
    const groundShape = new THREE.Shape();
    groundShape.moveTo(-180, -160);
    groundShape.lineTo(180, -160);
    groundShape.lineTo(180, 160);
    groundShape.lineTo(-180, 160);
    groundShape.closePath();

    // Rectangular subterranean excavation opening: world X in [-47, +16], world Z in [-28, +8] => shape Y in [-8, +28]
    const sotanoHole = new THREE.Path();
    sotanoHole.moveTo(-47, -8);
    sotanoHole.lineTo(16, -8);
    sotanoHole.lineTo(16, 28);
    sotanoHole.lineTo(-47, 28);
    sotanoHole.closePath();
    groundShape.holes.push(sotanoHole);

    const baseGround = new THREE.Mesh(
      new THREE.ShapeGeometry(groundShape),
      new THREE.MeshStandardMaterial({ color: '#D7D2C5', roughness: 0.95 })
    );
    baseGround.rotation.x = -Math.PI / 2;
    baseGround.position.y = -0.14;
    baseGround.receiveShadow = true;
    this.scene.add(baseGround);

    // Stylized Monraz residential context blocks in distant background for architectural scale
    const ctxMat = new THREE.MeshStandardMaterial({ color: '#E3DDD1', roughness: 0.9 });
    const ctxBlocks: Array<[number, number, number, number, number, number]> = [
      [-92, 4, -22, 24, 8, 34],
      [-86, 5.5, 16, 20, 11, 22],
      [88, 4.5, -18, 22, 9, 32],
      [90, 6, 18, 24, 12, 20],
      [-36, 4.5, -62, 34, 9, 18],
      [14, 6.5, -64, 38, 13, 18],
      [58, 4, -60, 26, 8, 18],
      [-50, 4.5, 76, 36, 9, 18],
      [6, 5.5, 78, 44, 11, 18],
      [56, 4.5, 76, 32, 9, 18],
    ];
    ctxBlocks.forEach(([x, y, z, w, h, d]) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), ctxMat);
      m.position.set(x, y, z);
      m.receiveShadow = true;
      this.scene.add(m);
    });

    // Main Plaza Campus Apron / Sidewalk Terrace (in groundFloorGroup so Sótano X-Ray opens cleanly!)
    const plazaApron = new THREE.Mesh(
      new THREE.BoxGeometry(126, 0.24, 72),
      new THREE.MeshStandardMaterial({ map: tileTex, color: '#EFEBE2', roughness: 0.8 })
    );
    plazaApron.position.set(0, 0.0, -3);
    plazaApron.receiveShadow = true;
    this.groundFloorGroup.add(plazaApron);

    // Surface Parking Lot (South Frontage between building & Av. México)
    const parkingLot = new THREE.Mesh(
      new THREE.BoxGeometry(118, 0.14, 19.5),
      new THREE.MeshStandardMaterial({ map: asphaltTex, roughness: 0.88 })
    );
    parkingLot.position.set(-4, 0.02, 28.2);
    parkingLot.receiveShadow = true;
    this.scene.add(parkingLot);

    // North Parking Apron (Pórtico Suburbia side)
    const northLot = new THREE.Mesh(
      new THREE.BoxGeometry(114, 0.12, 16),
      new THREE.MeshStandardMaterial({ map: asphaltTex, roughness: 0.88 })
    );
    northLot.position.set(0, 0.01, -41);
    northLot.receiveShadow = true;
    this.scene.add(northLot);

    // White parking stall lines + iconic yellow wheel bumpers (from real Chedraui photo!)
    const lineMat = new THREE.MeshBasicMaterial({ color: '#E8ECEF' });
    const yellowBumperMat = new THREE.MeshStandardMaterial({ color: '#F2C200', roughness: 0.55 });
    const blueSpotMat = new THREE.MeshBasicMaterial({ color: '#1E6FD9' });

    const stallXs: number[] = [];
    for (let x = -54; x <= 32; x += 3.6) {
      if (Math.abs(x - 4) < 5.5 || Math.abs(x + 36) < 4.5) continue; // pedestrian crossings
      stallXs.push(x);
    }

    stallXs.forEach((x, idx) => {
      // North row facing building curb
      const line1 = new THREE.Mesh(new THREE.PlaneGeometry(0.14, 4.8), lineMat);
      line1.rotation.x = -Math.PI / 2;
      line1.position.set(x - 1.8, 0.105, 22.8);
      this.scene.add(line1);

      const bumper = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.22, 0.34), yellowBumperMat);
      bumper.position.set(x, 0.18, 20.8);
      bumper.castShadow = true;
      this.scene.add(bumper);

      // Blue accessibility spots near entrances
      if (idx === 4 || idx === 11 || idx === 12) {
        const bluePad = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 3.8), blueSpotMat);
        bluePad.rotation.x = -Math.PI / 2;
        bluePad.position.set(x, 0.102, 22.8);
        this.scene.add(bluePad);
      }

      // South row near Av. México
      const line2 = new THREE.Mesh(new THREE.PlaneGeometry(0.14, 4.8), lineMat);
      line2.rotation.x = -Math.PI / 2;
      line2.position.set(x - 1.8, 0.105, 33.4);
      this.scene.add(line2);
    });

    // Pedestrian Zebra Crossings into Pórtico Principal & Chedraui
    for (const cx of [-36, 4, 35]) {
      for (let s = -2.2; s <= 2.2; s += 0.9) {
        const stripe = new THREE.Mesh(new THREE.PlaneGeometry(0.45, 3.8), lineMat);
        stripe.rotation.x = -Math.PI / 2;
        stripe.position.set(cx + s, 0.108, 20.6);
        this.scene.add(stripe);
      }
    }

    // Parked stylized cars in the exterior lot
    const carColors = ['#F2F4F7', '#2B3137', '#7A8694', '#A62828', '#234C7A', '#C8C2B8', '#1F3B2E'];
    const parkedSlots = [-50.4, -46.8, -28.8, -25.2, -18, -10.8, -7.2, 14.4, 18, 25.2, 28.8];
    parkedSlots.forEach((px, i) => {
      const car = this.createStylizedCar(carColors[i % carColors.length], false);
      car.position.set(px, 0.12, 23.0);
      car.rotation.y = Math.PI + (i % 2 === 0 ? 0.03 : -0.03);
      this.scene.add(car);

      if (i % 2 === 0) {
        const car2 = this.createStylizedCar(carColors[(i + 3) % carColors.length], false);
        car2.position.set(px + 1.2, 0.12, 33.4);
        car2.rotation.y = 0.02;
        this.scene.add(car2);
      }
    });

    // ======================== AVENIDA MÉXICO BOULEVARD ========================
    const roadMat = new THREE.MeshStandardMaterial({ map: asphaltTex, color: '#2B3035', roughness: 0.9 });
    const aveNorth = new THREE.Mesh(new THREE.BoxGeometry(240, 0.12, 7.6), roadMat);
    aveNorth.position.set(0, -0.02, 43.2);
    aveNorth.receiveShadow = true;
    this.scene.add(aveNorth);

    const aveSouth = new THREE.Mesh(new THREE.BoxGeometry(240, 0.12, 7.6), roadMat);
    aveSouth.position.set(0, -0.02, 53.0);
    aveSouth.receiveShadow = true;
    this.scene.add(aveSouth);

    // Landscaped Av. México Green Median (Camellón arbolado)
    const medianCurb = new THREE.Mesh(
      new THREE.BoxGeometry(220, 0.32, 2.4),
      new THREE.MeshStandardMaterial({ color: '#D8D2C6', roughness: 0.85 })
    );
    medianCurb.position.set(0, 0.1, 48.1);
    medianCurb.receiveShadow = true;
    this.scene.add(medianCurb);

    const medianGrass = new THREE.Mesh(
      new THREE.BoxGeometry(218, 0.36, 1.8),
      new THREE.MeshStandardMaterial({ color: '#4B8B3B', roughness: 0.92 })
    );
    medianGrass.position.set(0, 0.12, 48.1);
    medianGrass.receiveShadow = true;
    this.scene.add(medianGrass);

    // Dashed lane markings on Av. México
    for (let x = -105; x <= 105; x += 7) {
      const d1 = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 0.18), lineMat);
      d1.rotation.x = -Math.PI / 2;
      d1.position.set(x, 0.055, 43.2);
      this.scene.add(d1);

      const d2 = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 0.18), lineMat);
      d2.rotation.x = -Math.PI / 2;
      d2.position.set(x, 0.055, 53.0);
      this.scene.add(d2);
    }

    // Sidewalk buffer along Av. México with planter strip
    const frontSidewalk = new THREE.Mesh(
      new THREE.BoxGeometry(156, 0.24, 3.0),
      new THREE.MeshStandardMaterial({ color: '#E4DFD4', roughness: 0.85 })
    );
    frontSidewalk.position.set(0, 0.05, 38.0);
    frontSidewalk.receiveShadow = true;
    this.scene.add(frontSidewalk);

    // ======================== MONUMENTAL AV. MÉXICO TOTEM ========================
    const totemGroup = new THREE.Group();
    totemGroup.position.set(-16.5, 0.15, 37.9);

    const totemBase = new THREE.Mesh(
      new THREE.BoxGeometry(4.4, 1.0, 1.6),
      new THREE.MeshStandardMaterial({ color: '#393E42', roughness: 0.65 })
    );
    totemBase.position.y = 0.5;
    totemBase.castShadow = true;
    totemGroup.add(totemBase);

    const totemTex = createTotemTexture();
    const totemFaceMat = new THREE.MeshStandardMaterial({
      map: totemTex,
      emissiveMap: totemTex,
      emissive: new THREE.Color('#FFFFFF'),
      emissiveIntensity: 0.18,
      roughness: 0.35,
    });
    this.registerNightEmissive(totemFaceMat, 0.16, 1.15);

    const totemSideMat = new THREE.MeshStandardMaterial({ color: '#272C2E', roughness: 0.5, metalness: 0.3 });
    const totemBody = new THREE.Mesh(
      new THREE.BoxGeometry(3.7, 9.6, 0.9),
      [totemSideMat, totemSideMat, totemSideMat, totemSideMat, totemFaceMat, totemFaceMat]
    );
    totemBody.position.y = 5.8;
    totemBody.castShadow = true;
    totemGroup.add(totemBody);

    // Crown emerald LED bar on top of totem
    const crownMat = new THREE.MeshStandardMaterial({
      color: '#00AB1A',
      emissive: '#00E626',
      emissiveIntensity: 0.4,
    });
    this.registerNightEmissive(crownMat, 0.35, 2.0);
    const totemCrown = new THREE.Mesh(new THREE.BoxGeometry(3.9, 0.35, 1.05), crownMat);
    totemCrown.position.y = 10.75;
    totemGroup.add(totemCrown);
    this.scene.add(totemGroup);

    // Streetlamps along Av. México & Parking Promenade
    const lampXs = [-52, -32, -10, 12, 30, 52];
    lampXs.forEach((lx) => {
      this.addStreetLamp(lx, 37.6);
      this.addStreetLamp(lx, 48.1);
    });
  }

  private addStreetLamp(x: number, z: number) {
    const poleMat = new THREE.MeshStandardMaterial({ color: '#2E3438', metalness: 0.65, roughness: 0.35 });
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.16, 6.2, 8), poleMat);
    pole.position.set(x, 3.1, z);
    pole.castShadow = true;
    this.scene.add(pole);

    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.12, 1.2), poleMat);
    arm.position.set(x, 6.1, z - 0.5);
    this.scene.add(arm);

    const bulbMat = new THREE.MeshStandardMaterial({
      color: '#FFF6D6',
      emissive: '#FFD07B',
      emissiveIntensity: 0.1,
    });
    this.registerNightEmissive(bulbMat, 0.08, 2.6);
    const bulb = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.14, 0.7), bulbMat);
    bulb.position.set(x, 6.02, z - 0.9);
    this.scene.add(bulb);
  }

  /**
   * NIVEL SUBTERRÁNEO / SÓTANO (Y = -5.4 to Y = -0.15)
   * Authentic Plaza México Guadalajara underground level featuring:
   * - Cinépolis Subterráneo (Local D-8): cobalt & gold foyer, Taquilla/Dulcería, 4 sloped stadium-seating auditoriums
   * - Estacionamiento Subterráneo: striped concrete bays, safety-banded structural columns, parked cars & entry ramp
   * - Dual descending escalators connecting the Central Atrium straight down into the Cinépolis foyer!
   */
  private buildUndergroundLevel() {
    const asphaltTex = createAsphaltTexture(8, 6);
    const floorY = -5.4;

    // Concrete retaining walls lining the subterranean architectural pit (X: -47..+16, Z: -28..+8)
    const wallMat = new THREE.MeshStandardMaterial({ color: '#262C35', roughness: 0.88 });
    const addRetainingWall = (x: number, z: number, w: number, d: number) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, 5.4, d), wallMat);
      m.position.set(x, floorY + 2.65, z);
      m.receiveShadow = true;
      this.undergroundGroup.add(m);
    };
    addRetainingWall(-15.5, -28.0, 63.4, 0.6); // North retaining wall
    addRetainingWall(-15.5, 8.0, 63.4, 0.6); // South retaining wall
    addRetainingWall(-47.0, -10.0, 0.6, 36.4); // West retaining wall
    addRetainingWall(16.0, -10.0, 0.6, 36.4); // East retaining wall

    // Subterranean base floor slab
    const baseSlab = new THREE.Mesh(
      new THREE.BoxGeometry(63.4, 0.3, 36.4),
      new THREE.MeshStandardMaterial({ map: asphaltTex, color: '#252B34', roughness: 0.85 })
    );
    baseSlab.position.set(-15.5, floorY - 0.15, -10.0);
    baseSlab.receiveShadow = true;
    this.undergroundGroup.add(baseSlab);

    // ======================== CINÉPOLIS SUBTERRÁNEO (LOCAL D-8) ========================
    const cineGroup = new THREE.Group();

    // Glossy midnight-slate cinema terrazzo foyer floor
    const foyerFloor = new THREE.Mesh(
      new THREE.BoxGeometry(31.5, 0.14, 19.5),
      new THREE.MeshStandardMaterial({ color: '#141E30', roughness: 0.35, metalness: 0.2 })
    );
    foyerFloor.position.set(-0.5, floorY + 0.08, -17.8);
    foyerFloor.receiveShadow = true;
    foyerFloor.userData.storeId = 'cinepolis';
    this.pickableMeshes.push(foyerFloor);
    cineGroup.add(foyerFloor);

    // Cobalt-blue & golden Cinépolis architectural foyer carpet / glowing strips
    const goldStripMat = new THREE.MeshStandardMaterial({
      color: '#F6C23E',
      emissive: '#E5A817',
      emissiveIntensity: 0.9,
      roughness: 0.3,
    });
    const cobaltMat = new THREE.MeshStandardMaterial({
      color: '#0D3C96',
      emissive: '#082561',
      emissiveIntensity: 0.35,
      roughness: 0.4,
      metalness: 0.25,
    });

    const foyerEdgeSouth = new THREE.Mesh(new THREE.BoxGeometry(31.5, 0.16, 0.35), goldStripMat);
    foyerEdgeSouth.position.set(-0.5, floorY + 0.12, -8.2);
    cineGroup.add(foyerEdgeSouth);

    // Illuminated Grand Cinépolis Subterranean Marquee Arch
    const cineSignTex = createSignTexture({
      title: 'Cinépolis',
      style: 'cinepolis',
      width: 1024,
      height: 300,
    });
    const cineSignMat = new THREE.MeshStandardMaterial({
      map: cineSignTex,
      emissiveMap: cineSignTex,
      emissive: new THREE.Color('#FFFFFF'),
      emissiveIntensity: 0.95,
      roughness: 0.25,
    });

    const marqueeHeader = new THREE.Mesh(new THREE.BoxGeometry(15.2, 2.5, 0.55), cineSignMat);
    marqueeHeader.position.set(-3.5, floorY + 3.85, -13.2);
    marqueeHeader.userData.storeId = 'cinepolis';
    this.pickableMeshes.push(marqueeHeader);
    cineGroup.add(marqueeHeader);

    // Flanking cobalt cinema columns supporting the subterranean marquee
    for (const cx of [-10.8, 3.8]) {
      const col = new THREE.Mesh(new THREE.BoxGeometry(0.9, 4.8, 0.9), cobaltMat);
      col.position.set(cx, floorY + 2.4, -13.2);
      cineGroup.add(col);
    }

    // Illuminated Taquilla & Dulcería Central Counter Island
    const counterBase = new THREE.Mesh(
      new THREE.BoxGeometry(8.2, 1.35, 2.4),
      new THREE.MeshStandardMaterial({ color: '#1B3A7A', roughness: 0.4 })
    );
    counterBase.position.set(-3.5, floorY + 0.72, -16.8);
    counterBase.userData.storeId = 'cinepolis';
    this.pickableMeshes.push(counterBase);
    cineGroup.add(counterBase);

    const counterTop = new THREE.Mesh(new THREE.BoxGeometry(8.5, 0.18, 2.65), goldStripMat);
    counterTop.position.set(-3.5, floorY + 1.44, -16.8);
    cineGroup.add(counterTop);

    const dulceriaSignTex = createSignTexture({
      title: 'TAQUILLA · DULCERÍA',
      subtitle: 'SALAS SUBTERRÁNEAS · LOCAL D-8',
      bg: '#082052',
      fg: '#FFFFFF',
      accent: '#F6C23E',
    });
    const dulceriaBanner = new THREE.Mesh(
      new THREE.BoxGeometry(7.6, 1.15, 0.24),
      new THREE.MeshStandardMaterial({
        map: dulceriaSignTex,
        emissiveMap: dulceriaSignTex,
        emissive: new THREE.Color('#FFFFFF'),
        emissiveIntensity: 0.85,
      })
    );
    dulceriaBanner.position.set(-3.5, floorY + 3.3, -16.8);
    cineGroup.add(dulceriaBanner);

    // 4 Sloped Stadium-Seating Movie Auditoriums (Salas 1 - 4) along North subterranean wall!
    const salaWallMat = new THREE.MeshStandardMaterial({ color: '#0C1E42', roughness: 0.55 });
    const seatRowMat = new THREE.MeshStandardMaterial({ color: '#9F1D2C', roughness: 0.75 });
    const screenMat = new THREE.MeshStandardMaterial({
      color: '#E6F2FF',
      emissive: '#7DB8FF',
      emissiveIntensity: 1.05,
    });

    for (let i = 0; i < 4; i++) {
      const sx = -12.8 + i * 7.2;
      const salaGroup = new THREE.Group();
      salaGroup.position.set(sx, floorY, -23.4);

      // Left / Right / Back acoustic walls (open top so you can see inside the auditoriums in Sótano X-Ray!)
      const backW = new THREE.Mesh(new THREE.BoxGeometry(6.6, 4.3, 0.35), salaWallMat);
      backW.position.set(0, 2.15, -3.9);
      backW.userData.storeId = 'cinepolis';
      this.pickableMeshes.push(backW);
      salaGroup.add(backW);

      for (const sideX of [-3.2, 3.2]) {
        const sideW = new THREE.Mesh(new THREE.BoxGeometry(0.32, 4.3, 8.0), salaWallMat);
        sideW.position.set(sideX, 2.15, 0);
        sideW.userData.storeId = 'cinepolis';
        this.pickableMeshes.push(sideW);
        salaGroup.add(sideW);
      }

      // Glowing projection movie screen on back wall!
      const screen = new THREE.Mesh(new THREE.BoxGeometry(5.2, 2.4, 0.14), screenMat);
      screen.position.set(0, 2.2, -3.65);
      salaGroup.add(screen);

      // Stepped red cinema stadium seating rows
      for (let r = 0; r < 5; r++) {
        const row = new THREE.Mesh(new THREE.BoxGeometry(4.8, 0.5 + r * 0.25, 0.75), seatRowMat);
        row.position.set(0, 0.28 + r * 0.22, -1.6 + r * 1.15);
        row.userData.storeId = 'cinepolis';
        this.pickableMeshes.push(row);
        salaGroup.add(row);
      }

      // Glowing golden Sala portal arch above doorway
      const salaArch = new THREE.Mesh(new THREE.BoxGeometry(6.6, 0.32, 0.32), goldStripMat);
      salaArch.position.set(0, 4.2, 3.9);
      salaGroup.add(salaArch);

      const salaBadgeTex = createSignTexture({
        title: `SALA ${i + 1}`,
        bg: '#0A2C70',
        fg: '#F6C23E',
        accent: '#F6C23E',
        width: 512,
        height: 160,
      });
      const salaSign = new THREE.Mesh(
        new THREE.BoxGeometry(3.2, 0.85, 0.24),
        new THREE.MeshStandardMaterial({
          map: salaBadgeTex,
          emissiveMap: salaBadgeTex,
          emissive: new THREE.Color('#FFFFFF'),
          emissiveIntensity: 0.9,
        })
      );
      salaSign.position.set(0, 3.65, 4.02);
      salaGroup.add(salaSign);

      cineGroup.add(salaGroup);
    }

    // Subterranean Cinépolis highlight box
    const cineHl = this.createHighlightBox(30.5, 4.8, 18.8, [-1.5, floorY + 2.4, -18.5]);
    this.storeHighlightMesh.set('cinepolis', cineHl);
    cineGroup.add(cineHl);

    // Always-on atmospheric subterranean lighting inside Cinépolis foyer!
    const cineFoyerLight = new THREE.PointLight('#7CB6FF', 26, 38, 1.4);
    cineFoyerLight.position.set(-3.5, floorY + 4.4, -15.5);
    this.undergroundGroup.add(cineFoyerLight);

    const cineWarmLight = new THREE.PointLight('#FFD082', 20, 32, 1.4);
    cineWarmLight.position.set(5.5, floorY + 4.0, -14.0);
    this.undergroundGroup.add(cineWarmLight);

    this.undergroundGroup.add(cineGroup);

    // ======================== ESTACIONAMIENTO SUBTERRÁNEO (OESTE SÓTANO) ========================
    const lineMat = new THREE.MeshBasicMaterial({ color: '#CFD8E3' });
    const safetyYellowMat = new THREE.MeshStandardMaterial({ color: '#F2C200', roughness: 0.5 });
    const colConcreteMat = new THREE.MeshStandardMaterial({ color: '#4B5563', roughness: 0.85 });

    // Striped parking stalls & parked cars in subterranean garage (X: -45..-19, Z: -18..+5)
    const uCarPalette = ['#E2E8F0', '#334155', '#1E3A8A', '#991B1B', '#0F766E', '#64748B'];
    let uCarIdx = 0;
    for (let z = -16; z <= 4; z += 4.2) {
      for (const colX of [-42, -31, -21]) {
        const line = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 0.14), lineMat);
        line.rotation.x = -Math.PI / 2;
        line.position.set(colX, floorY + 0.04, z);
        this.undergroundGroup.add(line);
      }
      if (uCarIdx % 2 === 0 || uCarIdx === 3) {
        const car = this.createStylizedCar(uCarPalette[uCarIdx % uCarPalette.length], false);
        car.position.set(-41.8, floorY + 0.05, z + 2.0);
        car.rotation.y = Math.PI / 2;
        this.undergroundGroup.add(car);
      }
      if (uCarIdx % 2 === 1) {
        const car2 = this.createStylizedCar(uCarPalette[(uCarIdx + 2) % uCarPalette.length], false);
        car2.position.set(-22.2, floorY + 0.05, z + 2.0);
        car2.rotation.y = -Math.PI / 2;
        this.undergroundGroup.add(car2);
      }
      uCarIdx++;
    }

    // Concrete garage pillars with high-visibility yellow safety bands
    for (const px of [-36.5, -26.5, -16.8]) {
      for (const pz of [-14, -4, 4]) {
        const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.85, 5.1, 0.85), colConcreteMat);
        pillar.position.set(px, floorY + 2.55, pz);
        this.undergroundGroup.add(pillar);

        const band = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.6, 0.92), safetyYellowMat);
        band.position.set(px, floorY + 1.2, pz);
        this.undergroundGroup.add(band);
      }
    }

    // Green pedestrian safety walkway connecting Underground Parking -> Cinépolis Lobby
    const pedStrip = new THREE.Mesh(
      new THREE.PlaneGeometry(24, 2.2),
      new THREE.MeshBasicMaterial({ color: '#00AB1A', transparent: true, opacity: 0.42 })
    );
    pedStrip.rotation.x = -Math.PI / 2;
    pedStrip.position.set(-22, floorY + 0.05, -10.5);
    this.undergroundGroup.add(pedStrip);

    // Underground garage signage & warm overhead light
    const garageSignTex = createSignTexture({
      title: 'ESTACIONAMIENTO SUBTERRÁNEO',
      subtitle: 'ACCESO DIRECTO A CINÉPOLIS Y ATRIO CENTRAL →',
      bg: '#1E293B',
      fg: '#FFFFFF',
      accent: '#00E626',
    });
    const garageSign = new THREE.Mesh(
      new THREE.BoxGeometry(11.0, 1.45, 0.25),
      new THREE.MeshStandardMaterial({
        map: garageSignTex,
        emissiveMap: garageSignTex,
        emissive: new THREE.Color('#FFFFFF'),
        emissiveIntensity: 0.75,
      })
    );
    garageSign.position.set(-30, floorY + 3.8, -16.5);
    this.undergroundGroup.add(garageSign);

    const garageLight = new THREE.PointLight('#E2EEFF', 18, 40, 1.5);
    garageLight.position.set(-30, floorY + 4.3, -6);
    this.undergroundGroup.add(garageLight);

    // ======================== DESCENDING ESCALATOR TO SUBTERRANEAN CINÉPOLIS ========================
    const escGroup = new THREE.Group();
    escGroup.position.set(2.5, floorY + 2.65, -13.9);
    const escMetal = new THREE.MeshStandardMaterial({ color: '#4B5563', metalness: 0.65, roughness: 0.35 });
    const escGlass = new THREE.MeshStandardMaterial({
      color: '#7DD3FC',
      transparent: true,
      opacity: 0.38,
      roughness: 0.1,
    });

    const escLen = 7.4;
    const escAngle = Math.atan2(5.2, 5.2);
    const escRamp = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.45, escLen), escMetal);
    escRamp.rotation.x = escAngle;
    escGroup.add(escRamp);

    for (const bx of [-1.25, 1.25]) {
      const bal = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.05, escLen), escGlass);
      bal.position.set(bx, 0.6, 0);
      bal.rotation.x = escAngle;
      escGroup.add(bal);

      const rail = new THREE.Mesh(
        new THREE.BoxGeometry(0.12, 0.1, escLen + 0.3),
        new THREE.MeshStandardMaterial({ color: '#0D3C96', emissive: '#1D5FD6', emissiveIntensity: 0.6 })
      );
      rail.position.set(bx, 1.15, 0);
      rail.rotation.x = escAngle;
      escGroup.add(rail);
    }
    this.undergroundGroup.add(escGroup);

    // Architectural Cobalt "↓ CINÉPOLIS SUBTERRÁNEO" Descent Portal on Planta Baja (Atrium North!)
    const descentPortal = new THREE.Group();
    descentPortal.position.set(2.5, 0.3, -12.6);

    const portalSignTex = createSignTexture({
      title: '↓ Cinépolis · SUBTERRÁNEO',
      subtitle: 'BAJADA A SALAS DE CINE Y ESTACIONAMIENTO',
      bg: '#0A2E75',
      fg: '#FFFFFF',
      accent: '#F6C23E',
      width: 1024,
      height: 240,
    });
    const portalSignMat = new THREE.MeshStandardMaterial({
      map: portalSignTex,
      emissiveMap: portalSignTex,
      emissive: new THREE.Color('#FFFFFF'),
      emissiveIntensity: 0.42,
    });
    this.registerNightEmissive(portalSignMat, 0.35, 1.45);

    const pArch = new THREE.Mesh(new THREE.BoxGeometry(6.8, 1.45, 0.4), portalSignMat);
    pArch.position.set(0, 3.85, 0);
    pArch.userData.storeId = 'cinepolis';
    this.pickableMeshes.push(pArch);
    descentPortal.add(pArch);

    for (const px of [-3.2, 3.2]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.35, 4.3, 0.35), cobaltMat);
      post.position.set(px, 2.15, 0);
      descentPortal.add(post);
    }

    // Illuminated cobalt recess marking the escalator descent well on Planta Baja floor
    const wellGlow = new THREE.Mesh(
      new THREE.BoxGeometry(3.2, 0.12, 3.8),
      new THREE.MeshStandardMaterial({
        color: '#0B2454',
        emissive: '#1D5FD6',
        emissiveIntensity: 0.65,
      })
    );
    wellGlow.position.set(0, 0.04, -1.5);
    wellGlow.userData.storeId = 'cinepolis';
    this.pickableMeshes.push(wellGlow);
    descentPortal.add(wellGlow);

    this.groundFloorGroup.add(descentPortal);
  }

  /**
   * WEST ANCHOR — Chedraui Selecto (Local F)
   * Faithfully models the real Plaza México Chedraui Selecto photo:
   * - Tall dark charcoal projecting portal frame
   * - Warm terracotta horizontal wood louver slats
   * - Glowing "Selecto CHEDRAUI" sign
   * - Bright golden-yellow PICK UP entrance arch + sliding glass doors
   * - Champagne-taupe curved cladding left wing + giant rooftop "CHEDRAUI" sign
   * - Dark slate steps + white accessibility ramp railings
   */
  private buildChedrauiSelectoWing() {
    const group = new THREE.Group();
    const stuccoTex = createStuccoTexture('#ECE6DA', 3, 2);
    const woodSlatsTex = createWoodSlatsTexture(2, 1);

    // Main supermarket volume
    const mainBody = new THREE.Mesh(
      new THREE.BoxGeometry(30, 8.8, 30),
      new THREE.MeshStandardMaterial({ map: stuccoTex, color: '#E8E2D6', roughness: 0.82 })
    );
    mainBody.position.set(-39, 4.5, 0);
    mainBody.castShadow = true;
    mainBody.receiveShadow = true;
    mainBody.userData.storeId = 'chedraui-selecto';
    this.pickableMeshes.push(mainBody);
    group.add(mainBody);

    // Left warm champagne-taupe architectural fascia band (matching real photo)
    const champagneBand = new THREE.Mesh(
      new THREE.BoxGeometry(15.5, 4.4, 0.7),
      new THREE.MeshStandardMaterial({ color: '#BEA78B', roughness: 0.55, metalness: 0.18 })
    );
    champagneBand.position.set(-46.5, 6.3, 15.25);
    champagneBand.castShadow = true;
    group.add(champagneBand);

    // Giant rooftop backlit "CHEDRAUI" sign above left fascia
    const roofSignTex = createSignTexture({
      title: 'CHEDRAUI',
      bg: '#16458C',
      fg: '#FFFFFF',
      accent: '#FF981A',
      width: 1024,
      height: 220,
    });
    const roofSignMat = new THREE.MeshStandardMaterial({
      map: roofSignTex,
      emissiveMap: roofSignTex,
      emissive: new THREE.Color('#FFFFFF'),
      emissiveIntensity: 0.25,
      roughness: 0.3,
    });
    this.registerNightEmissive(roofSignMat, 0.2, 1.35);
    const roofSign = new THREE.Mesh(new THREE.BoxGeometry(13.2, 2.3, 0.45), roofSignMat);
    roofSign.position.set(-46.5, 9.9, 15.2);
    roofSign.castShadow = true;
    group.add(roofSign);

    // Dark charcoal monumental portal frame (matching real photo!)
    const charcoalMat = new THREE.MeshStandardMaterial({ color: '#42484F', roughness: 0.62, metalness: 0.15 });
    const portalLeft = new THREE.Mesh(new THREE.BoxGeometry(1.35, 11.4, 2.4), charcoalMat);
    portalLeft.position.set(-39.5, 5.8, 15.8);
    portalLeft.castShadow = true;
    group.add(portalLeft);

    const portalRight = new THREE.Mesh(new THREE.BoxGeometry(1.35, 11.4, 2.4), charcoalMat);
    portalRight.position.set(-28.3, 5.8, 15.8);
    portalRight.castShadow = true;
    group.add(portalRight);

    const portalTop = new THREE.Mesh(new THREE.BoxGeometry(12.55, 1.35, 2.5), charcoalMat);
    portalTop.position.set(-33.9, 11.0, 15.8);
    portalTop.castShadow = true;
    group.add(portalTop);

    const portalMidBeam = new THREE.Mesh(new THREE.BoxGeometry(11.4, 0.8, 2.2), charcoalMat);
    portalMidBeam.position.set(-33.9, 4.4, 15.7);
    group.add(portalMidBeam);

    // Recessed warm terracotta wood slat panel + illuminated "Selecto CHEDRAUI" fascia
    const chedrauiSignTex = createSignTexture({
      title: 'Selecto CHEDRAUI',
      style: 'chedraui',
      width: 1024,
      height: 512,
    });
    const chedrauiSignMat = new THREE.MeshStandardMaterial({
      map: chedrauiSignTex,
      emissiveMap: chedrauiSignTex,
      emissive: new THREE.Color('#FFD9B3'),
      emissiveIntensity: 0.22,
      roughness: 0.5,
    });
    this.registerNightEmissive(chedrauiSignMat, 0.18, 1.25);

    const slatsPanel = new THREE.Mesh(new THREE.BoxGeometry(10.0, 5.7, 0.45), chedrauiSignMat);
    slatsPanel.position.set(-33.9, 7.6, 15.45);
    slatsPanel.userData.storeId = 'chedraui-selecto';
    this.pickableMeshes.push(slatsPanel);
    group.add(slatsPanel);

    // Side terracotta wood slats accent on east flank facing central entrance
    const sideSlats = new THREE.Mesh(
      new THREE.BoxGeometry(0.4, 5.4, 12),
      new THREE.MeshStandardMaterial({ map: woodSlatsTex, roughness: 0.68 })
    );
    sideSlats.position.set(-23.9, 6.6, 7);
    group.add(sideSlats);

    // Iconic Bright Golden-Yellow PICK UP Entrance Archway + Glass Sliding Doors!
    const pickUpYellowMat = new THREE.MeshStandardMaterial({
      color: '#F2C200',
      emissive: '#E0A800',
      emissiveIntensity: 0.12,
      roughness: 0.4,
    });
    this.registerNightEmissive(pickUpYellowMat, 0.1, 0.6);

    const pickUpTop = new THREE.Mesh(new THREE.BoxGeometry(9.8, 0.6, 0.7), pickUpYellowMat);
    pickUpTop.position.set(-33.9, 3.7, 15.2);
    group.add(pickUpTop);

    const pickUpLeft = new THREE.Mesh(new THREE.BoxGeometry(1.1, 3.6, 0.7), pickUpYellowMat);
    pickUpLeft.position.set(-38.2, 2.0, 15.2);
    group.add(pickUpLeft);

    const pickUpGlassTex = createStorefrontWindowTexture('#F2C200');
    const pickUpGlassMat = new THREE.MeshStandardMaterial({
      map: pickUpGlassTex,
      emissiveMap: pickUpGlassTex,
      emissive: new THREE.Color('#FFF2D1'),
      emissiveIntensity: 0.2,
      roughness: 0.15,
      metalness: 0.1,
    });
    this.registerNightEmissive(pickUpGlassMat, 0.16, 1.1);
    const slidingDoors = new THREE.Mesh(new THREE.BoxGeometry(8.1, 3.25, 0.3), pickUpGlassMat);
    slidingDoors.position.set(-33.4, 1.85, 15.05);
    slidingDoors.userData.storeId = 'chedraui-selecto';
    this.pickableMeshes.push(slidingDoors);
    group.add(slidingDoors);

    // Dark slate exterior entrance steps + white accessibility ramp railing
    const slateMat = new THREE.MeshStandardMaterial({ color: '#393E44', roughness: 0.75 });
    for (let i = 0; i < 3; i++) {
      const step = new THREE.Mesh(new THREE.BoxGeometry(12.2, 0.24, 1.1), slateMat);
      step.position.set(-33.9, 0.14 + (2 - i) * 0.2, 16.4 + i * 0.7);
      step.receiveShadow = true;
      group.add(step);
    }

    const railMat = new THREE.MeshStandardMaterial({ color: '#F5F7FA', metalness: 0.4, roughness: 0.35 });
    const rampRail = new THREE.Mesh(new THREE.BoxGeometry(9.6, 0.12, 0.12), railMat);
    rampRail.position.set(-45.5, 1.25, 17.3);
    rampRail.rotation.z = 0.05;
    group.add(rampRail);
    for (let rx = -50; rx <= -41; rx += 2.2) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 1.15, 6), railMat);
      post.position.set(rx, 0.65, 17.3);
      group.add(post);
    }

    // Store highlight collider box
    const hl = this.createHighlightBox(30.4, 9.2, 30.4, [-39, 4.6, 0]);
    this.storeHighlightMesh.set('chedraui-selecto', hl);
    group.add(hl);

    // Add warm entrance light at night
    const pLight = new THREE.PointLight('#FFBE6B', 0, 26, 1.6);
    pLight.position.set(-33.9, 4.0, 17.5);
    this.scene.add(pLight);
    this.nightLights.push(pLight);

    this.groundFloorGroup.add(group);
  }

  /**
   * CENTRAL TWO-STORY GALLERY & OPEN ATRIUM
   * Includes:
   * - Planta Baja travertine atrium floor, circular fountain, Lotería Event Stage, Pórtico Principal curved white canopy, Pórtico Suburbia
   * - Dual escalators/stairs with glass balustrades
   * - Planta Alta mezzanine walkway with black iron railings overlooking the Atrium + Cinépolis Cobalt/Gold Anchor Theater Wing
   * - Removable architectural roof deck + grand glass skylight vault
   */
  private buildCentralMallStructure() {
    const stuccoTex = createStuccoTexture('#F3EFE6', 4, 2);
    const floorTex = createFloorTileTexture(14, 12);
    const wallMat = new THREE.MeshStandardMaterial({ map: stuccoTex, color: '#F5F1E8', roughness: 0.82 });
    const darkTrimMat = new THREE.MeshStandardMaterial({ color: '#272C2F', roughness: 0.48, metalness: 0.28 });
    const warmSandMat = new THREE.MeshStandardMaterial({ color: '#D8C3A5', roughness: 0.72 });

    // ==================== PLANTA BAJA ====================
    // Main interior polished travertine slab
    const pbFloor = new THREE.Mesh(
      new THREE.BoxGeometry(53, 0.28, 44),
      new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.55 })
    );
    pbFloor.position.set(4, 0.16, -5.5);
    pbFloor.receiveShadow = true;
    this.groundFloorGroup.add(pbFloor);

    // Decorative green-and-cantera compass medallion embedded in Atrium floor
    const floorDisc = new THREE.Mesh(
      new THREE.CylinderGeometry(5.6, 5.6, 0.05, 36),
      new THREE.MeshStandardMaterial({ color: '#DFD2BD', roughness: 0.6 })
    );
    floorDisc.position.set(4, 0.31, -2.5);
    floorDisc.receiveShadow = true;
    this.groundFloorGroup.add(floorDisc);

    // Central Mexican Cantera Stone Fountain in the Heart of the Atrium!
    const fountainGroup = new THREE.Group();
    fountainGroup.position.set(4, 0.32, -2.5);

    const basinOuter = new THREE.Mesh(
      new THREE.CylinderGeometry(2.85, 3.05, 0.72, 32),
      new THREE.MeshStandardMaterial({ color: '#D7C4A8', roughness: 0.7 })
    );
    basinOuter.position.y = 0.36;
    basinOuter.castShadow = true;
    basinOuter.receiveShadow = true;
    fountainGroup.add(basinOuter);

    const waterMat = new THREE.MeshStandardMaterial({
      color: '#2FB3B8',
      emissive: '#0B5D63',
      emissiveIntensity: 0.22,
      roughness: 0.12,
      metalness: 0.2,
      transparent: true,
      opacity: 0.88,
    });
    const waterDisk = new THREE.Mesh(new THREE.CylinderGeometry(2.48, 2.48, 0.12, 32), waterMat);
    waterDisk.position.y = 0.62;
    fountainGroup.add(waterDisk);

    // Animated expanding water rings
    for (let r = 0; r < 2; r++) {
      const ring = new THREE.Mesh(
        new THREE.RingGeometry(0.4, 0.55, 28),
        new THREE.MeshBasicMaterial({ color: '#D4FAFF', transparent: true, opacity: 0.7, side: THREE.DoubleSide })
      );
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.71;
      ring.userData.phase = r * Math.PI;
      this.fountainRings.push(ring);
      fountainGroup.add(ring);
    }

    // Tiered stone pedestal & droplets
    const tier1 = new THREE.Mesh(
      new THREE.CylinderGeometry(0.45, 0.62, 1.4, 16),
      new THREE.MeshStandardMaterial({ color: '#CBB696', roughness: 0.68 })
    );
    tier1.position.y = 1.05;
    tier1.castShadow = true;
    fountainGroup.add(tier1);

    const bowl = new THREE.Mesh(
      new THREE.CylinderGeometry(1.15, 0.5, 0.42, 20),
      new THREE.MeshStandardMaterial({ color: '#D7C4A8', roughness: 0.68 })
    );
    bowl.position.y = 1.65;
    bowl.castShadow = true;
    fountainGroup.add(bowl);

    // Spray droplets
    const dropMat = new THREE.MeshBasicMaterial({ color: '#E0FAFF', transparent: true, opacity: 0.8 });
    for (let i = 0; i < 10; i++) {
      const d = new THREE.Mesh(new THREE.SphereGeometry(0.085, 6, 6), dropMat);
      d.userData.angle = (i / 10) * Math.PI * 2;
      d.userData.phase = i * 0.62;
      this.fountainDroplets.push(d);
      fountainGroup.add(d);
    }
    this.groundFloorGroup.add(fountainGroup);

    // Community / Lotería Event Stage (North side of Atrium floor)
    const stageGroup = new THREE.Group();
    stageGroup.position.set(4, 0.3, -9.2);

    const stageDeck = new THREE.Mesh(
      new THREE.BoxGeometry(7.2, 0.42, 3.4),
      new THREE.MeshStandardMaterial({ color: '#7D5A3C', roughness: 0.62 })
    );
    stageDeck.position.y = 0.21;
    stageDeck.castShadow = true;
    stageDeck.receiveShadow = true;
    stageGroup.add(stageDeck);

    const eventBannerTex = createSignTexture({
      title: 'EVENTOS PLAZA MÉXICO',
      subtitle: 'LOTERÍA FAMILIAR · MÚSICA · COMUNIDAD',
      bg: '#16351F',
      fg: '#FFFFFF',
      accent: '#00E626',
      withPlazaEmblem: true,
      width: 1024,
      height: 280,
    });
    const eventBannerMat = new THREE.MeshStandardMaterial({
      map: eventBannerTex,
      emissiveMap: eventBannerTex,
      emissive: new THREE.Color('#FFFFFF'),
      emissiveIntensity: 0.22,
    });
    this.registerNightEmissive(eventBannerMat, 0.16, 0.95);
    const stageBackdrop = new THREE.Mesh(new THREE.BoxGeometry(6.2, 2.2, 0.22), eventBannerMat);
    stageBackdrop.position.set(0, 1.55, -1.4);
    stageBackdrop.castShadow = true;
    stageGroup.add(stageBackdrop);

    // Community seating benches around the Atrium
    const benchPositions: Array<[number, number, number]> = [
      [-2.5, -2.5, Math.PI / 2],
      [10.5, -2.5, Math.PI / 2],
      [4, 2.8, 0],
    ];
    benchPositions.forEach(([bx, bz, rot]) => {
      const bench = new THREE.Mesh(
        new THREE.BoxGeometry(3.0, 0.55, 0.95),
        new THREE.MeshStandardMaterial({ color: '#9C734B', roughness: 0.65 })
      );
      bench.position.set(bx, 0.58, bz);
      bench.rotation.y = rot;
      bench.castShadow = true;
      this.groundFloorGroup.add(bench);
    });
    this.groundFloorGroup.add(stageGroup);

    // Atrium Perimeter Structural Columns (2 stories tall)
    const colPositions: Array<[number, number]> = [
      [-8.5, 6.2],
      [0.0, 6.2],
      [8.0, 6.2],
      [16.5, 6.2],
      [-8.5, -2.5],
      [16.5, -2.5],
      [-8.5, -11.5],
      [0.0, -11.5],
      [8.0, -11.5],
      [16.5, -11.5],
    ];
    colPositions.forEach(([cx, cz]) => {
      const colLower = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.4, 5.0, 14), wallMat);
      colLower.position.set(cx, 2.75, cz);
      colLower.castShadow = true;
      this.groundFloorGroup.add(colLower);

      const colBase = new THREE.Mesh(new THREE.CylinderGeometry(0.44, 0.46, 0.45, 14), darkTrimMat);
      colBase.position.set(cx, 0.5, cz);
      this.groundFloorGroup.add(colBase);

      const colUpper = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.36, 4.8, 14), wallMat);
      colUpper.position.set(cx, 7.75, cz);
      colUpper.castShadow = true;
      this.upperFloorGroup.add(colUpper);
    });

    // Dual Grand Escalators / Stairs connecting Planta Baja <-> Planta Alta
    this.addEscalator(-10.0, -2.5, -1); // West escalator
    this.addEscalator(18.0, -2.5, 1); // East escalator

    // ==================== PÓRTICO PRINCIPAL AV. MÉXICO (SOUTH ENTRANCE) ====================
    const portico = new THREE.Group();
    portico.position.set(4, 0, 16.5);

    // Iconic curved white entrance canopy overhang (seen in real hero photo!)
    const canopyShape = new THREE.Shape();
    canopyShape.moveTo(-7.2, 0);
    canopyShape.quadraticCurveTo(0, 2.8, 7.2, 0);
    canopyShape.lineTo(7.2, -3.2);
    canopyShape.lineTo(-7.2, -3.2);
    canopyShape.closePath();

    const canopyGeo = new THREE.ExtrudeGeometry(canopyShape, { depth: 0.55, bevelEnabled: false });
    canopyGeo.rotateX(Math.PI / 2);
    const canopy = new THREE.Mesh(
      canopyGeo,
      new THREE.MeshStandardMaterial({ color: '#FAF8F3', roughness: 0.48 })
    );
    canopy.position.set(0, 5.4, 2.2);
    canopy.castShadow = true;
    portico.add(canopy);

    // Main green diamond Plaza México horizontal entrance fascia
    const mainSignTex = createSignTexture({
      title: 'Plaza México',
      subtitle: 'LA PLAZA POR TRADICIÓN · AV. MÉXICO #3300',
      bg: '#F7F4EC',
      fg: '#152118',
      accent: '#00AB1A',
      withPlazaEmblem: true,
      width: 1200,
      height: 280,
    });
    const mainSignMat = new THREE.MeshStandardMaterial({
      map: mainSignTex,
      emissiveMap: mainSignTex,
      emissive: new THREE.Color('#FFFFFF'),
      emissiveIntensity: 0.2,
      roughness: 0.35,
    });
    this.registerNightEmissive(mainSignMat, 0.18, 1.2);
    const mainSign = new THREE.Mesh(new THREE.BoxGeometry(11.6, 2.45, 0.55), mainSignMat);
    mainSign.position.set(0, 6.7, 0.9);
    mainSign.castShadow = true;
    portico.add(mainSign);

    // Recessed glowing circular pot lights under Pórtico soffit
    const potMat = new THREE.MeshStandardMaterial({
      color: '#FFF9E8',
      emissive: '#FFE09E',
      emissiveIntensity: 0.6,
    });
    this.registerNightEmissive(potMat, 0.55, 2.6);
    for (let px = -5.2; px <= 5.2; px += 2.08) {
      const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.08, 12), potMat);
      pot.position.set(px, 4.82, 1.3);
      portico.add(pot);
    }

    // Dark charcoal entrance columns & slate steps
    for (const sx of [-5.8, 5.8]) {
      const pCol = new THREE.Mesh(new THREE.BoxGeometry(0.85, 5.0, 0.85), darkTrimMat);
      pCol.position.set(sx, 2.5, 2.1);
      pCol.castShadow = true;
      portico.add(pCol);
    }
    const pSteps = new THREE.Mesh(
      new THREE.BoxGeometry(11.6, 0.28, 2.6),
      new THREE.MeshStandardMaterial({ color: '#393E44', roughness: 0.72 })
    );
    pSteps.position.set(0, 0.14, 1.5);
    pSteps.receiveShadow = true;
    portico.add(pSteps);

    this.groundFloorGroup.add(portico);

    // Entrance night light
    const porticoLight = new THREE.PointLight('#FFE2A8', 0, 28, 1.6);
    porticoLight.position.set(4, 4.4, 18.0);
    this.scene.add(porticoLight);
    this.nightLights.push(porticoLight);

    // ==================== PÓRTICO SUBURBIA (NORTH ENTRANCE) ====================
    const northPortico = new THREE.Group();
    northPortico.position.set(4, 0, -28.0);
    const nArch = new THREE.Mesh(new THREE.BoxGeometry(10.5, 4.8, 1.8), darkTrimMat);
    nArch.position.set(0, 2.4, 0);
    nArch.castShadow = true;
    northPortico.add(nArch);
    const nCutout = new THREE.Mesh(
      new THREE.BoxGeometry(7.2, 3.6, 2.0),
      new THREE.MeshStandardMaterial({ color: '#FFF2D6', emissive: '#FFDF9E', emissiveIntensity: 0.25 })
    );
    nCutout.position.set(0, 1.8, 0);
    northPortico.add(nCutout);

    const northSignTex = createSignTexture({
      title: 'PÓRTICO SUBURBIA',
      subtitle: 'ACCESO NORTE · 9:00 AM – 11:00 PM',
      bg: '#1D2520',
      fg: '#FFFFFF',
      accent: '#00AB1A',
    });
    const northSignMat = new THREE.MeshStandardMaterial({
      map: northSignTex,
      emissiveMap: northSignTex,
      emissive: new THREE.Color('#FFFFFF'),
      emissiveIntensity: 0.2,
    });
    this.registerNightEmissive(northSignMat, 0.18, 1.0);
    const northSign = new THREE.Mesh(new THREE.BoxGeometry(8.8, 1.6, 0.4), northSignMat);
    northSign.position.set(0, 5.4, -0.7);
    northSign.rotation.y = Math.PI;
    northPortico.add(northSign);
    this.groundFloorGroup.add(northPortico);

    // Exterior South Facade Parapet & Architectural Cornice (framing Zona A)
    const southFacadeWest = new THREE.Mesh(new THREE.BoxGeometry(20, 1.6, 1.2), wallMat);
    southFacadeWest.position.set(-12.5, 4.6, 15.8);
    southFacadeWest.castShadow = true;
    this.groundFloorGroup.add(southFacadeWest);

    const southFacadeEast = new THREE.Mesh(new THREE.BoxGeometry(20, 1.6, 1.2), wallMat);
    southFacadeEast.position.set(20.5, 4.6, 15.8);
    southFacadeEast.castShadow = true;
    this.groundFloorGroup.add(southFacadeEast);

    // Subtle warm-sand architectural horizontal ribbon on exterior facade
    const sandRibbonW = new THREE.Mesh(new THREE.BoxGeometry(20.2, 0.45, 1.35), warmSandMat);
    sandRibbonW.position.set(-12.5, 5.45, 15.8);
    this.groundFloorGroup.add(sandRibbonW);

    const sandRibbonE = new THREE.Mesh(new THREE.BoxGeometry(20.2, 0.45, 1.35), warmSandMat);
    sandRibbonE.position.set(20.5, 5.45, 15.8);
    this.groundFloorGroup.add(sandRibbonE);

    // ==================== PLANTA ALTA (MEZZANINE + CINÉPOLIS) ====================
    // Four perimeter mezzanine floor slabs framing the open Central Atrium void (X: -8..+16, Z: -11.5..+6)
    const mezFloorMat = new THREE.MeshStandardMaterial({ map: floorTex, color: '#EFEAE0', roughness: 0.58 });
    const slabThickness = 0.5;
    const slabY = 5.12;

    const addMezzSlab = (x: number, z: number, w: number, d: number) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, slabThickness, d), mezFloorMat);
      m.position.set(x, slabY, z);
      m.castShadow = true;
      m.receiveShadow = true;
      this.upperFloorGroup.add(m);
    };

    addMezzSlab(4, 10.75, 52, 9.5); // South mezzanine (Zona D33 & balcony)
    addMezzSlab(4, -19.5, 52, 16.0); // North mezzanine (Cinépolis & Zona D)
    addMezzSlab(-15.0, -2.75, 14, 17.5); // West mezzanine (Pro Fitness & Steren)
    addMezzSlab(23.0, -2.75, 14, 17.5); // East mezzanine (Zona D East)

    // Iconic Black Iron Mezzanine Railings overlooking the Central Atrium (from real Eventos photo!)
    const railIronMat = new THREE.MeshStandardMaterial({ color: '#1E2225', metalness: 0.7, roughness: 0.35 });
    const railGlassMat = new THREE.MeshStandardMaterial({
      color: '#CFE8F5',
      transparent: true,
      opacity: 0.25,
      roughness: 0.1,
    });
    const addRailingRun = (x1: number, z1: number, x2: number, z2: number) => {
      const len = Math.hypot(x2 - x1, z2 - z1);
      const midX = (x1 + x2) / 2;
      const midZ = (z1 + z2) / 2;
      const angle = Math.atan2(x2 - x1, z2 - z1);

      const g = new THREE.Group();
      g.position.set(midX, slabY + 0.25, midZ);
      g.rotation.y = angle;

      const topBar = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.1, len), railIronMat);
      topBar.position.y = 1.05;
      g.add(topBar);

      const midBar = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.06, len), railIronMat);
      midBar.position.y = 0.55;
      g.add(midBar);

      const glassPanel = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.95, len), railGlassMat);
      glassPanel.position.y = 0.52;
      g.add(glassPanel);

      const posts = Math.max(2, Math.round(len / 2.8));
      for (let i = 0; i <= posts; i++) {
        const pz = -len / 2 + (i / posts) * len;
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.1, 1.08, 0.1), railIronMat);
        post.position.set(0, 0.54, pz);
        g.add(post);
      }
      this.upperFloorGroup.add(g);
    };

    // Atrium void edge railings
    addRailingRun(-8.0, 6.0, 16.0, 6.0);
    addRailingRun(-8.0, -11.5, 16.0, -11.5);
    addRailingRun(-8.0, -11.5, -8.0, 6.0);
    addRailingRun(16.0, -11.5, 16.0, 6.0);

    // Exterior upper perimeter walls (low parapet + windows facing Av. México)
    const upperSouthWall = new THREE.Mesh(new THREE.BoxGeometry(52, 4.4, 0.6), wallMat);
    upperSouthWall.position.set(4, 7.6, 15.3);
    upperSouthWall.castShadow = true;
    this.upperFloorGroup.add(upperSouthWall);

    // Glazed gallery windows punched along upper Av. México elevation
    const upperGlassTex = createStorefrontWindowTexture('#00AB1A');
    const upperGlassMat = new THREE.MeshStandardMaterial({
      map: upperGlassTex,
      emissiveMap: upperGlassTex,
      emissive: new THREE.Color('#FFEAC2'),
      emissiveIntensity: 0.18,
      roughness: 0.18,
    });
    this.registerNightEmissive(upperGlassMat, 0.14, 1.1);
    for (const gx of [-15, -7, 15, 23]) {
      const win = new THREE.Mesh(new THREE.BoxGeometry(6.2, 2.5, 0.72), upperGlassMat);
      win.position.set(gx, 7.5, 15.32);
      this.upperFloorGroup.add(win);
    }

    // ==================== GALERÍA NORTE PLANTA ALTA (ZONA D) ====================
    // Since Cinépolis is accurately in the Subterranean level, Planta Alta North forms a balanced stucco gallery!
    const northUpperWall = new THREE.Mesh(new THREE.BoxGeometry(52, 4.4, 0.6), wallMat);
    northUpperWall.position.set(4, 7.6, -27.2);
    northUpperWall.castShadow = true;
    this.upperFloorGroup.add(northUpperWall);

    // Atrium Warm Interior Point Light (makes glass skylight glow warmly at dusk/night!)
    const atriumLight = new THREE.PointLight('#FFDFAA', 0, 38, 1.4);
    atriumLight.position.set(4, 8.8, -2.5);
    this.scene.add(atriumLight);
    this.nightLights.push(atriumLight);

    // ==================== ARCHITECTURAL ROOF & GRAND SKYLIGHT VAULT ====================
    const roofDeckMat = new THREE.MeshStandardMaterial({ color: '#EAE5DA', roughness: 0.85 });
    const roofY = 10.15;

    const addRoofSection = (x: number, z: number, w: number, d: number) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, 0.55, d), roofDeckMat);
      m.position.set(x, roofY, z);
      m.castShadow = true;
      m.receiveShadow = true;
      this.roofGroup.add(m);
    };

    addRoofSection(4, 11.2, 53, 10.0); // South roof
    addRoofSection(4, -20.0, 53, 15.6); // Full balanced North roof (Cinépolis is underground!)
    addRoofSection(-15.5, -2.75, 14.2, 18.2); // West roof
    addRoofSection(23.5, -2.75, 14.2, 18.2); // East roof

    // Parapet trim around roof edge
    const parapet = new THREE.Mesh(new THREE.BoxGeometry(53.4, 0.9, 0.6), wallMat);
    parapet.position.set(4, roofY + 0.55, 15.9);
    this.roofGroup.add(parapet);

    // Grand Translucent Glass Skylight Pyramid/Vault over Central Atrium
    const skylightGlassMat = new THREE.MeshPhysicalMaterial({
      color: '#CBE6F5',
      roughness: 0.12,
      metalness: 0.08,
      transmission: 0.55,
      transparent: true,
      opacity: 0.52,
    });
    const skylightFrameMat = new THREE.MeshStandardMaterial({ color: '#2F363B', metalness: 0.6, roughness: 0.35 });

    // Pitched skylight panels (4-sided hip glass atrium roof)
    const skylightGroup = new THREE.Group();
    skylightGroup.position.set(4, roofY + 0.25, -2.75);

    const skFrame = new THREE.Mesh(new THREE.BoxGeometry(25.2, 0.45, 18.8), skylightFrameMat);
    skylightGroup.add(skFrame);

    // Center vaulted glass canopy
    const vaultGeo = new THREE.CylinderGeometry(8.6, 8.6, 24.4, 18, 1, true, 0, Math.PI);
    vaultGeo.rotateZ(Math.PI / 2);
    vaultGeo.scale(1, 0.38, 1.05);
    const vaultMesh = new THREE.Mesh(vaultGeo, skylightGlassMat);
    vaultMesh.position.y = 0.2;
    skylightGroup.add(vaultMesh);

    // Steel structural skylight ribs
    for (let rx = -11; rx <= 11; rx += 4.4) {
      const rib = new THREE.Mesh(
        new THREE.TorusGeometry(8.6, 0.14, 8, 22, Math.PI),
        skylightFrameMat
      );
      rib.rotation.y = Math.PI / 2;
      rib.scale.set(1.05, 0.38, 1);
      rib.position.set(rx, 0.2, 0);
      skylightGroup.add(rib);
    }
    this.roofGroup.add(skylightGroup);

    // Sleek rooftop solar panel array on East/South roof (modern eco upgrade!)
    const solarMat = new THREE.MeshStandardMaterial({ color: '#1B365D', metalness: 0.55, roughness: 0.25 });
    for (let sx = 12; sx <= 26; sx += 4.5) {
      const panel = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.14, 2.2), solarMat);
      panel.position.set(sx, roofY + 0.65, 10.5);
      panel.rotation.x = 0.22;
      this.roofGroup.add(panel);
    }
  }

  private addEscalator(x: number, z: number, sideDir: -1 | 1) {
    const g = new THREE.Group();
    g.position.set(x, 0.3, z);

    const metalMat = new THREE.MeshStandardMaterial({ color: '#565E66', metalness: 0.6, roughness: 0.38 });
    const glassMat = new THREE.MeshStandardMaterial({
      color: '#AED8F0',
      transparent: true,
      opacity: 0.35,
      roughness: 0.1,
    });

    const rampLen = 7.4;
    const rampAngle = Math.atan2(5.0, 5.2);

    const chassis = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.45, rampLen), metalMat);
    chassis.position.set(0, 2.5, 0);
    chassis.rotation.x = rampAngle;
    chassis.castShadow = true;
    g.add(chassis);

    // Glass side balustrades
    for (const bx of [-0.92, 0.92]) {
      const bal = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.05, rampLen), glassMat);
      bal.position.set(bx, 3.1, 0);
      bal.rotation.x = rampAngle;
      g.add(bal);

      const rail = new THREE.Mesh(
        new THREE.BoxGeometry(0.12, 0.1, rampLen + 0.3),
        new THREE.MeshStandardMaterial({ color: '#1C2024', roughness: 0.3 })
      );
      rail.position.set(bx, 3.65, 0);
      rail.rotation.x = rampAngle;
      g.add(rail);
    }

    // Rotate so stairs ascend outward toward the mezzanine edge
    g.rotation.y = sideDir === -1 ? -Math.PI / 2 : Math.PI / 2;
    this.groundFloorGroup.add(g);
  }

  /**
   * EAST ANCHOR — Hogar China / Minutomi (Local G) + Paseo Gastronómico (G-1 a G-10)
   * Faithfully models the real Hogar China photo:
   * - Clean ivory-cream stucco volume with deep angled portico
   * - 3 floating circular illuminated medallions across the upper parapet
   * - Grid of recessed circular soffit lights
   * - Sunny open-air Paseo Gastronómico veranda with bistro umbrellas & warm string lights
   */
  private buildHogarChinaAndGastronomyWing() {
    const group = new THREE.Group();
    const ivoryStucco = createStuccoTexture('#F2EFE6', 3, 2);
    const ivoryMat = new THREE.MeshStandardMaterial({ map: ivoryStucco, color: '#F3F0E7', roughness: 0.8 });

    // Hogar China main building (North-East Anchor)
    const hogarBody = new THREE.Mesh(new THREE.BoxGeometry(18.5, 7.6, 20.5), ivoryMat);
    hogarBody.position.set(43.5, 3.9, -9.5);
    hogarBody.castShadow = true;
    hogarBody.receiveShadow = true;
    hogarBody.userData.storeId = 'hogar-china';
    this.pickableMeshes.push(hogarBody);
    group.add(hogarBody);

    // Deep splayed portico flanking walls (facing West/South-West toward walkway)
    const porticoParapet = new THREE.Mesh(new THREE.BoxGeometry(2.4, 2.2, 16.5), ivoryMat);
    porticoParapet.position.set(33.5, 6.6, -9.5);
    porticoParapet.castShadow = true;
    group.add(porticoParapet);

    // 3 Iconic Circular Backlit Medallions mounted on upper fascia (exact match to real photo!)
    const medKinds: Array<'home' | 'audio' | 'decor'> = ['home', 'audio', 'decor'];
    medKinds.forEach((kind, i) => {
      const mTex = createMedallionTexture(kind);
      const mMat = new THREE.MeshStandardMaterial({
        map: mTex,
        emissiveMap: mTex,
        emissive: new THREE.Color('#FFF8EA'),
        emissiveIntensity: 0.25,
        roughness: 0.3,
      });
      this.registerNightEmissive(mMat, 0.2, 1.35);

      const med = new THREE.Mesh(
        new THREE.CylinderGeometry(1.05, 1.05, 0.28, 28),
        [new THREE.MeshStandardMaterial({ color: '#2B2F34' }), mMat, mMat]
      );
      med.rotation.z = Math.PI / 2;
      med.position.set(32.2, 6.65, -14.2 + i * 4.7);
      med.castShadow = true;
      group.add(med);
    });

    // Hogar China / Minutomi entrance sign & glass doors
    const hogarSignTex = createSignTexture({
      title: 'HOGAR CHINA',
      style: 'hogar',
      width: 1024,
      height: 512,
    });
    const hogarSignMat = new THREE.MeshStandardMaterial({
      map: hogarSignTex,
      emissiveMap: hogarSignTex,
      emissive: new THREE.Color('#FFFFFF'),
      emissiveIntensity: 0.16,
    });
    this.registerNightEmissive(hogarSignMat, 0.14, 1.0);
    const hogarSign = new THREE.Mesh(new THREE.BoxGeometry(0.3, 3.2, 7.6), hogarSignMat);
    hogarSign.position.set(34.15, 4.7, -9.5);
    hogarSign.userData.storeId = 'hogar-china';
    this.pickableMeshes.push(hogarSign);
    group.add(hogarSign);

    const hogarGlassTex = createStorefrontWindowTexture('#BA1D24');
    const hogarDoor = new THREE.Mesh(
      new THREE.BoxGeometry(0.25, 2.9, 6.8),
      new THREE.MeshStandardMaterial({ map: hogarGlassTex, roughness: 0.2 })
    );
    hogarDoor.position.set(34.15, 1.6, -9.5);
    hogarDoor.userData.storeId = 'hogar-china';
    this.pickableMeshes.push(hogarDoor);
    group.add(hogarDoor);

    // Highlight box for Hogar China
    const hHl = this.createHighlightBox(19.0, 8.0, 21.0, [43.5, 4.0, -9.5]);
    this.storeHighlightMesh.set('hogar-china', hHl);
    group.add(hHl);

    // ======================== PASEO GASTRONÓMICO (ZONA G-1 a G-10) ========================
    const foodSlab = new THREE.Mesh(
      new THREE.BoxGeometry(19.5, 0.3, 15.0),
      new THREE.MeshStandardMaterial({ color: '#E3D5BF', roughness: 0.72 })
    );
    foodSlab.position.set(42.5, 0.18, 7.6);
    foodSlab.receiveShadow = true;
    group.add(foodSlab);

    // Architectural wooden pergola framing the sunny dining terrace
    const woodMat = new THREE.MeshStandardMaterial({ color: '#7D4F30', roughness: 0.65 });
    for (const px of [34.2, 42.5, 50.8]) {
      for (const pz of [1.8, 13.4]) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.32, 4.1, 0.32), woodMat);
        post.position.set(px, 2.25, pz);
        post.castShadow = true;
        group.add(post);
      }
    }
    for (let bx = 34.2; bx <= 50.8; bx += 2.05) {
      const beam = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.24, 12.2), woodMat);
      beam.position.set(bx, 4.35, 7.6);
      beam.castShadow = true;
      group.add(beam);
    }

    // "PASEO GASTRONÓMICO" architectural banner facing Av. México
    const gastroSignTex = createSignTexture({
      title: 'PASEO GASTRONÓMICO',
      subtitle: 'CAFÉ · CREPAS · ANTOJITOS · COCINA ITALIANA',
      bg: '#232825',
      fg: '#F7F1E4',
      accent: '#E86A1F',
    });
    const gastroSignMat = new THREE.MeshStandardMaterial({
      map: gastroSignTex,
      emissiveMap: gastroSignTex,
      emissive: new THREE.Color('#FFE0B8'),
      emissiveIntensity: 0.22,
    });
    this.registerNightEmissive(gastroSignMat, 0.18, 1.25);
    const gastroSign = new THREE.Mesh(new THREE.BoxGeometry(11.4, 1.5, 0.35), gastroSignMat);
    gastroSign.position.set(42.5, 4.9, 14.0);
    group.add(gastroSign);

    // Bistro tables & sand/emerald dining umbrellas along the terrace
    const umbrellaColors = ['#008A16', '#D8B78E', '#C95A36', '#008A16'];
    const tableCoords: Array<[number, number]> = [
      [35.2, 7.3],
      [39.8, 7.3],
      [44.4, 7.3],
      [48.8, 7.3],
    ];
    tableCoords.forEach(([tx, tz], i) => {
      const pole = new THREE.Mesh(
        new THREE.CylinderGeometry(0.06, 0.06, 2.5, 8),
        new THREE.MeshStandardMaterial({ color: '#33383C' })
      );
      pole.position.set(tx, 1.45, tz);
      group.add(pole);

      const table = new THREE.Mesh(
        new THREE.CylinderGeometry(0.72, 0.72, 0.1, 14),
        new THREE.MeshStandardMaterial({ color: '#F5F1E8' })
      );
      table.position.set(tx, 1.05, tz);
      group.add(table);

      const canopy = new THREE.Mesh(
        new THREE.ConeGeometry(1.45, 0.55, 10),
        new THREE.MeshStandardMaterial({ color: umbrellaColors[i % umbrellaColors.length], roughness: 0.72 })
      );
      canopy.position.set(tx, 2.75, tz);
      canopy.castShadow = true;
      group.add(canopy);
    });

    const gastroLight = new THREE.PointLight('#FFC97A', 0, 26, 1.6);
    gastroLight.position.set(42.5, 3.8, 7.6);
    this.scene.add(gastroLight);
    this.nightLights.push(gastroLight);

    this.groundFloorGroup.add(group);
  }

  /**
   * SOUTH-EAST CORNER — Pabellón Carl's Jr. (Local H) on Av. México
   */
  private buildCarlsJrPavilion() {
    const group = new THREE.Group();
    group.position.set(45, 0.14, 27);

    const bodyMat = new THREE.MeshStandardMaterial({ color: '#27292C', roughness: 0.65 });
    const brickMat = new THREE.MeshStandardMaterial({ color: '#8A3B28', roughness: 0.85 });
    const redMat = new THREE.MeshStandardMaterial({
      color: '#D9261C',
      emissive: '#B5170E',
      emissiveIntensity: 0.25,
    });
    this.registerNightEmissive(redMat, 0.2, 1.3);

    // Main pavilion box
    const main = new THREE.Mesh(new THREE.BoxGeometry(11.6, 4.4, 8.6), bodyMat);
    main.position.y = 2.2;
    main.castShadow = true;
    main.receiveShadow = true;
    main.userData.storeId = 'carls-jr';
    this.pickableMeshes.push(main);
    group.add(main);

    // Warm brick corner accent tower
    const tower = new THREE.Mesh(new THREE.BoxGeometry(3.6, 5.6, 4.2), brickMat);
    tower.position.set(-4.1, 2.8, 2.3);
    tower.castShadow = true;
    tower.userData.storeId = 'carls-jr';
    this.pickableMeshes.push(tower);
    group.add(tower);

    // Glowing red fascia band
    const band = new THREE.Mesh(new THREE.BoxGeometry(12.0, 0.45, 9.0), redMat);
    band.position.y = 4.25;
    group.add(band);

    // Carl's Jr. illuminated sign facing Av. México
    const carlsTex = createSignTexture({ title: "Carl's Jr.", style: 'carls', width: 1024, height: 280 });
    const carlsMat = new THREE.MeshStandardMaterial({
      map: carlsTex,
      emissiveMap: carlsTex,
      emissive: new THREE.Color('#FFFFFF'),
      emissiveIntensity: 0.3,
    });
    this.registerNightEmissive(carlsMat, 0.24, 1.45);
    const signSouth = new THREE.Mesh(new THREE.BoxGeometry(7.2, 1.9, 0.35), carlsMat);
    signSouth.position.set(1.2, 4.9, 4.42);
    signSouth.userData.storeId = 'carls-jr';
    this.pickableMeshes.push(signSouth);
    group.add(signSouth);

    // Glass front dining windows
    const glassTex = createStorefrontWindowTexture('#FFC61A');
    const glassMat = new THREE.MeshStandardMaterial({
      map: glassTex,
      emissiveMap: glassTex,
      emissive: new THREE.Color('#FFEAC0'),
      emissiveIntensity: 0.25,
    });
    this.registerNightEmissive(glassMat, 0.2, 1.25);
    const frontWin = new THREE.Mesh(new THREE.BoxGeometry(7.0, 2.6, 0.3), glassMat);
    frontWin.position.set(1.2, 1.5, 4.35);
    group.add(frontWin);

    // Highlight box
    const hl = this.createHighlightBox(12.4, 5.8, 9.4, [0, 2.9, 0]);
    this.storeHighlightMesh.set('carls-jr', hl);
    group.add(hl);

    const light = new THREE.PointLight('#FFB347', 0, 22, 1.6);
    light.position.set(45, 4.5, 33);
    this.scene.add(light);
    this.nightLights.push(light);

    this.groundFloorGroup.add(group);
  }

  /**
   * Generates clickable 3D storefront bays for every store in our 109-store dataset!
   * Anchors already built above are skipped (they already have bespoke hero architecture).
   */
  private buildAllStoreUnits() {
    const customHeroIds = new Set(['chedraui-selecto', 'hogar-china', 'cinepolis', 'carls-jr']);
    const windowTexCache = new Map<string, THREE.CanvasTexture>();
    const bayWallMat = new THREE.MeshStandardMaterial({ color: '#F2EEE4', roughness: 0.78 });

    // Featured storefront custom signs
    const customSigns: Record<string, SignOptionsOverride> = {
      'farmacias-guadalajara': { title: 'Farmacias Guadalajara', style: 'farmacia' },
      marti: { title: 'MARTÍ', subtitle: 'DEPORTES · LOCAL A-15', bg: '#0A5E5A', fg: '#FFFFFF', accent: '#38BDF8' },
      zaragoza: { title: 'ZARAGOZA', subtitle: 'MODA & MARCAS · A-7', bg: '#1F1E24', fg: '#F5EDE0', accent: '#D8B78E' },
      'mas-vision': { title: '+VISIÓN', subtitle: 'ÓPTICA · LOCAL A-4', bg: '#0B5394', fg: '#FFFFFF', accent: '#38BDF8' },
      'banco-actinver': { title: 'ACTINVER', subtitle: 'BANCA PATRIMONIAL · A-5', bg: '#122640', fg: '#FFFFFF', accent: '#C8A252' },
      'librerias-gonvill': { title: 'GONVILL', subtitle: 'LIBRERÍAS · A-24', bg: '#1E3A8A', fg: '#FFFFFF', accent: '#F59E0B' },
      'steren-shop': { title: 'STEREN', subtitle: 'ELECTRÓNICA · D-3', bg: '#0D47A1', fg: '#FFFFFF', accent: '#60A5FA' },
      'pro-fitness-gym': { title: 'PRO FITNESS', subtitle: 'GYM · LOCAL D-1', bg: '#18181B', fg: '#FFFFFF', accent: '#22C55E' },
    };

    STORES.forEach((store) => {
      if (customHeroIds.has(store.id)) return;

      const catMeta = CATEGORY_MAP[store.category];
      let winTex = windowTexCache.get(store.category);
      if (!winTex) {
        winTex = createStorefrontWindowTexture(catMeta.color);
        windowTexCache.set(store.category, winTex);
      }

      const [sx, sy, sz] = store.size ?? [3.0, 3.6, 3.2];
      const [px, py, pz] = store.position;
      const baseElevation = store.floor === 1 ? 5.38 : 0.3;

      const unitGroup = new THREE.Group();
      unitGroup.position.set(px, baseElevation, pz);

      const glassMat = new THREE.MeshStandardMaterial({
        map: winTex,
        emissiveMap: winTex,
        emissive: new THREE.Color('#FFF0CF'),
        emissiveIntensity: 0.16,
        roughness: 0.22,
      });
      this.registerNightEmissive(glassMat, 0.14, 0.95);

      const box = new THREE.Mesh(
        new THREE.BoxGeometry(sx, sy, sz),
        [glassMat, glassMat, bayWallMat, bayWallMat, glassMat, glassMat]
      );
      box.position.y = sy / 2;
      box.castShadow = true;
      box.receiveShadow = true;
      box.userData.storeId = store.id;
      this.pickableMeshes.push(box);
      unitGroup.add(box);

      // Sleek architectural cutaway ceiling slab + thin category accent collar (not a neon block!)
      const roofCapMat = new THREE.MeshStandardMaterial({
        color: '#EAE3D6',
        roughness: 0.78,
      });
      const roofCap = new THREE.Mesh(new THREE.BoxGeometry(sx + 0.08, 0.2, sz + 0.08), roofCapMat);
      roofCap.position.y = sy + 0.14;
      roofCap.receiveShadow = true;
      roofCap.userData.storeId = store.id;
      this.pickableMeshes.push(roofCap);
      unitGroup.add(roofCap);

      // Subtle architectural parapet frame around cutaway roof cap
      const collarMat = new THREE.MeshStandardMaterial({
        color: catMeta.color,
        emissive: catMeta.color,
        emissiveIntensity: 0.12,
        roughness: 0.4,
      });
      this.registerNightEmissive(collarMat, 0.1, 0.75);
      const frontTrim = new THREE.Mesh(new THREE.BoxGeometry(sx + 0.16, 0.24, 0.18), collarMat);
      frontTrim.position.set(0, sy + 0.02, sz / 2 + 0.02);
      unitGroup.add(frontTrim);
      const backTrim = new THREE.Mesh(new THREE.BoxGeometry(sx + 0.16, 0.24, 0.18), collarMat);
      backTrim.position.set(0, sy + 0.02, -sz / 2 - 0.02);
      unitGroup.add(backTrim);

      // Custom illuminated sign for hero front-row brands
      const signCfg = customSigns[store.id];
      if (signCfg) {
        const sTex = createSignTexture({
          ...signCfg,
          width: 768,
          height: 220,
        });
        const sMat = new THREE.MeshStandardMaterial({
          map: sTex,
          emissiveMap: sTex,
          emissive: new THREE.Color('#FFFFFF'),
          emissiveIntensity: 0.25,
        });
        this.registerNightEmissive(sMat, 0.2, 1.35);
        const signBoard = new THREE.Mesh(new THREE.BoxGeometry(sx + 0.1, 1.15, 0.26), sMat);
        signBoard.position.set(0, sy + 0.72, sz / 2 + 0.14);
        signBoard.userData.storeId = store.id;
        this.pickableMeshes.push(signBoard);
        unitGroup.add(signBoard);
      }

      // Highlight outline box (toggled on hover / select / category filter)
      const hl = this.createHighlightBox(sx + 0.4, sy + 0.6, sz + 0.4, [0, sy / 2 + 0.1, 0]);
      this.storeHighlightMesh.set(store.id, hl);
      unitGroup.add(hl);

      if (store.floor === 1) {
        this.upperFloorGroup.add(unitGroup);
      } else {
        this.groundFloorGroup.add(unitGroup);
      }
    });
  }

  private createHighlightBox(w: number, h: number, d: number, pos: [number, number, number]): THREE.Mesh {
    const geo = new THREE.BoxGeometry(w, h, d);
    const mat = new THREE.MeshBasicMaterial({
      color: '#00E626',
      transparent: true,
      opacity: 0.22,
      wireframe: false,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(pos[0], pos[1], pos[2]);
    mesh.visible = false;
    return mesh;
  }

  /**
   * Guadalajara Iconic Foliage:
   * - Blooming Purple Jacaranda Trees (iconic Guadalajara spring blossom!)
   * - Lush Green Laurel/Tabachín Trees
   * - Royal Palms along Av. México and plaza terraces
   */
  private buildLandscapingAndFoliage() {
    const jacarandaPositions: Array<[number, number, number]> = [
      [-56, 0, 38],
      [-26, 0, 38],
      [22, 0, 38],
      [58, 0, 38],
      [-24, 0, 48.1],
      [18, 0, 48.1],
      [56, 0, 12],
      [-58, 0, -10],
    ];
    jacarandaPositions.forEach(([x, y, z], i) => {
      const tree = this.createTree('jacaranda', 1.0 + (i % 3) * 0.14);
      tree.position.set(x, y, z);
      this.scene.add(tree);
      this.treesToSway.push({ obj: tree, phase: i * 1.1, amp: 0.015 });
    });

    const greenTreePositions: Array<[number, number, number]> = [
      [-42, 0, 38],
      [-4, 0, 38],
      [34, 0, 38],
      [-46, 0, 48.1],
      [-2, 0, 48.1],
      [42, 0, 48.1],
      [57, 0, -8],
      [57, 0, -24],
      [-58, 0, 12],
      [-22, 0, -34],
      [26, 0, -34],
    ];
    greenTreePositions.forEach(([x, y, z], i) => {
      const tree = this.createTree('green', 0.95 + (i % 4) * 0.12);
      tree.position.set(x, y, z);
      this.scene.add(tree);
      this.treesToSway.push({ obj: tree, phase: i * 0.8 + 2.0, amp: 0.014 });
    });

    // Royal Palms framing Pórtico Principal, Chedraui & Paseo Gastronómico
    const palmPositions: Array<[number, number]> = [
      [-6.5, 19.2],
      [14.5, 19.2],
      [-22.5, 18.8],
      [32.5, 16.5],
      [52.5, 16.5],
      [36.5, 29.0],
    ];
    palmPositions.forEach(([px, pz], i) => {
      const palm = this.createPalmTree(1.0 + (i % 2) * 0.15);
      palm.position.set(px, 0.14, pz);
      this.scene.add(palm);
      this.treesToSway.push({ obj: palm, phase: i * 1.3, amp: 0.024 });
    });

    // Interior potted Atrium planters (Planta Baja)
    const potCoords: Array<[number, number]> = [
      [-5.5, 2.5],
      [13.5, 2.5],
      [-5.5, -7.5],
      [13.5, -7.5],
    ];
    potCoords.forEach(([px, pz]) => {
      const planter = new THREE.Group();
      planter.position.set(px, 0.3, pz);
      const pot = new THREE.Mesh(
        new THREE.CylinderGeometry(0.68, 0.55, 0.85, 12),
        new THREE.MeshStandardMaterial({ color: '#D8C3A5', roughness: 0.72 })
      );
      pot.position.y = 0.42;
      planter.add(pot);
      const foliage = new THREE.Mesh(
        new THREE.DodecahedronGeometry(0.95, 1),
        new THREE.MeshStandardMaterial({ color: '#2F8B43', roughness: 0.85 })
      );
      foliage.position.y = 1.45;
      foliage.scale.set(1, 1.35, 1);
      foliage.castShadow = true;
      planter.add(foliage);
      this.groundFloorGroup.add(planter);
    });
  }

  private createTree(kind: 'jacaranda' | 'green', scale: number): THREE.Group {
    const g = new THREE.Group();
    const trunk = new THREE.Mesh(
      new THREE.CylinderGeometry(0.24, 0.38, 3.0, 8),
      new THREE.MeshStandardMaterial({ color: '#5D4634', roughness: 0.92 })
    );
    trunk.position.y = 1.5;
    trunk.castShadow = true;
    g.add(trunk);

    const palette =
      kind === 'jacaranda'
        ? ['#8B6BC8', '#9D7CE0', '#7959B8']
        : ['#2E7D3B', '#3E9149', '#256B31'];

    const puffs: Array<[number, number, number, number]> = [
      [0, 4.1, 0, 1.85],
      [1.1, 3.6, 0.7, 1.35],
      [-1.0, 3.7, -0.6, 1.4],
      [0.3, 3.5, -1.0, 1.25],
      [-0.6, 4.6, 0.5, 1.2],
    ];
    puffs.forEach(([x, y, z, r], i) => {
      const m = new THREE.Mesh(
        new THREE.DodecahedronGeometry(r, 1),
        new THREE.MeshStandardMaterial({ color: palette[i % palette.length], roughness: 0.85 })
      );
      m.position.set(x, y, z);
      m.castShadow = true;
      g.add(m);
    });

    g.scale.setScalar(scale);
    return g;
  }

  private createPalmTree(scale: number): THREE.Group {
    const g = new THREE.Group();
    const trunk = new THREE.Mesh(
      new THREE.CylinderGeometry(0.16, 0.28, 6.2, 8),
      new THREE.MeshStandardMaterial({ color: '#8A7968', roughness: 0.9 })
    );
    trunk.position.y = 3.1;
    trunk.castShadow = true;
    g.add(trunk);

    const frondMat = new THREE.MeshStandardMaterial({ color: '#398A3E', roughness: 0.75, side: THREE.DoubleSide });
    for (let i = 0; i < 7; i++) {
      const angle = (i / 7) * Math.PI * 2;
      const frond = new THREE.Mesh(new THREE.ConeGeometry(0.55, 2.7, 5), frondMat);
      frond.position.set(Math.cos(angle) * 1.15, 6.1, Math.sin(angle) * 1.15);
      frond.rotation.z = -Math.cos(angle) * 1.05;
      frond.rotation.x = Math.sin(angle) * 1.05;
      frond.castShadow = true;
      g.add(frond);
    }

    g.scale.setScalar(scale);
    return g;
  }

  private createStylizedCar(colorHex: string, hasLights: boolean): THREE.Group {
    const g = new THREE.Group();
    const body = new THREE.Mesh(
      new THREE.BoxGeometry(1.75, 0.72, 3.85),
      new THREE.MeshStandardMaterial({ color: colorHex, metalness: 0.4, roughness: 0.35 })
    );
    body.position.y = 0.56;
    body.castShadow = true;
    g.add(body);

    const cabin = new THREE.Mesh(
      new THREE.BoxGeometry(1.48, 0.56, 2.0),
      new THREE.MeshStandardMaterial({ color: '#1F2933', metalness: 0.65, roughness: 0.18 })
    );
    cabin.position.set(0, 1.12, -0.15);
    cabin.castShadow = true;
    g.add(cabin);

    const wheelMat = new THREE.MeshStandardMaterial({ color: '#1A1C1E', roughness: 0.8 });
    for (const wx of [-0.85, 0.85]) {
      for (const wz of [-1.15, 1.15]) {
        const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.24, 10), wheelMat);
        wheel.rotation.z = Math.PI / 2;
        wheel.position.set(wx, 0.32, wz);
        g.add(wheel);
      }
    }

    if (hasLights) {
      const headMat = new THREE.MeshStandardMaterial({
        color: '#FFF9D6',
        emissive: '#FFE8A3',
        emissiveIntensity: 0.2,
      });
      const tailMat = new THREE.MeshStandardMaterial({
        color: '#FF3333',
        emissive: '#FF1F1F',
        emissiveIntensity: 0.3,
      });
      this.registerNightEmissive(headMat, 0.15, 3.0);
      this.registerNightEmissive(tailMat, 0.2, 2.6);

      for (const lx of [-0.55, 0.55]) {
        const hl = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.16, 0.08), headMat);
        hl.position.set(lx, 0.58, 1.94);
        g.add(hl);
        const tl = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.16, 0.08), tailMat);
        tl.position.set(lx, 0.58, -1.94);
        g.add(tl);
      }
    }
    return g;
  }

  /**
   * Stylized architectural shoppers strolling through the plaza + Pet Friendly dogs!
   */
  private buildAmbientWalkersAndPets() {
    const shirtColors = ['#00AB1A', '#D9483B', '#2563EB', '#F59E0B', '#9333EA', '#0D9488', '#334155', '#E11D48'];

    const loops: Array<{ pts: [number, number, number][]; count: number; pet?: boolean }> = [
      // Atrium circular promenade (Planta Baja)
      {
        pts: [
          [-4.5, 0.3, 4.5],
          [12.5, 0.3, 4.5],
          [12.5, 0.3, -7.2],
          [-4.5, 0.3, -7.2],
        ],
        count: 8,
        pet: true,
      },
      // South exterior promenade (Av. México frontage)
      {
        pts: [
          [-34, 0.18, 18.8],
          [4, 0.18, 18.8],
          [38, 0.18, 18.8],
          [38, 0.18, 17.2],
          [-34, 0.18, 17.2],
        ],
        count: 9,
        pet: true,
      },
      // Paseo Gastronómico East walkway
      {
        pts: [
          [34.5, 0.3, 13],
          [34.5, 0.3, -10],
          [32.5, 0.3, -10],
          [32.5, 0.3, 13],
        ],
        count: 5,
        pet: true,
      },
      // Upper Mezzanine loop (Planta Alta)
      {
        pts: [
          [-10.5, 5.4, 7.5],
          [19.5, 5.4, 7.5],
          [19.5, 5.4, -13.5],
          [-10.5, 5.4, -13.5],
        ],
        count: 7,
      },
      // Subterranean Cinépolis Foyer moviegoers (Nivel Sótano)
      {
        pts: [
          [-12, -5.25, -12.5],
          [8, -5.25, -12.5],
          [8, -5.25, -18.5],
          [-12, -5.25, -18.5],
        ],
        count: 6,
      },
    ];

    let walkerIdx = 0;
    loops.forEach((loop) => {
      const vecPts = loop.pts.map(([x, y, z]) => new THREE.Vector3(x, y, z));
      for (let i = 0; i < loop.count; i++) {
        const withDog = Boolean(loop.pet && i % 3 === 0);
        const { group, leftLeg, rightLeg, dogTail } = this.createWalkerFigure(
          shirtColors[walkerIdx % shirtColors.length],
          withDog
        );
        const startSeg = i % vecPts.length;
        const startT = (i * 0.37) % 1;
        group.position.lerpVectors(vecPts[startSeg], vecPts[(startSeg + 1) % vecPts.length], startT);

        if (vecPts[0].y < -1) {
          this.undergroundGroup.add(group);
        } else if (vecPts[0].y > 3) {
          this.upperFloorGroup.add(group);
        } else {
          this.groundFloorGroup.add(group);
        }

        this.walkers.push({
          group,
          leftLeg,
          rightLeg,
          path: vecPts,
          segment: startSeg,
          t: startT,
          speed: 0.12 + (walkerIdx % 5) * 0.025,
          dogTail,
        });
        walkerIdx++;
      }
    });
  }

  private createWalkerFigure(shirtHex: string, withDog: boolean) {
    const group = new THREE.Group();

    const legMat = new THREE.MeshStandardMaterial({ color: '#2E3440', roughness: 0.8 });
    const leftLeg = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.65, 0.16), legMat);
    leftLeg.position.set(-0.11, 0.32, 0);
    group.add(leftLeg);

    const rightLeg = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.65, 0.16), legMat);
    rightLeg.position.set(0.11, 0.32, 0);
    group.add(rightLeg);

    const torso = new THREE.Mesh(
      new THREE.BoxGeometry(0.46, 0.68, 0.26),
      new THREE.MeshStandardMaterial({ color: shirtHex, roughness: 0.72 })
    );
    torso.position.y = 0.96;
    torso.castShadow = true;
    group.add(torso);

    const head = new THREE.Mesh(
      new THREE.SphereGeometry(0.18, 10, 10),
      new THREE.MeshStandardMaterial({ color: '#F0C8A0', roughness: 0.7 })
    );
    head.position.y = 1.48;
    head.castShadow = true;
    group.add(head);

    let dogTail: THREE.Mesh | undefined;
    if (withDog) {
      // Cute Pet-Friendly dog strolling beside the shopper!
      const dogColor = Math.random() > 0.5 ? '#C88D55' : '#EFECE6';
      const dogMat = new THREE.MeshStandardMaterial({ color: dogColor, roughness: 0.8 });
      const dogBody = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.22, 0.52), dogMat);
      dogBody.position.set(0.55, 0.28, 0.35);
      dogBody.castShadow = true;
      group.add(dogBody);

      const dogHead = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.2, 0.22), dogMat);
      dogHead.position.set(0.55, 0.44, 0.6);
      group.add(dogHead);

      dogTail = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.18, 0.06), dogMat);
      dogTail.position.set(0.55, 0.42, 0.08);
      dogTail.rotation.x = -0.45;
      group.add(dogTail);
    }

    return { group, leftLeg, rightLeg, dogTail };
  }

  private buildAvenueTraffic() {
    const palette = ['#F8FAFC', '#334155', '#991B1B', '#1D4ED8', '#CBD5E1', '#065F46', '#D97706', '#18181B'];
    for (let i = 0; i < 8; i++) {
      const dir: 1 | -1 = i < 4 ? 1 : -1;
      const laneZ = dir === 1 ? (i % 2 === 0 ? 51.3 : 54.7) : i % 2 === 0 ? 41.4 : 44.8;
      const car = this.createStylizedCar(palette[i % palette.length], true);
      car.position.set(-95 + (i % 4) * 55, 0.06, laneZ);
      car.rotation.y = dir === 1 ? Math.PI / 2 : -Math.PI / 2;
      this.scene.add(car);
      this.cars.push({
        group: car,
        laneZ,
        dir,
        speed: 11 + (i % 3) * 3.5,
      });
    }
  }

  private registerLandmarks() {
    this.landmarkAnchors = [
      {
        id: 'lm-chedraui',
        label: 'Chedraui Selecto',
        sublabel: 'Local F · 7am–11pm',
        color: '#E86A1F',
        pos: new THREE.Vector3(-36, 12.2, 10),
        storeId: 'chedraui-selecto',
        kind: 'store',
      },
      {
        id: 'lm-cinepolis',
        label: 'Cinépolis',
        sublabel: 'Subterráneo · D-8',
        color: '#1D5FD6',
        pos: new THREE.Vector3(-4, 11.8, -16),
        storeId: 'cinepolis',
        kind: 'store',
      },
      {
        id: 'lm-atrio',
        label: 'Atrio Central',
        sublabel: 'Fuente y Eventos',
        color: '#00AB1A',
        pos: new THREE.Vector3(4, 12.5, -2.5),
        kind: 'landmark',
      },
      {
        id: 'lm-farmacia',
        label: 'Farmacias GDL 24H',
        sublabel: 'Local A-10',
        color: '#059669',
        pos: new THREE.Vector3(12.5, 6.2, 13.5),
        storeId: 'farmacias-guadalajara',
        kind: 'store',
      },
      {
        id: 'lm-hogar',
        label: 'Hogar China',
        sublabel: 'Local G',
        color: '#BA1D24',
        pos: new THREE.Vector3(42, 9.6, -9.5),
        storeId: 'hogar-china',
        kind: 'store',
      },
      {
        id: 'lm-gastro',
        label: 'Paseo Gastronómico',
        sublabel: 'Zona G · Terrazas',
        color: '#D9483B',
        pos: new THREE.Vector3(42.5, 6.6, 8),
        storeId: 'casa-real',
        kind: 'store',
      },
      {
        id: 'lm-carls',
        label: "Carl's Jr.",
        sublabel: 'Local H · Drive-Thru',
        color: '#DC2626',
        pos: new THREE.Vector3(45, 7.2, 27),
        storeId: 'carls-jr',
        kind: 'store',
      },
      {
        id: 'lm-marti',
        label: 'Martí',
        sublabel: 'Local A-15',
        color: '#0D9488',
        pos: new THREE.Vector3(-4, 6.2, 13.5),
        storeId: 'marti',
        kind: 'store',
      },
      {
        id: 'lm-zaragoza',
        label: 'Zaragoza',
        sublabel: 'Local A-7',
        color: '#B8458A',
        pos: new THREE.Vector3(24.5, 6.2, 13.5),
        storeId: 'zaragoza',
        kind: 'store',
      },
    ];
  }

  // ==================== PUBLIC CONTROLS ====================

  public setTimeOfDay(mode: TimeOfDay) {
    this.timeOfDay = mode;
    this.applyLightingImmediate(mode);
  }

  private applyLightingImmediate(mode: TimeOfDay) {
    if (mode === 'day') {
      this.skyMat.uniforms.uTopColor.value.set('#3A89DC');
      this.skyMat.uniforms.uMidColor.value.set('#9ED0F8');
      this.skyMat.uniforms.uHorizonColor.value.set('#EAF4FA');
      (this.scene.fog as THREE.FogExp2).color.set('#DDEDF8');
      (this.scene.fog as THREE.FogExp2).density = 0.0028;

      this.hemiLight.color.set('#DDF0FF');
      this.hemiLight.groundColor.set('#C9BBA3');
      this.hemiLight.intensity = 1.0;

      this.sunLight.color.set('#FFF7E6');
      this.sunLight.intensity = 2.05;
      this.sunLight.position.set(52, 74, 58);

      this.fillLight.color.set('#B9DBFF');
      this.fillLight.intensity = 0.45;
      this.renderer.toneMappingExposure = 1.08;

      this.nightLights.forEach((l) => (l.intensity = 0));
      this.emissiveNightMaterials.forEach((e) => (e.mat.emissiveIntensity = e.dayIntensity));
    } else if (mode === 'sunset') {
      this.skyMat.uniforms.uTopColor.value.set('#2B2C5D');
      this.skyMat.uniforms.uMidColor.value.set('#C7655C');
      this.skyMat.uniforms.uHorizonColor.value.set('#FFC985');
      (this.scene.fog as THREE.FogExp2).color.set('#E2A37E');
      (this.scene.fog as THREE.FogExp2).density = 0.0036;

      this.hemiLight.color.set('#FFBA84');
      this.hemiLight.groundColor.set('#63474D');
      this.hemiLight.intensity = 0.82;

      this.sunLight.color.set('#FF9C4D');
      this.sunLight.intensity = 2.3;
      this.sunLight.position.set(-76, 26, 44);

      this.fillLight.color.set('#7A88D6');
      this.fillLight.intensity = 0.42;
      this.renderer.toneMappingExposure = 1.02;

      this.nightLights.forEach((l) => (l.intensity = 14));
      this.emissiveNightMaterials.forEach((e) => {
        e.mat.emissiveIntensity = e.dayIntensity + (e.nightIntensity - e.dayIntensity) * 0.65;
      });
    } else {
      // Night architectural glow mode
      this.skyMat.uniforms.uTopColor.value.set('#081021');
      this.skyMat.uniforms.uMidColor.value.set('#142442');
      this.skyMat.uniforms.uHorizonColor.value.set('#223454');
      (this.scene.fog as THREE.FogExp2).color.set('#16233B');
      (this.scene.fog as THREE.FogExp2).density = 0.0042;

      this.hemiLight.color.set('#4D74B3');
      this.hemiLight.groundColor.set('#181F29');
      this.hemiLight.intensity = 0.45;

      this.sunLight.color.set('#89B4F8');
      this.sunLight.intensity = 0.55;
      this.sunLight.position.set(-40, 62, -45);

      this.fillLight.color.set('#294575');
      this.fillLight.intensity = 0.35;
      this.renderer.toneMappingExposure = 1.18;

      this.nightLights.forEach((l) => (l.intensity = 34));
      this.emissiveNightMaterials.forEach((e) => (e.mat.emissiveIntensity = e.nightIntensity));
    }
  }

  public setFloorFilter(filter: FloorFilter) {
    this.floorFilter = filter;
    if (filter === 'sotano') {
      this.roofOpen = true;
      this.flyTo(new THREE.Vector3(16, 22, 16), new THREE.Vector3(-12, -3.5, -14), 1.15);
    } else if (filter === 'pb') {
      this.roofOpen = true;
    } else if (filter === 'pa') {
      this.roofOpen = true;
    } else {
      this.roofOpen = false;
    }
  }

  public setRoofOpen(open: boolean) {
    this.roofOpen = open;
  }

  public setActiveCategory(category: CategoryId) {
    this.activeCategory = category;
    this.updateStoreHighlights();
  }

  public setCameraMode(mode: CameraMode) {
    this.cameraMode = mode;
    if (mode === 'walk') {
      this.camFlyActive = false;
      this.controls.enabled = false;
      this.camera.position.set(4, 2.25, 22.5);
      this.walkYaw = 0; // looking toward -Z (into Pórtico Principal & Atrium!)
      this.walkPitch = -0.02;
      this.applyWalkOrientation();
    } else {
      this.controls.enabled = true;
      if (mode === 'tour') {
        this.tourSegment = 0;
        this.tourElapsed = 0;
        this.camFlyActive = false;
      } else if (mode === 'orbit') {
        // Restore smooth orbit target slightly in front of current camera if exiting walk
        const dir = new THREE.Vector3();
        this.camera.getWorldDirection(dir);
        if (this.camera.position.y < 5) {
          this.flyTo(DEFAULT_CAM_POS, DEFAULT_CAM_TARGET, 1.0);
        } else {
          this.controls.target.copy(this.camera.position).add(dir.multiplyScalar(25));
          this.controls.target.y = Math.max(1, Math.min(8, this.controls.target.y));
        }
      }
    }
  }

  public resetView() {
    this.setCameraMode('orbit');
    this.flyTo(DEFAULT_CAM_POS, DEFAULT_CAM_TARGET, 1.15);
  }

  public flyToCoords(camPos: [number, number, number], targetPos: [number, number, number]) {
    if (this.cameraMode !== 'orbit') {
      this.cameraMode = 'orbit';
      this.controls.enabled = true;
    }
    this.flyTo(new THREE.Vector3(...camPos), new THREE.Vector3(...targetPos), 1.15);
  }

  public focusStore(store: StoreItem | null) {
    this.selectedStoreId = store?.id ?? null;
    this.updateStoreHighlights();

    if (!store) {
      this.selectionBeacon.visible = false;
      return;
    }

    // Automatically open roof / subterranean cutaway if inspecting interior or underground store!
    if (store.floor === -1) {
      this.floorFilter = 'sotano';
      this.roofOpen = true;
    } else if (store.floor === 0 && !store.anchor) {
      this.floorFilter = 'pb';
      this.roofOpen = true;
    } else if (store.floor === 1 && !store.anchor) {
      this.floorFilter = 'pa';
      this.roofOpen = true;
    }

    const baseY = store.floor === -1 ? -5.3 : store.floor === 1 ? 5.4 : 0.3;
    const tx = store.position[0];
    const ty = baseY + (store.floor === -1 ? 1.8 : store.anchor ? 3.4 : 2.0);
    const tz = store.position[2];

    this.selectionBeacon.position.set(tx, baseY, tz);
    this.selectionBeacon.visible = true;

    const offset =
      store.floor === -1
        ? new THREE.Vector3(16, 17, 24)
        : store.anchor
          ? new THREE.Vector3(14, 18, 28)
          : new THREE.Vector3(10, 14, 18);
    if (tx < -20) offset.x = -14;
    if (tx > 30) offset.x = 18;
    const camTarget = new THREE.Vector3(tx, ty, tz);
    const camPos = camTarget.clone().add(offset);

    if (this.cameraMode !== 'orbit') {
      this.cameraMode = 'orbit';
      this.controls.enabled = true;
    }
    this.flyTo(camPos, camTarget, 1.15);
  }

  public setWayfindingRoute(route: ComputedRoute | null) {
    // Dispose old route meshes
    while (this.routeGroup.children.length > 0) {
      const child = this.routeGroup.children[0];
      this.routeGroup.remove(child);
      if (child instanceof THREE.Mesh) {
        child.geometry.dispose();
        if (Array.isArray(child.material)) child.material.forEach((m) => m.dispose());
        else child.material.dispose();
      }
    }
    this.routePulses = [];
    this.routeCurve = null;

    if (!route || route.points.length < 2) return;

    // Open appropriate architectural cutaway so the user clearly sees the full route ribbon!
    this.roofOpen = true;
    const hasUnderground = route.points.some(([, y]) => y < -1);
    if (hasUnderground || route.destination.floor === -1) {
      this.floorFilter = 'sotano';
    } else if (route.destination.floor === 0 && !route.changesFloor) {
      this.floorFilter = 'pb';
    } else {
      this.floorFilter = 'pa';
    }

    const vecs = route.points.map(([x, y, z]) => new THREE.Vector3(x, y + 0.55, z));
    this.routeCurve = new THREE.CatmullRomCurve3(vecs, false, 'catmullrom', 0.16);

    // Outer translucent glowing sheath
    const outerGeo = new THREE.TubeGeometry(this.routeCurve, 96, 0.42, 10, false);
    const outerMat = new THREE.MeshBasicMaterial({
      color: '#00E626',
      transparent: true,
      opacity: 0.28,
      depthWrite: false,
    });
    this.routeGroup.add(new THREE.Mesh(outerGeo, outerMat));

    // Inner bright emerald core ribbon
    const coreGeo = new THREE.TubeGeometry(this.routeCurve, 96, 0.18, 10, false);
    const coreMat = new THREE.MeshStandardMaterial({
      color: '#1BFF43',
      emissive: '#00D924',
      emissiveIntensity: 1.5,
      roughness: 0.2,
    });
    this.routeGroup.add(new THREE.Mesh(coreGeo, coreMat));

    // Animated directional light pulses gliding along route
    const pulseGeo = new THREE.SphereGeometry(0.42, 12, 12);
    const pulseMat = new THREE.MeshBasicMaterial({ color: '#FFFFFF' });
    for (let i = 0; i < 8; i++) {
      const m = new THREE.Mesh(pulseGeo, pulseMat);
      m.userData.offset = i / 8;
      this.routePulses.push(m);
      this.routeGroup.add(m);
    }

    // Start marker ring
    const startRing = new THREE.Mesh(
      new THREE.RingGeometry(0.9, 1.4, 24),
      new THREE.MeshBasicMaterial({ color: '#FFFFFF', side: THREE.DoubleSide })
    );
    startRing.rotation.x = -Math.PI / 2;
    startRing.position.copy(vecs[0]);
    this.routeGroup.add(startRing);

    // Frame camera to overlook the full route nicely
    const box = new THREE.Box3().setFromPoints(vecs);
    const center = box.getCenter(new THREE.Vector3());
    const size = box.getSize(new THREE.Vector3());
    const span = Math.max(size.x, size.z, 22);
    this.flyTo(
      new THREE.Vector3(center.x + span * 0.25, Math.max(24, span * 0.65), center.z + span * 0.85),
      center,
      1.25
    );
  }

  private flyTo(pos: THREE.Vector3, target: THREE.Vector3, duration = 1.1) {
    this.camStartPos.copy(this.camera.position);
    this.camEndPos.copy(pos);
    this.targetStartPos.copy(this.controls.target);
    this.targetEndPos.copy(target);
    this.camFlyProgress = 0;
    this.camFlyDuration = duration;
    this.camFlyActive = true;
  }

  private updateStoreHighlights() {
    this.storeHighlightMesh.forEach((mesh, id) => {
      const store = this.storeById.get(id);
      if (!store) return;
      const mat = mesh.material as THREE.MeshBasicMaterial;
      if (id === this.selectedStoreId) {
        mesh.visible = true;
        mat.color.set('#00FF2E');
        mat.opacity = 0.34;
      } else if (id === this.hoveredStoreId) {
        mesh.visible = true;
        mat.color.set('#FFE066');
        mat.opacity = 0.28;
      } else if (this.activeCategory !== 'all' && store.category === this.activeCategory) {
        mesh.visible = true;
        mat.color.set(CATEGORY_MAP[store.category].color);
        mat.opacity = 0.24;
      } else {
        mesh.visible = false;
      }
    });
  }

  // ==================== INPUT & EVENTS ====================

  private bindEvents() {
    window.addEventListener('resize', this.handleResize);
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);

    const el = this.renderer.domElement;
    el.addEventListener('pointerdown', this.handlePointerDown);
    el.addEventListener('pointermove', this.handlePointerMove);
    el.addEventListener('pointerup', this.handlePointerUp);
  }

  private handleResize = () => {
    if (this.disposed) return;
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  };

  private handleKeyDown = (e: KeyboardEvent) => {
    if (document.activeElement?.tagName === 'INPUT' || document.activeElement?.tagName === 'TEXTAREA') return;
    this.keysPressed.add(e.key.toLowerCase());
  };

  private handleKeyUp = (e: KeyboardEvent) => {
    this.keysPressed.delete(e.key.toLowerCase());
  };

  private handlePointerDown = (e: PointerEvent) => {
    this.isPointerDown = true;
    this.pointerDownX = e.clientX;
    this.pointerDownY = e.clientY;
    this.lastPointerX = e.clientX;
    this.lastPointerY = e.clientY;
    this.pointerDragged = false;

    // Cancel active tour/fly when user grabs camera directly
    if (this.cameraMode === 'tour') {
      this.cameraMode = 'orbit';
      this.controls.enabled = true;
    }
    this.camFlyActive = false;
  };

  private handlePointerMove = (e: PointerEvent) => {
    const rect = this.renderer.domElement.getBoundingClientRect();

    if (this.isPointerDown) {
      const dx = e.clientX - this.lastPointerX;
      const dy = e.clientY - this.lastPointerY;
      if (Math.hypot(e.clientX - this.pointerDownX, e.clientY - this.pointerDownY) > 5) {
        this.pointerDragged = true;
      }
      if (this.cameraMode === 'walk') {
        this.walkYaw -= dx * 0.0045;
        this.walkPitch = Math.max(-0.55, Math.min(0.6, this.walkPitch - dy * 0.0038));
        this.applyWalkOrientation();
      }
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;
      return;
    }

    // Raycast hover over stores
    this.pointerNDC.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointerNDC.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    const hitStore = this.pickStoreAtPointer();
    const newId = hitStore?.id ?? null;
    if (newId !== this.hoveredStoreId) {
      this.hoveredStoreId = newId;
      this.updateStoreHighlights();
      this.renderer.domElement.style.cursor = hitStore ? 'pointer' : this.cameraMode === 'walk' ? 'grab' : 'default';
    }
    this.callbacks.onHoverStore(hitStore, e.clientX, e.clientY);
  };

  private handlePointerUp = (e: PointerEvent) => {
    const wasDragged = this.pointerDragged;
    this.isPointerDown = false;
    if (wasDragged) return;

    const rect = this.renderer.domElement.getBoundingClientRect();
    this.pointerNDC.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointerNDC.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    const hitStore = this.pickStoreAtPointer();
    if (hitStore) {
      this.focusStore(hitStore);
      this.callbacks.onSelectStore(hitStore);
    }
  };

  private pickStoreAtPointer(): StoreItem | null {
    this.raycaster.setFromCamera(this.pointerNDC, this.camera);
    const hits = this.raycaster.intersectObjects(this.pickableMeshes, false);
    for (const h of hits) {
      // Skip hidden floor items
      if (!h.object.visible) continue;
      let p: THREE.Object3D | null = h.object;
      let hidden = false;
      while (p) {
        if (!p.visible) {
          hidden = true;
          break;
        }
        p = p.parent;
      }
      if (hidden) continue;

      const storeId = h.object.userData.storeId as string | undefined;
      if (storeId && this.storeById.has(storeId)) {
        return this.storeById.get(storeId)!;
      }
    }
    return null;
  }

  private applyWalkOrientation() {
    const euler = new THREE.Euler(this.walkPitch, this.walkYaw, 0, 'YXZ');
    this.camera.quaternion.setFromEuler(euler);
  }

  // ==================== ANIMATION LOOP ====================

  private animate = () => {
    if (this.disposed) return;
    this.animFrameId = requestAnimationFrame(this.animate);

    const dt = Math.min(this.clock.getDelta(), 0.05);
    const elapsed = this.clock.elapsedTime;

    // 1. Smooth roof, upper-floor & ground-floor cutaway transitions (for Sótano X-Ray!)
    const targetRoofLift = this.roofOpen || this.floorFilter !== 'all' ? 1 : 0;
    this.roofLiftProgress += (targetRoofLift - this.roofLiftProgress) * Math.min(1, dt * 6.5);
    this.roofGroup.position.y = this.roofLiftProgress * 16;
    this.roofGroup.visible = this.roofLiftProgress < 0.94;

    const targetUpperLift = this.floorFilter === 'pb' || this.floorFilter === 'sotano' ? 1 : 0;
    this.upperLiftProgress += (targetUpperLift - this.upperLiftProgress) * Math.min(1, dt * 6.5);
    this.upperFloorGroup.position.y = this.upperLiftProgress * 15;
    this.upperFloorGroup.visible = this.upperLiftProgress < 0.94;

    const targetGroundLift = this.floorFilter === 'sotano' ? 1 : 0;
    this.groundLiftProgress += (targetGroundLift - this.groundLiftProgress) * Math.min(1, dt * 6.5);
    this.groundFloorGroup.position.y = this.groundLiftProgress * 13;
    this.groundFloorGroup.visible = this.groundLiftProgress < 0.94;

    // 2. Camera movement (Fly-To / Cinematic Tour / First-Person Walk / Orbit)
    if (this.cameraMode === 'walk') {
      const moveSpeed = 13.5 * dt;
      const forward = new THREE.Vector3(-Math.sin(this.walkYaw), 0, -Math.cos(this.walkYaw));
      const right = new THREE.Vector3(Math.cos(this.walkYaw), 0, -Math.sin(this.walkYaw));

      if (this.keysPressed.has('w') || this.keysPressed.has('arrowup')) {
        this.camera.position.addScaledVector(forward, moveSpeed);
      }
      if (this.keysPressed.has('s') || this.keysPressed.has('arrowdown')) {
        this.camera.position.addScaledVector(forward, -moveSpeed);
      }
      if (this.keysPressed.has('d') || this.keysPressed.has('arrowright')) {
        this.camera.position.addScaledVector(right, moveSpeed);
      }
      if (this.keysPressed.has('a') || this.keysPressed.has('arrowleft')) {
        this.camera.position.addScaledVector(right, -moveSpeed);
      }
      // Keep pedestrian inside Plaza México campus
      this.camera.position.x = Math.max(-55, Math.min(58, this.camera.position.x));
      this.camera.position.z = Math.max(-34, Math.min(39, this.camera.position.z));
      this.camera.position.y = 2.25;
      this.applyWalkOrientation();
    } else if (this.cameraMode === 'tour') {
      const kfA = TOUR_KEYFRAMES[this.tourSegment];
      const kfB = TOUR_KEYFRAMES[(this.tourSegment + 1) % TOUR_KEYFRAMES.length];
      this.tourElapsed += dt;
      let t = this.tourElapsed / kfA.duration;
      if (t >= 1) {
        this.tourElapsed = 0;
        this.tourSegment = (this.tourSegment + 1) % TOUR_KEYFRAMES.length;
        t = 0;
      }
      const ease = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
      this.camera.position.lerpVectors(kfA.pos, kfB.pos, ease);
      this.controls.target.lerpVectors(kfA.target, kfB.target, ease);
      this.camera.lookAt(this.controls.target);
    } else {
      if (this.camFlyActive) {
        this.camFlyProgress = Math.min(1, this.camFlyProgress + dt / this.camFlyDuration);
        const ease = 1 - Math.pow(1 - this.camFlyProgress, 3);
        this.camera.position.lerpVectors(this.camStartPos, this.camEndPos, ease);
        this.controls.target.lerpVectors(this.targetStartPos, this.targetEndPos, ease);
        if (this.camFlyProgress >= 1) this.camFlyActive = false;
      }
      this.controls.update();
    }

    // 3. Selection beacon animation
    if (this.selectionBeacon.visible) {
      const s = 1 + Math.sin(elapsed * 4.5) * 0.16;
      this.selectionRing.scale.set(s, s, 1);
      const diamond = this.selectionBeacon.getObjectByName('beaconDiamond');
      if (diamond) {
        diamond.rotation.y = elapsed * 2.2;
        diamond.position.y = 8.4 + Math.sin(elapsed * 3.4) * 0.45;
      }
    }

    // 4. Route directional pulse orbs
    if (this.routeCurve && this.routePulses.length > 0) {
      for (const orb of this.routePulses) {
        const u = (elapsed * 0.24 + (orb.userData.offset as number)) % 1;
        this.routeCurve.getPointAt(u, orb.position);
      }
    }

    // 5. Central Atrium Fountain animation
    for (const ring of this.fountainRings) {
      const p = ((elapsed * 0.7 + (ring.userData.phase as number)) % Math.PI) / Math.PI;
      const sc = 0.6 + p * 3.8;
      ring.scale.set(sc, sc, 1);
      (ring.material as THREE.MeshBasicMaterial).opacity = (1 - p) * 0.62;
    }
    for (const drop of this.fountainDroplets) {
      const phase = ((elapsed * 1.6 + (drop.userData.phase as number)) % 1);
      const angle = drop.userData.angle as number;
      const radius = 0.12 + phase * 1.15;
      const y = 1.9 + 1.15 * Math.sin(phase * Math.PI) - phase * 0.65;
      drop.position.set(Math.cos(angle) * radius, y, Math.sin(angle) * radius);
    }

    // 6. Gentle foliage breeze
    for (const item of this.treesToSway) {
      item.obj.rotation.z = Math.sin(elapsed * 1.35 + item.phase) * item.amp;
    }

    // 7. Strolling shoppers + wagging dogs
    for (const w of this.walkers) {
      const pA = w.path[w.segment];
      const pB = w.path[(w.segment + 1) % w.path.length];
      const segLen = Math.max(1, pA.distanceTo(pB));
      w.t += (w.speed * dt * 14) / segLen;
      if (w.t >= 1) {
        w.t = 0;
        w.segment = (w.segment + 1) % w.path.length;
      }
      const curA = w.path[w.segment];
      const curB = w.path[(w.segment + 1) % w.path.length];
      w.group.position.lerpVectors(curA, curB, w.t);
      w.group.lookAt(curB.x, w.group.position.y, curB.z);
      const stride = Math.sin(elapsed * 8.5 + w.segment) * 0.45;
      w.leftLeg.rotation.x = stride;
      w.rightLeg.rotation.x = -stride;
      if (w.dogTail) {
        w.dogTail.rotation.z = Math.sin(elapsed * 16) * 0.5;
      }
    }

    // 8. Av. México moving traffic
    for (const c of this.cars) {
      c.group.position.x += c.dir * c.speed * dt;
      if (c.dir === 1 && c.group.position.x > 115) c.group.position.x = -115;
      if (c.dir === -1 && c.group.position.x < -115) c.group.position.x = 115;
    }

    // Render 3D scene
    this.renderer.render(this.scene, this.camera);

    // 9. Project spatial markers for crisp floating 2D pins
    this.projectSpatialMarkers();
  };

  private projectSpatialMarkers() {
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    const out: ProjectedMarker[] = [];

    const projectPoint = (v: THREE.Vector3): { x: number; y: number; inView: boolean } => {
      this.projVec.copy(v).project(this.camera);
      const inFront = this.projVec.z > -1 && this.projVec.z < 1;
      const sx = (this.projVec.x * 0.5 + 0.5) * w;
      const sy = (-this.projVec.y * 0.5 + 0.5) * h;
      const inside = inFront && sx > 44 && sx < w - 44 && sy > 134 && sy < h - 94;
      return { x: sx, y: sy, inView: inside };
    };

    // Always project main plaza anchor landmarks (respecting active floor cutaway!)
    if (this.activeCategory === 'all') {
      if (this.floorFilter === 'sotano') {
        // Dedicated subterranean landmark pins when inspecting Sótano / Cinépolis!
        const subPins: Array<{ id: string; label: string; sublabel: string; color: string; pos: THREE.Vector3; storeId?: string }> = [
          {
            id: 'lm-cine-sub',
            label: 'Cinépolis Subterráneo',
            sublabel: 'Local D-8 · Salas 1–4',
            color: '#1D5FD6',
            pos: new THREE.Vector3(-4, -0.4, -18.5),
            storeId: 'cinepolis',
          },
          {
            id: 'lm-parking-sub',
            label: 'Estacionamiento Subterráneo',
            sublabel: 'Nivel Sótano · Acceso Directo',
            color: '#00AB1A',
            pos: new THREE.Vector3(-30, -1.0, -6.5),
          },
          {
            id: 'lm-esc-sub',
            label: 'Escaleras al Atrio Central',
            sublabel: 'Sube a Planta Baja',
            color: '#F59E0B',
            pos: new THREE.Vector3(6.5, -2.0, -10.8),
          },
        ];
        for (const sp of subPins) {
          const p = projectPoint(sp.pos);
          out.push({
            id: sp.id,
            label: sp.label,
            sublabel: sp.sublabel,
            color: sp.color,
            x: p.x,
            y: p.y,
            visible: p.inView,
            isSelected: sp.storeId === this.selectedStoreId,
            isAnchor: true,
            storeId: sp.storeId,
            kind: sp.storeId ? 'store' : 'landmark',
          });
        }
      } else {
        for (const lm of this.landmarkAnchors) {
          const linkedStore = lm.storeId ? this.storeById.get(lm.storeId) : undefined;
          // Hide Planta Alta landmark pins when viewing Planta Baja cutaway (unless selected)
          if (
            this.floorFilter === 'pb' &&
            linkedStore?.floor === 1 &&
            lm.storeId !== this.selectedStoreId
          ) {
            continue;
          }
          const pinPos =
            lm.id === 'lm-cinepolis' && this.floorFilter === 'pb'
              ? new THREE.Vector3(2.5, 4.4, -12.6)
              : lm.pos;
          const p = projectPoint(pinPos);
          out.push({
            id: lm.id,
            label: lm.label,
            sublabel: lm.sublabel,
            color: lm.color,
            x: p.x,
            y: p.y,
            visible: p.inView,
            isSelected: lm.storeId === this.selectedStoreId,
            isAnchor: true,
            storeId: lm.storeId,
            kind: lm.kind,
          });
        }
      }
    } else {
      // Show pins for matching category stores (respecting active floor filter)
      const matching = STORES.filter((s) => {
        if (s.category !== this.activeCategory) return false;
        if (this.floorFilter === 'pb' && s.floor === 1) return false;
        if (this.floorFilter === 'sotano' && s.floor !== -1) return false;
        return true;
      }).slice(0, 12);
      for (const s of matching) {
        const baseY = s.floor === -1 ? -0.4 : s.floor === 1 ? 8.8 : 4.2;
        const p = projectPoint(new THREE.Vector3(s.position[0], baseY, s.position[2]));
        out.push({
          id: `pin-${s.id}`,
          label: s.name,
          sublabel: `Local ${s.local}`,
          color: CATEGORY_MAP[s.category].color,
          x: p.x,
          y: p.y,
          visible: p.inView,
          isSelected: s.id === this.selectedStoreId,
          isAnchor: Boolean(s.anchor),
          storeId: s.id,
          kind: 'store',
        });
      }
    }

    // Ensure currently selected store always has a clear pin if not already included
    if (this.selectedStoreId && !out.some((m) => m.storeId === this.selectedStoreId)) {
      const s = this.storeById.get(this.selectedStoreId);
      if (s) {
        const baseY = s.floor === -1 ? -0.2 : s.floor === 1 ? 9.5 : 4.8;
        const p = projectPoint(new THREE.Vector3(s.position[0], baseY, s.position[2]));
        out.push({
          id: `sel-${s.id}`,
          label: s.name,
          sublabel: `Local ${s.local}`,
          color: '#00AB1A',
          x: p.x,
          y: p.y,
          visible: p.inView,
          isSelected: true,
          isAnchor: true,
          storeId: s.id,
          kind: 'store',
        });
      }
    }

    this.callbacks.onProjectMarkers(out);
  }

  public dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.animFrameId);
    this.resizeObserver?.disconnect();
    window.removeEventListener('resize', this.handleResize);
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);

    const el = this.renderer.domElement;
    el.removeEventListener('pointerdown', this.handlePointerDown);
    el.removeEventListener('pointermove', this.handlePointerMove);
    el.removeEventListener('pointerup', this.handlePointerUp);

    this.controls.dispose();
    this.renderer.dispose();
    if (el.parentNode === this.container) {
      this.container.removeChild(el);
    }
  }
}

interface SignOptionsOverride {
  title: string;
  subtitle?: string;
  bg?: string;
  fg?: string;
  accent?: string;
  style?: 'default' | 'chedraui' | 'cinepolis' | 'carls' | 'hogar' | 'farmacia';
}
