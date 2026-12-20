import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import {
  CATEGORY_MAP,
  CategoryId,
  FloorLevel,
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
  onFloorSync?: (filter: FloorFilter, roofOpen: boolean) => void;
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
  floor: FloorFilter;
  roofOpen: boolean;
}

interface WalkCollider {
  floor: FloorLevel;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

const DEFAULT_CAM_POS = new THREE.Vector3(6, 52, 92);
const DEFAULT_CAM_TARGET = new THREE.Vector3(2, 2, 2);

const TOUR_KEYFRAMES: TourKeyframe[] = [
  { pos: new THREE.Vector3(6, 52, 92), target: new THREE.Vector3(2, 2, 2), duration: 4.5, floor: 'all', roofOpen: false },
  { pos: new THREE.Vector3(-48, 17, 42), target: new THREE.Vector3(-40, 4.5, 8), duration: 5.2, floor: 'all', roofOpen: false }, // Chedraui Selecto
  { pos: new THREE.Vector3(8, 18, 22), target: new THREE.Vector3(4, 1.5, -2.5), duration: 5.5, floor: 'pb', roofOpen: true }, // Open Atrio Central
  { pos: new THREE.Vector3(16, 18, 12), target: new THREE.Vector3(-4, -3.5, -17), duration: 5.5, floor: 'sotano', roofOpen: true }, // Cinépolis Subterráneo
  { pos: new THREE.Vector3(66, 18, 24), target: new THREE.Vector3(44, 3.0, 2), duration: 5.2, floor: 'all', roofOpen: false }, // Hogar China & Paseo Gastronómico
  { pos: new THREE.Vector3(62, 14, 50), target: new THREE.Vector3(46, 2.5, 28.5), duration: 4.5, floor: 'all', roofOpen: false }, // Carl's Jr. & Av. México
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
  private nightLights: { light: THREE.PointLight; sunset: number; night: number }[] = [];
  private emissiveNightMaterials: { mat: THREE.MeshStandardMaterial; dayIntensity: number; nightIntensity: number }[] = [];

  // Structural cutaway groups
  private undergroundGroup = new THREE.Group();
  private sotanoBlueprintGroup = new THREE.Group();
  private groundFloorGroup = new THREE.Group();
  private upperFloorGroup = new THREE.Group();
  private roofGroup = new THREE.Group();
  private roofOpen = false;
  private floorFilter: FloorFilter = 'all';
  private roofLiftProgress = 0;
  private upperLiftProgress = 0;
  private groundLiftProgress = 0;

  // Interactive store lookup & raycast occluders
  private pickableMeshes: THREE.Object3D[] = [];
  private occluderMeshes: THREE.Object3D[] = [];
  private storeById = new Map<string, StoreItem>();
  private storeHighlightMesh = new Map<string, THREE.Mesh>();
  private selectedStoreId: string | null = null;
  private hoveredStoreId: string | null = null;
  private activeCategory: CategoryId = 'all';

  // Walk mode collision boxes
  private walkColliders: WalkCollider[] = [];
  private walkFloor: FloorLevel = 0;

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
  private camFlyDuration = 1.05;

  // Tour state
  private tourSegment = 0;
  private tourElapsed = 0;

  // First-person walk state
  private keysPressed = new Set<string>();
  private walkYaw = 0;
  private walkPitch = -0.04;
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
    this.scene.fog = new THREE.FogExp2('#DCECF9', 0.0028);

    // Camera
    this.camera = new THREE.PerspectiveCamera(
      44,
      (container.clientWidth || window.innerWidth) / (container.clientHeight || window.innerHeight),
      0.4,
      520
    );
    this.camera.position.copy(DEFAULT_CAM_POS);

    // OrbitControls with strict ground-safe constraints
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.07;
    this.controls.maxPolarAngle = Math.PI / 2 - 0.1;
    this.controls.minPolarAngle = 0.14;
    this.controls.minDistance = 12;
    this.controls.maxDistance = 155;
    this.controls.target.copy(DEFAULT_CAM_TARGET);
    this.controls.panSpeed = 0.85;

    // Sky dome
    this.skyMat = createSkyDomeMaterial();
    const skyDome = new THREE.Mesh(new THREE.SphereGeometry(265, 32, 20), this.skyMat);
    this.scene.add(skyDome);

    // Lights
    this.hemiLight = new THREE.HemisphereLight('#DDF0FF', '#C9BBA3', 0.98);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight('#FFF6E3', 2.05);
    this.sunLight.position.set(52, 74, 58);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(2048, 2048);
    this.sunLight.shadow.camera.near = 10;
    this.sunLight.shadow.camera.far = 230;
    const d = 86;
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
    this.sotanoBlueprintGroup.visible = false;
    this.scene.add(this.sotanoBlueprintGroup);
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
    this.buildSotanoBlueprintOverlay();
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

    this.animate();
  }

  // ==================== HELPERS ====================

  private registerNightEmissive(mat: THREE.MeshStandardMaterial, dayIntensity: number, nightIntensity: number) {
    this.emissiveNightMaterials.push({ mat, dayIntensity, nightIntensity });
  }

  private registerNightPointLight(light: THREE.PointLight, sunsetIntensity: number, nightIntensity: number) {
    this.nightLights.push({ light, sunset: sunsetIntensity, night: nightIntensity });
  }

  /**
   * Architectural framed signboard box: applies texture ONLY to front (+Z) face (and -Z if doubleSided)
   * with sleek matte frame on sides, top & bottom — eliminates ALL stretched top/side UV distortion!
   */
  private createSignBox(
    w: number,
    h: number,
    d: number,
    texture: THREE.Texture,
    frameColor = '#282E33',
    opts?: {
      dayEmissive?: number;
      nightEmissive?: number;
      doubleSided?: boolean;
      alwaysLit?: boolean;
      emissiveTint?: string;
    }
  ): THREE.Mesh {
    const frameMat = new THREE.MeshStandardMaterial({
      color: frameColor,
      roughness: 0.55,
      metalness: 0.2,
    });
    const faceMat = new THREE.MeshStandardMaterial({
      map: texture,
      emissiveMap: texture,
      emissive: new THREE.Color(opts?.emissiveTint ?? '#FFFFFF'),
      emissiveIntensity: opts?.alwaysLit ? (opts?.nightEmissive ?? 0.9) : (opts?.dayEmissive ?? 0.22),
      roughness: 0.32,
    });
    if (!opts?.alwaysLit) {
      this.registerNightEmissive(faceMat, opts?.dayEmissive ?? 0.22, opts?.nightEmissive ?? 1.3);
    }
    const backMat = opts?.doubleSided ? faceMat : frameMat;
    // BoxGeometry material indices: 0:+X, 1:-X, 2:+Y, 3:-Y, 4:+Z(front), 5:-Z(back)
    return new THREE.Mesh(new THREE.BoxGeometry(w, h, d), [
      frameMat,
      frameMat,
      frameMat,
      frameMat,
      faceMat,
      backMat,
    ]);
  }

  private addWalkCollider(floor: FloorLevel, cx: number, cz: number, w: number, d: number, pad = 0.55) {
    this.walkColliders.push({
      floor,
      minX: cx - w / 2 - pad,
      maxX: cx + w / 2 + pad,
      minZ: cz - d / 2 - pad,
      maxZ: cz + d / 2 + pad,
    });
  }

  private createSelectionBeacon() {
    const group = new THREE.Group();

    const ringGeo = new THREE.RingGeometry(1.3, 1.9, 36);
    ringGeo.rotateX(-Math.PI / 2);
    const ringMat = new THREE.MeshBasicMaterial({
      color: '#00E626',
      transparent: true,
      opacity: 0.92,
      side: THREE.DoubleSide,
    });
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.position.y = 0.35;
    group.add(ring);

    const beamGeo = new THREE.CylinderGeometry(0.12, 0.38, 6.2, 16, 1, true);
    const beamMat = new THREE.MeshBasicMaterial({
      color: '#00E626',
      transparent: true,
      opacity: 0.25,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const beam = new THREE.Mesh(beamGeo, beamMat);
    beam.position.y = 3.5;
    group.add(beam);

    const diamondGeo = new THREE.OctahedronGeometry(0.85, 0);
    const diamondMat = new THREE.MeshStandardMaterial({
      color: '#00E626',
      emissive: '#00AB1A',
      emissiveIntensity: 1.2,
      roughness: 0.2,
      metalness: 0.3,
    });
    const diamond = new THREE.Mesh(diamondGeo, diamondMat);
    diamond.position.y = 7.2;
    diamond.name = 'beaconDiamond';
    group.add(diamond);

    return { group, ring };
  }

  // ==================== BUILDERS ====================

  private buildCampusAndAvenue() {
    const asphaltTex = createAsphaltTexture(12, 6);
    const tileTex = createFloorTileTexture(22, 16);

    // Wide surrounding Monraz neighborhood base ground WITH crisp subterranean pit cutout
    // ShapeGeometry rotated -PI/2 around X maps shape (x, y) -> world (x, 0, -y)
    // World pit: X in [-47, +16], Z in [-28, +7] => shape Y in [-7, +28]
    const groundShape = new THREE.Shape();
    groundShape.moveTo(-185, -165);
    groundShape.lineTo(185, -165);
    groundShape.lineTo(185, 165);
    groundShape.lineTo(-185, 165);
    groundShape.closePath();

    const sotanoHole = new THREE.Path();
    sotanoHole.moveTo(-47, -7);
    sotanoHole.lineTo(16, -7);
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

    // Subtle Monraz architectural neighborhood context blocks
    const ctxMat = new THREE.MeshStandardMaterial({ color: '#E3DDD1', roughness: 0.9 });
    const ctxBlocks: Array<[number, number, number, number, number, number]> = [
      [-94, 4, -22, 24, 8, 34],
      [-88, 5.5, 16, 20, 11, 22],
      [92, 4.5, -18, 22, 9, 32],
      [94, 6, 18, 24, 12, 20],
      [-36, 4.5, -64, 34, 9, 18],
      [14, 6.5, -66, 38, 13, 18],
      [60, 4, -62, 26, 8, 18],
      [-52, 4.5, 78, 36, 9, 18],
      [6, 5.5, 80, 44, 11, 18],
      [58, 4.5, 78, 32, 9, 18],
    ];
    ctxBlocks.forEach(([x, y, z, w, h, d]) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), ctxMat);
      m.position.set(x, y, z);
      m.receiveShadow = true;
      this.scene.add(m);
    });

    // Main Plaza Campus Apron / Sidewalk Terrace (in groundFloorGroup so Sótano X-Ray opens cleanly!)
    const plazaApron = new THREE.Mesh(
      new THREE.BoxGeometry(132, 0.24, 72),
      new THREE.MeshStandardMaterial({ map: tileTex, color: '#EFEBE2', roughness: 0.8 })
    );
    plazaApron.position.set(0, 0.0, -3);
    plazaApron.receiveShadow = true;
    this.groundFloorGroup.add(plazaApron);

    // Surface Parking Lot (South Frontage between building sidewalk Z=19.5 and Av. México sidewalk Z=36.5)
    const parkingLot = new THREE.Mesh(
      new THREE.BoxGeometry(118, 0.14, 17.5),
      new THREE.MeshStandardMaterial({ map: asphaltTex, roughness: 0.88 })
    );
    parkingLot.position.set(-4, 0.02, 28.4);
    parkingLot.receiveShadow = true;
    this.scene.add(parkingLot);

    // North Parking Apron (Pórtico Suburbia side)
    const northLot = new THREE.Mesh(
      new THREE.BoxGeometry(116, 0.12, 16),
      new THREE.MeshStandardMaterial({ map: asphaltTex, roughness: 0.88 })
    );
    northLot.position.set(0, 0.01, -41.5);
    northLot.receiveShadow = true;
    this.scene.add(northLot);

    // Parking stall lines + iconic yellow concrete wheel bumpers
    const lineMat = new THREE.MeshBasicMaterial({ color: '#E8ECEF' });
    const yellowBumperMat = new THREE.MeshStandardMaterial({ color: '#F2C200', roughness: 0.55 });
    const blueSpotMat = new THREE.MeshBasicMaterial({ color: '#1E6FD9' });

    const stallXs: number[] = [];
    for (let x = -54; x <= 30; x += 3.6) {
      if (Math.abs(x - 4) < 5.5 || Math.abs(x + 36) < 4.5) continue;
      stallXs.push(x);
    }

    stallXs.forEach((x, idx) => {
      const line1 = new THREE.Mesh(new THREE.PlaneGeometry(0.14, 4.6), lineMat);
      line1.rotation.x = -Math.PI / 2;
      line1.position.set(x - 1.8, 0.105, 23.2);
      this.scene.add(line1);

      const bumper = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.22, 0.34), yellowBumperMat);
      bumper.position.set(x, 0.18, 21.1);
      bumper.castShadow = true;
      this.scene.add(bumper);

      if (idx === 4 || idx === 11 || idx === 12) {
        const bluePad = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 3.6), blueSpotMat);
        bluePad.rotation.x = -Math.PI / 2;
        bluePad.position.set(x, 0.102, 23.2);
        this.scene.add(bluePad);
      }

      const line2 = new THREE.Mesh(new THREE.PlaneGeometry(0.14, 4.6), lineMat);
      line2.rotation.x = -Math.PI / 2;
      line2.position.set(x - 1.8, 0.105, 33.4);
      this.scene.add(line2);
    });

    // Pedestrian Zebra Crossings into Pórtico Principal, Chedraui & Paseo Gastronómico
    for (const cx of [-36, 4, 35]) {
      for (let s = -2.0; s <= 2.0; s += 0.9) {
        const stripe = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 3.2), lineMat);
        stripe.rotation.x = -Math.PI / 2;
        stripe.position.set(cx + s, 0.108, 20.9);
        this.scene.add(stripe);
      }
    }

    // Parked stylized cars strictly centered in parking stalls (ZERO tree/curb overlap!)
    const carColors = ['#F2F4F7', '#2B3137', '#7A8694', '#A62828', '#234C7A', '#C8C2B8', '#1F3B2E'];
    const parkedNorth = [-50.4, -46.8, -28.8, -25.2, -18.0, -10.8, -7.2, 14.4, 18.0, 25.2];
    parkedNorth.forEach((px, i) => {
      const car = this.createStylizedCar(carColors[i % carColors.length], false);
      car.position.set(px, 0.11, 23.3);
      car.rotation.y = Math.PI;
      this.scene.add(car);
    });
    const parkedSouth = [-48.6, -27.0, -14.4, -7.2, 14.4, 21.6, 28.8];
    parkedSouth.forEach((px, i) => {
      const car2 = this.createStylizedCar(carColors[(i + 3) % carColors.length], false);
      car2.position.set(px, 0.11, 33.4);
      car2.rotation.y = 0;
      this.scene.add(car2);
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

    const frontSidewalk = new THREE.Mesh(
      new THREE.BoxGeometry(156, 0.24, 2.8),
      new THREE.MeshStandardMaterial({ color: '#E4DFD4', roughness: 0.85 })
    );
    frontSidewalk.position.set(0, 0.05, 38.0);
    frontSidewalk.receiveShadow = true;
    this.scene.add(frontSidewalk);

    // ======================== MONUMENTAL AV. MÉXICO TOTEM ========================
    const totemGroup = new THREE.Group();
    totemGroup.position.set(-16.5, 0.15, 38.0);

    const totemBase = new THREE.Mesh(
      new THREE.BoxGeometry(4.4, 1.0, 1.5),
      new THREE.MeshStandardMaterial({ color: '#393E42', roughness: 0.65 })
    );
    totemBase.position.y = 0.5;
    totemBase.castShadow = true;
    totemGroup.add(totemBase);

    const totemTex = createTotemTexture();
    const totemBody = this.createSignBox(3.7, 9.6, 0.88, totemTex, '#272C2E', {
      dayEmissive: 0.18,
      nightEmissive: 1.35,
      doubleSided: true,
    });
    totemBody.position.y = 5.8;
    totemBody.castShadow = true;
    totemGroup.add(totemBody);

    const crownMat = new THREE.MeshStandardMaterial({
      color: '#00AB1A',
      emissive: '#00E626',
      emissiveIntensity: 0.4,
    });
    this.registerNightEmissive(crownMat, 0.35, 2.2);
    const totemCrown = new THREE.Mesh(new THREE.BoxGeometry(3.9, 0.34, 1.02), crownMat);
    totemCrown.position.y = 10.75;
    totemGroup.add(totemCrown);
    this.scene.add(totemGroup);

    // Illuminated Streetlamps along Av. México & Parking Sidewalk with REAL night PointLights!
    const lampXs = [-52, -32, -10, 12, 30, 52];
    lampXs.forEach((lx, i) => {
      this.addStreetLamp(lx, 37.6, i % 2 === 0);
      this.addStreetLamp(lx, 48.1, i % 2 === 1);
    });
  }

  private addStreetLamp(x: number, z: number, withPointLight: boolean) {
    const poleMat = new THREE.MeshStandardMaterial({ color: '#2E3438', metalness: 0.65, roughness: 0.35 });
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.16, 6.2, 8), poleMat);
    pole.position.set(x, 3.1, z);
    pole.castShadow = true;
    this.scene.add(pole);

    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.12, 1.25), poleMat);
    arm.position.set(x, 6.1, z - 0.5);
    this.scene.add(arm);

    const bulbMat = new THREE.MeshStandardMaterial({
      color: '#FFFDF0',
      emissive: '#FFD685',
      emissiveIntensity: 0.25,
      roughness: 0.2,
    });
    this.registerNightEmissive(bulbMat, 0.2, 3.6);
    const bulb = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.18, 0.8), bulbMat);
    bulb.position.set(x, 6.0, z - 0.95);
    this.scene.add(bulb);

    if (withPointLight) {
      const pLight = new THREE.PointLight('#FFD27D', 0, 28, 1.45);
      pLight.position.set(x, 5.4, z - 0.95);
      this.scene.add(pLight);
      this.registerNightPointLight(pLight, 10, 28);
    }
  }

  /**
   * Architectural glowing blueprint overlay of Planta Baja visible ONLY when inspecting Sótano · Cine,
   * so cross-floor 3D routes from Pórtico Principal down into Cinépolis visually align with the building above!
   */
  private buildSotanoBlueprintOverlay() {
    const lineMat = new THREE.LineBasicMaterial({
      color: '#34D399',
      transparent: true,
      opacity: 0.42,
    });

    const addRectOutline = (cx: number, cz: number, w: number, d: number, y = 0.08) => {
      const pts = [
        new THREE.Vector3(cx - w / 2, y, cz - d / 2),
        new THREE.Vector3(cx + w / 2, y, cz - d / 2),
        new THREE.Vector3(cx + w / 2, y, cz + d / 2),
        new THREE.Vector3(cx - w / 2, y, cz + d / 2),
        new THREE.Vector3(cx - w / 2, y, cz - d / 2),
      ];
      const geo = new THREE.BufferGeometry().setFromPoints(pts);
      this.sotanoBlueprintGroup.add(new THREE.Line(geo, lineMat));
    };

    // Main building perimeter & Atrium footprint & Pórtico Principal landing
    addRectOutline(4, -5.8, 57, 43.5);
    addRectOutline(4, -3.0, 24.4, 14.8); // Atrium outline
    addRectOutline(4, 17.6, 9.0, 3.4); // Pórtico Principal entrance threshold
    addRectOutline(-41.5, -1.0, 29, 30); // Chedraui footprint
  }

  /**
   * NIVEL SUBTERRÁNEO / SÓTANO (Y = -5.4 to Y = -0.15)
   * Clean zero-collision layout:
   * - Cinépolis Subterráneo (Local D-8): X = -15.5..+9.5, Z = -25.5..-13.0 (marquee at Z = -13.2, Taquilla at -16.2, Salas 1-4 at -22.2)
   * - Descending Escalators cleanly at X = +10.6, Z = -6.2 -> -11.4 landing into wide open foyer!
   * - Estacionamiento Subterráneo: X = -46..-17.5, Z = -25..+5 with ZERO cars on green crosswalk or clipping pillars/walls!
   */
  private buildUndergroundLevel() {
    const asphaltTex = createAsphaltTexture(8, 6);
    const floorY = -5.4;

    // Retaining walls framing excavation pit (X: -47..+16, Z: -28..+7)
    const wallMat = new THREE.MeshStandardMaterial({ color: '#242A33', roughness: 0.88 });
    const addRetainingWall = (x: number, z: number, w: number, d: number) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, 5.4, d), wallMat);
      m.position.set(x, floorY + 2.65, z);
      m.receiveShadow = true;
      this.undergroundGroup.add(m);
    };
    addRetainingWall(-15.5, -27.8, 63.4, 0.6);
    addRetainingWall(-15.5, 6.8, 63.4, 0.6);
    addRetainingWall(-46.8, -10.5, 0.6, 35.2);
    addRetainingWall(15.8, -10.5, 0.6, 35.2);

    const baseSlab = new THREE.Mesh(
      new THREE.BoxGeometry(63.4, 0.3, 35.2),
      new THREE.MeshStandardMaterial({ map: asphaltTex, color: '#242A33', roughness: 0.85 })
    );
    baseSlab.position.set(-15.5, floorY - 0.15, -10.5);
    baseSlab.receiveShadow = true;
    this.undergroundGroup.add(baseSlab);

    // ======================== CINÉPOLIS SUBTERRÁNEO (LOCAL D-8) ========================
    const cineGroup = new THREE.Group();

    const foyerFloor = new THREE.Mesh(
      new THREE.BoxGeometry(31.0, 0.14, 20.0),
      new THREE.MeshStandardMaterial({ color: '#141E30', roughness: 0.35, metalness: 0.2 })
    );
    foyerFloor.position.set(-0.2, floorY + 0.08, -17.4);
    foyerFloor.receiveShadow = true;
    foyerFloor.userData.storeId = 'cinepolis';
    this.pickableMeshes.push(foyerFloor);
    cineGroup.add(foyerFloor);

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

    const foyerEdgeSouth = new THREE.Mesh(new THREE.BoxGeometry(31.0, 0.16, 0.35), goldStripMat);
    foyerEdgeSouth.position.set(-0.2, floorY + 0.12, -7.6);
    cineGroup.add(foyerEdgeSouth);

    // Illuminated Grand Cinépolis Subterranean Marquee Arch (completely clear of Escalator at X=+10.6!)
    const cineSignTex = createSignTexture({
      title: 'Cinépolis',
      style: 'cinepolis',
      width: 1024,
      height: 300,
    });
    const marqueeHeader = this.createSignBox(14.0, 2.35, 0.55, cineSignTex, '#072259', {
      alwaysLit: true,
      nightEmissive: 0.95,
      doubleSided: true,
    });
    marqueeHeader.position.set(-3.0, floorY + 3.85, -13.2);
    marqueeHeader.userData.storeId = 'cinepolis';
    this.pickableMeshes.push(marqueeHeader);
    cineGroup.add(marqueeHeader);

    for (const cx of [-9.8, 3.8]) {
      const col = new THREE.Mesh(new THREE.BoxGeometry(0.85, 4.7, 0.85), cobaltMat);
      col.position.set(cx, floorY + 2.35, -13.2);
      cineGroup.add(col);
    }

    // Taquilla & Dulcería Central Counter Island (Z = -16.4)
    const counterBase = new THREE.Mesh(
      new THREE.BoxGeometry(7.8, 1.35, 2.2),
      new THREE.MeshStandardMaterial({ color: '#1B3A7A', roughness: 0.4 })
    );
    counterBase.position.set(-3.0, floorY + 0.72, -16.4);
    counterBase.userData.storeId = 'cinepolis';
    this.pickableMeshes.push(counterBase);
    cineGroup.add(counterBase);
    this.addWalkCollider(-1, -3.0, -16.4, 7.8, 2.2);

    const counterTop = new THREE.Mesh(new THREE.BoxGeometry(8.1, 0.18, 2.45), goldStripMat);
    counterTop.position.set(-3.0, floorY + 1.44, -16.4);
    cineGroup.add(counterTop);

    const dulceriaSignTex = createSignTexture({
      title: 'TAQUILLA · DULCERÍA',
      subtitle: 'SALAS SUBTERRÁNEAS · LOCAL D-8',
      bg: '#082052',
      fg: '#FFFFFF',
      accent: '#F6C23E',
    });
    const dulceriaBanner = this.createSignBox(7.2, 1.1, 0.24, dulceriaSignTex, '#082052', {
      alwaysLit: true,
      nightEmissive: 0.9,
      doubleSided: true,
    });
    dulceriaBanner.position.set(-3.0, floorY + 3.25, -16.4);
    cineGroup.add(dulceriaBanner);

    // 4 Sloped Stadium-Seating Movie Auditoriums (Salas 1 - 4) cleanly along North wall (Z = -23.0)
    const salaWallMat = new THREE.MeshStandardMaterial({ color: '#0C1E42', roughness: 0.55 });
    const seatRowMat = new THREE.MeshStandardMaterial({ color: '#9F1D2C', roughness: 0.75 });
    const screenMat = new THREE.MeshStandardMaterial({
      color: '#E6F2FF',
      emissive: '#7DB8FF',
      emissiveIntensity: 1.05,
    });

    for (let i = 0; i < 4; i++) {
      const sx = -12.6 + i * 6.8; // spans -15.8 to +11.0 (completely clear of escalator at Z=-6.2..-11.4!)
      const salaGroup = new THREE.Group();
      salaGroup.position.set(sx, floorY, -23.0);

      const backW = new THREE.Mesh(new THREE.BoxGeometry(6.2, 4.3, 0.35), salaWallMat);
      backW.position.set(0, 2.15, -3.8);
      backW.userData.storeId = 'cinepolis';
      this.pickableMeshes.push(backW);
      salaGroup.add(backW);

      for (const sideX of [-3.0, 3.0]) {
        const sideW = new THREE.Mesh(new THREE.BoxGeometry(0.3, 4.3, 7.6), salaWallMat);
        sideW.position.set(sideX, 2.15, 0);
        sideW.userData.storeId = 'cinepolis';
        this.pickableMeshes.push(sideW);
        salaGroup.add(sideW);
      }

      const screen = new THREE.Mesh(new THREE.BoxGeometry(4.8, 2.3, 0.14), screenMat);
      screen.position.set(0, 2.2, -3.55);
      salaGroup.add(screen);

      for (let r = 0; r < 5; r++) {
        const row = new THREE.Mesh(new THREE.BoxGeometry(4.5, 0.45 + r * 0.24, 0.7), seatRowMat);
        row.position.set(0, 0.26 + r * 0.21, -1.5 + r * 1.1);
        row.userData.storeId = 'cinepolis';
        this.pickableMeshes.push(row);
        salaGroup.add(row);
      }

      const salaArch = new THREE.Mesh(new THREE.BoxGeometry(6.2, 0.3, 0.3), goldStripMat);
      salaArch.position.set(0, 4.2, 3.7);
      salaGroup.add(salaArch);

      const salaBadgeTex = createSignTexture({
        title: `SALA ${i + 1}`,
        bg: '#0A2C70',
        fg: '#F6C23E',
        accent: '#F6C23E',
        width: 512,
        height: 160,
      });
      const salaSign = this.createSignBox(3.0, 0.82, 0.22, salaBadgeTex, '#0A2C70', {
        alwaysLit: true,
        nightEmissive: 0.9,
      });
      salaSign.position.set(0, 3.65, 3.85);
      salaGroup.add(salaSign);

      cineGroup.add(salaGroup);
    }

    const cineHl = this.createHighlightBox(28.0, 4.6, 15.0, [-2.4, floorY + 2.3, -19.5]);
    this.storeHighlightMesh.set('cinepolis', cineHl);
    cineGroup.add(cineHl);

    const cineFoyerLight = new THREE.PointLight('#7CB6FF', 28, 40, 1.35);
    cineFoyerLight.position.set(-3.0, floorY + 4.4, -15.0);
    this.undergroundGroup.add(cineFoyerLight);

    const cineWarmLight = new THREE.PointLight('#FFD082', 22, 34, 1.35);
    cineWarmLight.position.set(6.5, floorY + 4.0, -12.0);
    this.undergroundGroup.add(cineWarmLight);

    this.undergroundGroup.add(cineGroup);

    // ======================== ESTACIONAMIENTO SUBTERRÁNEO (ZERO CAR/PILLAR OVERLAPS!) ========================
    const lineMat = new THREE.MeshBasicMaterial({ color: '#CFD8E3' });
    const safetyYellowMat = new THREE.MeshStandardMaterial({ color: '#F2C200', roughness: 0.5 });
    const colConcreteMat = new THREE.MeshStandardMaterial({ color: '#4B5563', roughness: 0.85 });

    // Green pedestrian walkway cleanly running along Z = -10.5 (width 2.2 -> Z: -11.6 .. -9.4)
    const pedStrip = new THREE.Mesh(
      new THREE.PlaneGeometry(28, 2.2),
      new THREE.MeshBasicMaterial({ color: '#00AB1A', transparent: true, opacity: 0.45 })
    );
    pedStrip.rotation.x = -Math.PI / 2;
    pedStrip.position.set(-30.5, floorY + 0.05, -10.5);
    this.undergroundGroup.add(pedStrip);

    // Parking stall striping & cars STRICTLY OUTSIDE the green pedestrian walkway & pillars!
    const uCarPalette = ['#E2E8F0', '#334155', '#1E3A8A', '#991B1B', '#0F766E', '#64748B'];
    // North bay row (Z = -17.5, cars facing South toward drive aisle Z = -13.5)
    const northBayXs = [-42.5, -38.5, -31.5, -27.5, -20.5];
    northBayXs.forEach((bx, idx) => {
      const line = new THREE.Mesh(new THREE.PlaneGeometry(0.14, 4.6), lineMat);
      line.rotation.x = -Math.PI / 2;
      line.position.set(bx - 1.9, floorY + 0.04, -17.5);
      this.undergroundGroup.add(line);

      if (idx !== 2) {
        const car = this.createStylizedCar(uCarPalette[idx % uCarPalette.length], false);
        car.position.set(bx, floorY + 0.05, -17.5);
        car.rotation.y = 0;
        this.undergroundGroup.add(car);
      }
    });

    // South bay row (Z = +1.5, cars facing North toward wide drive aisle Z = -4.5)
    const southBayXs = [-42.5, -38.5, -31.5, -27.5, -20.5];
    southBayXs.forEach((bx, idx) => {
      const line = new THREE.Mesh(new THREE.PlaneGeometry(0.14, 4.6), lineMat);
      line.rotation.x = -Math.PI / 2;
      line.position.set(bx - 1.9, floorY + 0.04, 1.5);
      this.undergroundGroup.add(line);

      if (idx !== 1) {
        const car = this.createStylizedCar(uCarPalette[(idx + 2) % uCarPalette.length], false);
        car.position.set(bx, floorY + 0.05, 1.5);
        car.rotation.y = Math.PI;
        this.undergroundGroup.add(car);
      }
    });

    // Concrete structural pillars cleanly placed on divider strips (ZERO car/sign collision!)
    for (const px of [-35.0, -24.0]) {
      for (const pz of [-17.5, -6.8, 1.5]) {
        const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.85, 5.1, 0.85), colConcreteMat);
        pillar.position.set(px, floorY + 2.55, pz);
        this.undergroundGroup.add(pillar);

        const band = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.6, 0.92), safetyYellowMat);
        band.position.set(px, floorY + 1.2, pz);
        this.undergroundGroup.add(band);
      }
    }

    // Unobstructed, uncropped Underground Garage Sign mounted on North Wall!
    const garageSignTex = createSignTexture({
      title: 'ESTACIONAMIENTO SUBTERRÁNEO',
      subtitle: 'ACCESO DIRECTO A CINÉPOLIS Y ATRIO CENTRAL →',
      bg: '#1E293B',
      fg: '#FFFFFF',
      accent: '#00E626',
      width: 1200,
      height: 240,
    });
    const garageSign = this.createSignBox(12.4, 1.65, 0.3, garageSignTex, '#0F172A', {
      alwaysLit: true,
      nightEmissive: 0.82,
    });
    garageSign.position.set(-31.0, floorY + 3.85, -24.8);
    this.undergroundGroup.add(garageSign);

    const garageLight = new THREE.PointLight('#E2EEFF', 20, 42, 1.45);
    garageLight.position.set(-31.0, floorY + 4.3, -8.5);
    this.undergroundGroup.add(garageLight);

    // ======================== DESCENDING ESCALATOR (CLEANLY AT X = +10.6, Z = -6.2 -> -11.4) ========================
    const escGroup = new THREE.Group();
    escGroup.position.set(10.6, floorY + 2.7, -8.8);
    const escMetal = new THREE.MeshStandardMaterial({ color: '#4B5563', metalness: 0.65, roughness: 0.35 });
    const escGlass = new THREE.MeshStandardMaterial({
      color: '#7DD3FC',
      transparent: true,
      opacity: 0.38,
      roughness: 0.1,
    });

    const escLen = 7.4;
    const escAngle = Math.atan2(5.2, 5.2);
    const escRamp = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.42, escLen), escMetal);
    escRamp.rotation.x = escAngle;
    escGroup.add(escRamp);

    for (const bx of [-1.15, 1.15]) {
      const bal = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.0, escLen), escGlass);
      bal.position.set(bx, 0.58, 0);
      bal.rotation.x = escAngle;
      escGroup.add(bal);

      const rail = new THREE.Mesh(
        new THREE.BoxGeometry(0.12, 0.1, escLen + 0.3),
        new THREE.MeshStandardMaterial({ color: '#0D3C96', emissive: '#1D5FD6', emissiveIntensity: 0.65 })
      );
      rail.position.set(bx, 1.12, 0);
      rail.rotation.x = escAngle;
      escGroup.add(rail);
    }
    this.undergroundGroup.add(escGroup);

    // Cobalt "↓ Cinépolis · SUBTERRÁNEO" Descent Portal on Planta Baja (North-East Atrium, CLEAR of Eventos stage!)
    const descentPortal = new THREE.Group();
    descentPortal.position.set(10.6, 0.3, -6.2);

    const portalSignTex = createSignTexture({
      title: '↓ Cinépolis · SUBTERRÁNEO',
      subtitle: 'BAJADA A SALAS DE CINE Y ESTACIONAMIENTO',
      bg: '#0A2E75',
      fg: '#FFFFFF',
      accent: '#F6C23E',
      width: 1100,
      height: 240,
    });
    const pArch = this.createSignBox(5.6, 1.35, 0.36, portalSignTex, '#072259', {
      dayEmissive: 0.38,
      nightEmissive: 1.4,
      doubleSided: true,
    });
    pArch.position.set(0, 3.45, 0);
    pArch.userData.storeId = 'cinepolis';
    this.pickableMeshes.push(pArch);
    descentPortal.add(pArch);

    for (const px of [-2.6, 2.6]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.3, 3.9, 0.3), cobaltMat);
      post.position.set(px, 1.95, 0);
      descentPortal.add(post);
    }

    const wellGlow = new THREE.Mesh(
      new THREE.BoxGeometry(2.8, 0.12, 3.4),
      new THREE.MeshStandardMaterial({
        color: '#0B2454',
        emissive: '#1D5FD6',
        emissiveIntensity: 0.65,
      })
    );
    wellGlow.position.set(0, 0.04, -1.6);
    wellGlow.userData.storeId = 'cinepolis';
    this.pickableMeshes.push(wellGlow);
    descentPortal.add(wellGlow);

    this.groundFloorGroup.add(descentPortal);
  }

  /**
   * WEST ANCHOR — Chedraui Selecto (Local F) at X = -41.5, Z = -1.0 (30m x 30m)
   */
  private buildChedrauiSelectoWing() {
    const group = new THREE.Group();
    const stuccoTex = createStuccoTexture('#ECE6DA', 3, 2);
    const woodSlatsTex = createWoodSlatsTexture(2, 1);

    const mainBody = new THREE.Mesh(
      new THREE.BoxGeometry(29, 8.8, 30),
      new THREE.MeshStandardMaterial({ map: stuccoTex, color: '#E8E2D6', roughness: 0.82 })
    );
    mainBody.position.set(-41.5, 4.5, -1.0);
    mainBody.castShadow = true;
    mainBody.receiveShadow = true;
    mainBody.userData.storeId = 'chedraui-selecto';
    this.pickableMeshes.push(mainBody);
    this.addWalkCollider(0, -41.5, -1.0, 29, 30);
    group.add(mainBody);

    // Champagne-taupe architectural fascia band
    const champagneBand = new THREE.Mesh(
      new THREE.BoxGeometry(15.2, 4.4, 0.7),
      new THREE.MeshStandardMaterial({ color: '#BEA78B', roughness: 0.55, metalness: 0.18 })
    );
    champagneBand.position.set(-48.4, 6.3, 14.25);
    champagneBand.castShadow = true;
    group.add(champagneBand);

    // Rooftop backlit "CHEDRAUI" framed sign (ZERO top-face stretching!)
    const roofSignTex = createSignTexture({
      title: 'CHEDRAUI',
      bg: '#16458C',
      fg: '#FFFFFF',
      accent: '#FF981A',
      width: 1024,
      height: 220,
    });
    const roofSign = this.createSignBox(13.0, 2.25, 0.45, roofSignTex, '#123166', {
      dayEmissive: 0.22,
      nightEmissive: 1.35,
    });
    roofSign.position.set(-48.4, 9.9, 14.2);
    roofSign.castShadow = true;
    group.add(roofSign);

    // Charcoal portal frame
    const charcoalMat = new THREE.MeshStandardMaterial({ color: '#42484F', roughness: 0.62, metalness: 0.15 });
    const portalLeft = new THREE.Mesh(new THREE.BoxGeometry(1.3, 11.4, 2.3), charcoalMat);
    portalLeft.position.set(-41.6, 5.8, 14.8);
    portalLeft.castShadow = true;
    group.add(portalLeft);

    const portalRight = new THREE.Mesh(new THREE.BoxGeometry(1.3, 11.4, 2.3), charcoalMat);
    portalRight.position.set(-30.6, 5.8, 14.8);
    portalRight.castShadow = true;
    group.add(portalRight);

    const portalTop = new THREE.Mesh(new THREE.BoxGeometry(12.3, 1.3, 2.4), charcoalMat);
    portalTop.position.set(-36.1, 11.0, 14.8);
    portalTop.castShadow = true;
    group.add(portalTop);

    const portalMidBeam = new THREE.Mesh(new THREE.BoxGeometry(11.0, 0.78, 2.1), charcoalMat);
    portalMidBeam.position.set(-36.1, 4.4, 14.7);
    group.add(portalMidBeam);

    // Warm terracotta wood slat sign panel ("Selecto CHEDRAUI")
    const chedrauiSignTex = createSignTexture({
      title: 'Selecto CHEDRAUI',
      style: 'chedraui',
      width: 1024,
      height: 512,
    });
    const slatsPanel = this.createSignBox(9.8, 5.6, 0.45, chedrauiSignTex, '#633219', {
      dayEmissive: 0.2,
      nightEmissive: 1.25,
      emissiveTint: '#FFD9B3',
    });
    slatsPanel.position.set(-36.1, 7.6, 14.45);
    slatsPanel.userData.storeId = 'chedraui-selecto';
    this.pickableMeshes.push(slatsPanel);
    group.add(slatsPanel);

    const sideSlats = new THREE.Mesh(
      new THREE.BoxGeometry(0.4, 5.4, 12),
      new THREE.MeshStandardMaterial({ map: woodSlatsTex, roughness: 0.68 })
    );
    sideSlats.position.set(-26.9, 6.6, 6);
    group.add(sideSlats);

    // Bright Golden-Yellow PICK UP arch + sliding glass doors
    const pickUpYellowMat = new THREE.MeshStandardMaterial({
      color: '#F2C200',
      emissive: '#E0A800',
      emissiveIntensity: 0.12,
      roughness: 0.4,
    });
    this.registerNightEmissive(pickUpYellowMat, 0.1, 0.65);

    const pickUpTop = new THREE.Mesh(new THREE.BoxGeometry(9.6, 0.6, 0.7), pickUpYellowMat);
    pickUpTop.position.set(-36.1, 3.7, 14.2);
    group.add(pickUpTop);

    const pickUpLeft = new THREE.Mesh(new THREE.BoxGeometry(1.05, 3.6, 0.7), pickUpYellowMat);
    pickUpLeft.position.set(-40.3, 2.0, 14.2);
    group.add(pickUpLeft);

    const pickUpGlassTex = createStorefrontWindowTexture('#F2C200');
    const slidingDoors = this.createSignBox(8.0, 3.25, 0.3, pickUpGlassTex, '#252B2E', {
      dayEmissive: 0.18,
      nightEmissive: 1.15,
      emissiveTint: '#FFF2D1',
    });
    slidingDoors.position.set(-35.6, 1.85, 14.05);
    slidingDoors.userData.storeId = 'chedraui-selecto';
    this.pickableMeshes.push(slidingDoors);
    group.add(slidingDoors);

    const slateMat = new THREE.MeshStandardMaterial({ color: '#393E44', roughness: 0.75 });
    for (let i = 0; i < 3; i++) {
      const step = new THREE.Mesh(new THREE.BoxGeometry(12.0, 0.22, 0.9), slateMat);
      step.position.set(-36.1, 0.14 + (2 - i) * 0.18, 15.2 + i * 0.55);
      step.receiveShadow = true;
      group.add(step);
    }

    const railMat = new THREE.MeshStandardMaterial({ color: '#F5F7FA', metalness: 0.4, roughness: 0.35 });
    const rampRail = new THREE.Mesh(new THREE.BoxGeometry(9.4, 0.12, 0.12), railMat);
    rampRail.position.set(-47.5, 1.25, 16.0);
    rampRail.rotation.z = 0.05;
    group.add(rampRail);
    for (let rx = -52; rx <= -43; rx += 2.2) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 1.15, 6), railMat);
      post.position.set(rx, 0.65, 16.0);
      group.add(post);
    }

    const hl = this.createHighlightBox(29.6, 9.2, 30.6, [-41.5, 4.6, -1.0]);
    this.storeHighlightMesh.set('chedraui-selecto', hl);
    group.add(hl);

    const pLight = new THREE.PointLight('#FFBE6B', 0, 28, 1.5);
    pLight.position.set(-36.1, 4.2, 16.8);
    this.scene.add(pLight);
    this.registerNightPointLight(pLight, 14, 34);

    this.groundFloorGroup.add(group);
  }

  /**
   * CENTRAL TWO-STORY GALLERY & OPEN ATRIUM (X: -24..+32, Z: -27.5..+15.5)
   * - Exact zero-collision 8 Atrium columns
   * - Clean Mezzanine railing cutouts for West & East escalators
   * - Full enclosed rear/side architectural walls with real doorways
   * - Unobstructed Zona A front signs + single crisp Pórtico Principal canopy sign
   * - Roof slabs registered in occluderMeshes so clicking closed roof NEVER selects hidden stores!
   */
  private buildCentralMallStructure() {
    const stuccoTex = createStuccoTexture('#F3EFE6', 4, 2);
    const floorTex = createFloorTileTexture(15, 13);
    const wallMat = new THREE.MeshStandardMaterial({ map: stuccoTex, color: '#F5F1E8', roughness: 0.82 });
    const darkTrimMat = new THREE.MeshStandardMaterial({ color: '#272C2F', roughness: 0.48, metalness: 0.28 });
    const warmSandMat = new THREE.MeshStandardMaterial({ color: '#D8C3A5', roughness: 0.72 });

    // ==================== PLANTA BAJA FLOOR & ENCLOSING PERIMETER WALLS ====================
    const pbFloor = new THREE.Mesh(
      new THREE.BoxGeometry(57.5, 0.28, 43.5),
      new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.55 })
    );
    pbFloor.position.set(4, 0.16, -5.8);
    pbFloor.receiveShadow = true;
    this.groundFloorGroup.add(pbFloor);

    // Enclosed North Rear Wall (Planta Baja, leaving Pórtico Suburbia open X: 0..8!)
    const pbNorthWallW = new THREE.Mesh(new THREE.BoxGeometry(24.5, 5.0, 0.6), wallMat);
    pbNorthWallW.position.set(-12.2, 2.7, -27.2);
    pbNorthWallW.castShadow = true;
    this.groundFloorGroup.add(pbNorthWallW);
    this.occluderMeshes.push(pbNorthWallW);

    const pbNorthWallE = new THREE.Mesh(new THREE.BoxGeometry(24.5, 5.0, 0.6), wallMat);
    pbNorthWallE.position.set(20.2, 2.7, -27.2);
    pbNorthWallE.castShadow = true;
    this.groundFloorGroup.add(pbNorthWallE);
    this.occluderMeshes.push(pbNorthWallE);

    // Enclosed West Perimeter Wall (leaving open breeze passage at Z = 7..11 to Chedraui!)
    const pbWestWallN = new THREE.Mesh(new THREE.BoxGeometry(0.6, 5.0, 34.0), wallMat);
    pbWestWallN.position.set(-24.3, 2.7, -10.2);
    this.groundFloorGroup.add(pbWestWallN);
    this.occluderMeshes.push(pbWestWallN);

    // Enclosed East Perimeter Wall (leaving open passage at Z = 6.2..10.4 to Paseo Gastronómico!)
    const pbEastWallN = new THREE.Mesh(new THREE.BoxGeometry(0.6, 5.0, 33.4), wallMat);
    pbEastWallN.position.set(32.3, 2.7, -10.5);
    this.groundFloorGroup.add(pbEastWallN);
    this.occluderMeshes.push(pbEastWallN);

    // Atrium Floor Medallion & Central Cantera Fountain (X = 4, Z = -2.5)
    const floorDisc = new THREE.Mesh(
      new THREE.CylinderGeometry(5.2, 5.2, 0.05, 36),
      new THREE.MeshStandardMaterial({ color: '#DFD2BD', roughness: 0.6 })
    );
    floorDisc.position.set(4, 0.31, -2.5);
    floorDisc.receiveShadow = true;
    this.groundFloorGroup.add(floorDisc);

    const fountainGroup = new THREE.Group();
    fountainGroup.position.set(4, 0.32, -2.5);
    this.addWalkCollider(0, 4, -2.5, 6.2, 6.2, 0.35);

    const basinOuter = new THREE.Mesh(
      new THREE.CylinderGeometry(2.75, 2.95, 0.72, 32),
      new THREE.MeshStandardMaterial({ color: '#D7C4A8', roughness: 0.7 })
    );
    basinOuter.position.y = 0.36;
    basinOuter.castShadow = true;
    basinOuter.receiveShadow = true;
    fountainGroup.add(basinOuter);

    const waterDisk = new THREE.Mesh(
      new THREE.CylinderGeometry(2.38, 2.38, 0.12, 32),
      new THREE.MeshStandardMaterial({
        color: '#2FB3B8',
        emissive: '#0B5D63',
        emissiveIntensity: 0.25,
        roughness: 0.12,
        metalness: 0.2,
        transparent: true,
        opacity: 0.88,
      })
    );
    waterDisk.position.y = 0.62;
    fountainGroup.add(waterDisk);

    for (let r = 0; r < 2; r++) {
      const ring = new THREE.Mesh(
        new THREE.RingGeometry(0.4, 0.54, 28),
        new THREE.MeshBasicMaterial({ color: '#D4FAFF', transparent: true, opacity: 0.7, side: THREE.DoubleSide })
      );
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.71;
      ring.userData.phase = r * Math.PI;
      this.fountainRings.push(ring);
      fountainGroup.add(ring);
    }

    const tier1 = new THREE.Mesh(
      new THREE.CylinderGeometry(0.42, 0.58, 1.35, 16),
      new THREE.MeshStandardMaterial({ color: '#CBB696', roughness: 0.68 })
    );
    tier1.position.y = 1.02;
    tier1.castShadow = true;
    fountainGroup.add(tier1);

    const bowl = new THREE.Mesh(
      new THREE.CylinderGeometry(1.1, 0.48, 0.4, 20),
      new THREE.MeshStandardMaterial({ color: '#D7C4A8', roughness: 0.68 })
    );
    bowl.position.y = 1.62;
    bowl.castShadow = true;
    fountainGroup.add(bowl);

    const dropMat = new THREE.MeshBasicMaterial({ color: '#E0FAFF', transparent: true, opacity: 0.8 });
    for (let i = 0; i < 10; i++) {
      const d = new THREE.Mesh(new THREE.SphereGeometry(0.085, 6, 6), dropMat);
      d.userData.angle = (i / 10) * Math.PI * 2;
      d.userData.phase = i * 0.62;
      this.fountainDroplets.push(d);
      fountainGroup.add(d);
    }
    this.groundFloorGroup.add(fountainGroup);

    // Community / Lotería Event Stage cleanly positioned at North-West Atrium (X = -1.6, Z = -8.4), ZERO conflict with Cinépolis Portal at X = +10.6!
    const stageGroup = new THREE.Group();
    stageGroup.position.set(-1.6, 0.3, -8.4);
    this.addWalkCollider(0, -1.6, -8.4, 6.4, 3.2, 0.25);

    const stageDeck = new THREE.Mesh(
      new THREE.BoxGeometry(6.4, 0.42, 3.0),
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
      width: 1100,
      height: 280,
    });
    const stageBackdrop = this.createSignBox(5.8, 2.0, 0.22, eventBannerTex, '#102617', {
      dayEmissive: 0.2,
      nightEmissive: 1.0,
      doubleSided: true,
    });
    stageBackdrop.position.set(0, 1.45, -1.25);
    stageBackdrop.castShadow = true;
    stageGroup.add(stageBackdrop);
    this.groundFloorGroup.add(stageGroup);

    // Benches around Atrium (clear of walkways!)
    const benchCoords: Array<[number, number, number]> = [
      [-1.0, 2.2, 0],
      [9.0, 2.2, 0],
    ];
    benchCoords.forEach(([bx, bz, rot]) => {
      const bench = new THREE.Mesh(
        new THREE.BoxGeometry(2.6, 0.52, 0.85),
        new THREE.MeshStandardMaterial({ color: '#9C734B', roughness: 0.65 })
      );
      bench.position.set(bx, 0.56, bz);
      bench.rotation.y = rot;
      bench.castShadow = true;
      this.groundFloorGroup.add(bench);
    });

    // Exact 8 Atrium Perimeter Structural Columns (mathematically verified 0 store/escalator collisions!)
    const colPositions: Array<[number, number]> = [
      [-8.2, 4.4],
      [0.0, 4.4],
      [8.0, 4.4],
      [16.2, 4.4],
      [-8.2, -10.4],
      [0.0, -10.4],
      [8.0, -10.4],
      [16.2, -10.4],
    ];
    colPositions.forEach(([cx, cz]) => {
      const colLower = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.38, 4.85, 14), wallMat);
      colLower.position.set(cx, 2.7, cz);
      colLower.castShadow = true;
      this.groundFloorGroup.add(colLower);

      const colBase = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.44, 0.42, 14), darkTrimMat);
      colBase.position.set(cx, 0.48, cz);
      this.groundFloorGroup.add(colBase);

      const colUpper = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.34, 4.6, 14), wallMat);
      colUpper.position.set(cx, 7.65, cz);
      colUpper.castShadow = true;
      this.upperFloorGroup.add(colUpper);
    });

    // Dual Escalators cleanly aligned with Mezzanine opening gaps (NO columns, NO railings intersecting!)
    this.addEscalator(-9.0, -2.5, -1); // West escalator (-6.0 -> -12.0)
    this.addEscalator(17.0, -2.5, 1); // East escalator (+14.0 -> +20.0)

    // ==================== PÓRTICO PRINCIPAL AV. MÉXICO (SOUTH ENTRANCE, SINGLE CRISP SIGN!) ====================
    const portico = new THREE.Group();
    portico.position.set(4, 0, 15.6);

    const canopyShape = new THREE.Shape();
    canopyShape.moveTo(-6.2, 0);
    canopyShape.quadraticCurveTo(0, 2.4, 6.2, 0);
    canopyShape.lineTo(6.2, -2.6);
    canopyShape.lineTo(-6.2, -2.6);
    canopyShape.closePath();

    const canopyGeo = new THREE.ExtrudeGeometry(canopyShape, { depth: 0.48, bevelEnabled: false });
    canopyGeo.rotateX(Math.PI / 2);
    const canopy = new THREE.Mesh(
      canopyGeo,
      new THREE.MeshStandardMaterial({ color: '#FAF8F3', roughness: 0.48 })
    );
    canopy.position.set(0, 5.2, 2.0);
    canopy.castShadow = true;
    portico.add(canopy);

    const mainSignTex = createSignTexture({
      title: 'Plaza México',
      subtitle: 'LA PLAZA POR TRADICIÓN · AV. MÉXICO #3300',
      bg: '#F7F4EC',
      fg: '#152118',
      accent: '#00AB1A',
      withPlazaEmblem: true,
      width: 1280,
      height: 280,
    });
    const mainSign = this.createSignBox(10.8, 2.2, 0.5, mainSignTex, '#E5DFD3', {
      dayEmissive: 0.2,
      nightEmissive: 1.25,
    });
    mainSign.position.set(0, 6.45, 0.85);
    mainSign.castShadow = true;
    portico.add(mainSign);

    const potMat = new THREE.MeshStandardMaterial({
      color: '#FFF9E8',
      emissive: '#FFE09E',
      emissiveIntensity: 0.6,
    });
    this.registerNightEmissive(potMat, 0.55, 2.8);
    for (let px = -4.6; px <= 4.6; px += 1.84) {
      const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.08, 12), potMat);
      pot.position.set(px, 4.68, 1.2);
      portico.add(pot);
    }

    for (const sx of [-4.9, 4.9]) {
      const pCol = new THREE.Mesh(new THREE.BoxGeometry(0.75, 4.8, 0.75), darkTrimMat);
      pCol.position.set(sx, 2.4, 1.8);
      pCol.castShadow = true;
      portico.add(pCol);
    }

    const pSteps = new THREE.Mesh(
      new THREE.BoxGeometry(10.2, 0.26, 2.2),
      new THREE.MeshStandardMaterial({ color: '#393E44', roughness: 0.72 })
    );
    pSteps.position.set(0, 0.13, 1.2);
    pSteps.receiveShadow = true;
    portico.add(pSteps);

    this.groundFloorGroup.add(portico);

    const porticoLight = new THREE.PointLight('#FFE2A8', 0, 30, 1.5);
    porticoLight.position.set(4, 4.4, 17.8);
    this.scene.add(porticoLight);
    this.registerNightPointLight(porticoLight, 14, 34);

    // Subtle elevated architectural cornice ribbon ABOVE front Zona A signs (at Y = 5.1, NEVER blocking signs!)
    const corniceW = new THREE.Mesh(new THREE.BoxGeometry(22.2, 0.55, 0.9), warmSandMat);
    corniceW.position.set(-13.2, 5.15, 15.1);
    this.groundFloorGroup.add(corniceW);

    const corniceE = new THREE.Mesh(new THREE.BoxGeometry(23.6, 0.55, 0.9), warmSandMat);
    corniceE.position.set(20.6, 5.15, 15.1);
    this.groundFloorGroup.add(corniceE);

    // ==================== PÓRTICO SUBURBIA (NORTH ENTRANCE) ====================
    const northPortico = new THREE.Group();
    northPortico.position.set(4, 0, -27.5);
    const nArch = new THREE.Mesh(new THREE.BoxGeometry(9.6, 4.7, 1.4), darkTrimMat);
    nArch.position.set(0, 2.35, 0);
    nArch.castShadow = true;
    northPortico.add(nArch);
    const nCutout = new THREE.Mesh(
      new THREE.BoxGeometry(6.8, 3.6, 1.6),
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
    const northSign = this.createSignBox(8.6, 1.5, 0.35, northSignTex, '#121714', {
      dayEmissive: 0.2,
      nightEmissive: 1.15,
      doubleSided: true,
    });
    northSign.position.set(0, 5.4, -0.5);
    northSign.rotation.y = Math.PI;
    northPortico.add(northSign);
    this.groundFloorGroup.add(northPortico);

    // ==================== PLANTA ALTA (MEZZANINE SLABS, RAILINGS WITH ESCALATOR GAPS & WALLS) ====================
    const mezFloorMat = new THREE.MeshStandardMaterial({ map: floorTex, color: '#EFEAE0', roughness: 0.58 });
    const slabThickness = 0.48;
    const slabY = 5.14;

    const addMezzSlab = (x: number, z: number, w: number, d: number) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, slabThickness, d), mezFloorMat);
      m.position.set(x, slabY, z);
      m.castShadow = true;
      m.receiveShadow = true;
      this.upperFloorGroup.add(m);
    };

    // Exact Atrium void: X = -8.2 .. +16.2, Z = -10.4 .. +4.4
    addMezzSlab(4.0, 9.95, 57.0, 11.1); // South mezzanine (Z: 4.4..15.5)
    addMezzSlab(4.0, -18.95, 57.0, 17.1); // North mezzanine (Z: -27.5..-10.4)
    addMezzSlab(-16.35, -3.0, 16.3, 14.8); // West mezzanine (X: -24.5..-8.2)
    addMezzSlab(24.35, -3.0, 16.3, 14.8); // East mezzanine (X: 16.2..32.5)

    // Black Iron Mezzanine Railings WITH CLEAN OPEN PORTALS FOR BOTH ESCALATORS (Z = -4.1 .. -0.9)!
    const railIronMat = new THREE.MeshStandardMaterial({ color: '#1E2225', metalness: 0.7, roughness: 0.35 });
    const railGlassMat = new THREE.MeshStandardMaterial({
      color: '#CFE8F5',
      transparent: true,
      opacity: 0.25,
      roughness: 0.1,
    });
    const addRailingRun = (x1: number, z1: number, x2: number, z2: number) => {
      const len = Math.hypot(x2 - x1, z2 - z1);
      if (len < 0.4) return;
      const midX = (x1 + x2) / 2;
      const midZ = (z1 + z2) / 2;
      const angle = Math.atan2(x2 - x1, z2 - z1);

      const g = new THREE.Group();
      g.position.set(midX, slabY + 0.24, midZ);
      g.rotation.y = angle;

      const topBar = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.09, len), railIronMat);
      topBar.position.y = 1.05;
      g.add(topBar);

      const midBar = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.06, len), railIronMat);
      midBar.position.y = 0.55;
      g.add(midBar);

      const glassPanel = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.94, len), railGlassMat);
      glassPanel.position.y = 0.52;
      g.add(glassPanel);

      const posts = Math.max(2, Math.round(len / 2.8));
      for (let i = 0; i <= posts; i++) {
        const pz = -len / 2 + (i / posts) * len;
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.09, 1.08, 0.09), railIronMat);
        post.position.set(0, 0.54, pz);
        g.add(post);
      }
      this.upperFloorGroup.add(g);
    };

    // North & South continuous railings
    addRailingRun(-8.2, 4.4, 16.2, 4.4);
    addRailingRun(-8.2, -10.4, 16.2, -10.4);
    // West railing split cleanly around West Escalator opening (Z = -4.1 .. -0.9)!
    addRailingRun(-8.2, -10.4, -8.2, -4.1);
    addRailingRun(-8.2, -0.9, -8.2, 4.4);
    // East railing split cleanly around East Escalator opening (Z = -4.1 .. -0.9)!
    addRailingRun(16.2, -10.4, 16.2, -4.1);
    addRailingRun(16.2, -0.9, 16.2, 4.4);

    // Upper Perimeter Enclosing Walls (South, North, West, East) — zero missing back walls!
    const upperSouthWall = new THREE.Mesh(new THREE.BoxGeometry(57.0, 4.5, 0.6), wallMat);
    upperSouthWall.position.set(4, 7.62, 15.2);
    upperSouthWall.castShadow = true;
    this.upperFloorGroup.add(upperSouthWall);
    this.occluderMeshes.push(upperSouthWall);

    const upperNorthWall = new THREE.Mesh(new THREE.BoxGeometry(57.0, 4.5, 0.6), wallMat);
    upperNorthWall.position.set(4, 7.62, -27.2);
    upperNorthWall.castShadow = true;
    this.upperFloorGroup.add(upperNorthWall);
    this.occluderMeshes.push(upperNorthWall);

    const upperWestWall = new THREE.Mesh(new THREE.BoxGeometry(0.6, 4.5, 42.4), wallMat);
    upperWestWall.position.set(-24.3, 7.62, -6.0);
    this.upperFloorGroup.add(upperWestWall);
    this.occluderMeshes.push(upperWestWall);

    const upperEastWall = new THREE.Mesh(new THREE.BoxGeometry(0.6, 4.5, 42.4), wallMat);
    upperEastWall.position.set(32.3, 7.62, -6.0);
    this.upperFloorGroup.add(upperEastWall);
    this.occluderMeshes.push(upperEastWall);

    // Glazed gallery windows along South upper facade (clear of Pórtico Principal center X: -2..+10)
    const upperGlassTex = createStorefrontWindowTexture('#00AB1A');
    for (const gx of [-17.5, -8.5, 16.5, 25.5]) {
      const win = this.createSignBox(6.2, 2.4, 0.72, upperGlassTex, '#252B2E', {
        dayEmissive: 0.15,
        nightEmissive: 1.15,
        emissiveTint: '#FFEAC2',
      });
      win.position.set(gx, 7.55, 15.22);
      this.upperFloorGroup.add(win);
    }

    const atriumLight = new THREE.PointLight('#FFDFAA', 0, 42, 1.35);
    atriumLight.position.set(4, 8.8, -2.5);
    this.scene.add(atriumLight);
    this.registerNightPointLight(atriumLight, 18, 40);

    // ==================== ARCHITECTURAL ROOF & GRAND SKYLIGHT VAULT (OCCLUDES RAYCASTS!) ====================
    const roofDeckMat = new THREE.MeshStandardMaterial({ color: '#EAE5DA', roughness: 0.85 });
    const roofY = 10.15;

    const addRoofSection = (x: number, z: number, w: number, d: number) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, 0.55, d), roofDeckMat);
      m.position.set(x, roofY, z);
      m.castShadow = true;
      m.receiveShadow = true;
      this.roofGroup.add(m);
      this.occluderMeshes.push(m);
    };

    addRoofSection(4.0, 10.1, 57.6, 11.4); // South roof
    addRoofSection(4.0, -19.1, 57.6, 17.4); // Full balanced North roof
    addRoofSection(-16.5, -3.0, 16.6, 15.4); // West roof
    addRoofSection(24.5, -3.0, 16.6, 15.4); // East roof

    const parapet = new THREE.Mesh(new THREE.BoxGeometry(57.8, 0.85, 0.6), wallMat);
    parapet.position.set(4, roofY + 0.55, 15.6);
    this.roofGroup.add(parapet);
    this.occluderMeshes.push(parapet);

    // Grand Translucent Glass Skylight Vault over Central Atrium
    const skylightGlassMat = new THREE.MeshPhysicalMaterial({
      color: '#CBE6F5',
      roughness: 0.12,
      metalness: 0.08,
      transmission: 0.52,
      transparent: true,
      opacity: 0.55,
    });
    const skylightFrameMat = new THREE.MeshStandardMaterial({ color: '#2F363B', metalness: 0.6, roughness: 0.35 });

    const skylightGroup = new THREE.Group();
    skylightGroup.position.set(4, roofY + 0.25, -3.0);

    const skFrame = new THREE.Mesh(new THREE.BoxGeometry(25.2, 0.45, 15.6), skylightFrameMat);
    skylightGroup.add(skFrame);
    this.occluderMeshes.push(skFrame);

    const vaultGeo = new THREE.CylinderGeometry(7.6, 7.6, 24.4, 18, 1, true, 0, Math.PI);
    vaultGeo.rotateZ(Math.PI / 2);
    vaultGeo.scale(1, 0.4, 1.0);
    const vaultMesh = new THREE.Mesh(vaultGeo, skylightGlassMat);
    vaultMesh.position.y = 0.2;
    skylightGroup.add(vaultMesh);
    this.occluderMeshes.push(vaultMesh);

    for (let rx = -11; rx <= 11; rx += 4.4) {
      const rib = new THREE.Mesh(
        new THREE.TorusGeometry(7.6, 0.14, 8, 22, Math.PI),
        skylightFrameMat
      );
      rib.rotation.y = Math.PI / 2;
      rib.scale.set(1.0, 0.4, 1);
      rib.position.set(rx, 0.2, 0);
      skylightGroup.add(rib);
    }
    this.roofGroup.add(skylightGroup);

    // Rooftop solar panel array
    const solarMat = new THREE.MeshStandardMaterial({ color: '#1B365D', metalness: 0.55, roughness: 0.25 });
    for (let sx = 12; sx <= 28; sx += 4.5) {
      const panel = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.14, 2.2), solarMat);
      panel.position.set(sx, roofY + 0.65, 10.2);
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
    const rampAngle = Math.atan2(4.9, 5.4);

    const chassis = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.42, rampLen), metalMat);
    chassis.position.set(0, 2.48, 0);
    chassis.rotation.x = rampAngle;
    chassis.castShadow = true;
    g.add(chassis);

    for (const bx of [-0.92, 0.92]) {
      const bal = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.0, rampLen), glassMat);
      bal.position.set(bx, 3.04, 0);
      bal.rotation.x = rampAngle;
      g.add(bal);

      const rail = new THREE.Mesh(
        new THREE.BoxGeometry(0.12, 0.1, rampLen + 0.3),
        new THREE.MeshStandardMaterial({ color: '#1C2024', roughness: 0.3 })
      );
      rail.position.set(bx, 3.58, 0);
      rail.rotation.x = rampAngle;
      g.add(rail);
    }

    g.rotation.y = sideDir === -1 ? -Math.PI / 2 : Math.PI / 2;
    this.groundFloorGroup.add(g);
  }

  /**
   * EAST ANCHOR — Hogar China / Minutomi (Local G) + Paseo Gastronómico (G-1 a G-10)
   * Zero pergola beam / sign collision; wide open central dining walkway Z = 7.8!
   */
  private buildHogarChinaAndGastronomyWing() {
    const group = new THREE.Group();
    const ivoryStucco = createStuccoTexture('#F2EFE6', 3, 2);
    const ivoryMat = new THREE.MeshStandardMaterial({ map: ivoryStucco, color: '#F3F0E7', roughness: 0.8 });

    // Hogar China main building at X = 45.0, Z = -10.5
    const hogarBody = new THREE.Mesh(new THREE.BoxGeometry(18.5, 7.6, 20.5), ivoryMat);
    hogarBody.position.set(45.0, 3.9, -10.5);
    hogarBody.castShadow = true;
    hogarBody.receiveShadow = true;
    hogarBody.userData.storeId = 'hogar-china';
    this.pickableMeshes.push(hogarBody);
    this.addWalkCollider(0, 45.0, -10.5, 18.5, 20.5);
    group.add(hogarBody);

    const porticoParapet = new THREE.Mesh(new THREE.BoxGeometry(2.2, 2.2, 16.5), ivoryMat);
    porticoParapet.position.set(35.0, 6.6, -10.5);
    porticoParapet.castShadow = true;
    group.add(porticoParapet);

    // 3 Circular Backlit Medallions mounted on upper West fascia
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
        new THREE.CylinderGeometry(1.02, 1.02, 0.28, 28),
        [new THREE.MeshStandardMaterial({ color: '#2B2F34' }), mMat, mMat]
      );
      med.rotation.z = Math.PI / 2;
      med.position.set(33.75, 6.65, -15.2 + i * 4.7);
      med.castShadow = true;
      group.add(med);
    });

    const hogarSignTex = createSignTexture({
      title: 'HOGAR CHINA',
      style: 'hogar',
      width: 1024,
      height: 512,
    });
    const hogarSign = this.createSignBox(7.6, 3.1, 0.3, hogarSignTex, '#EFECE4', {
      dayEmissive: 0.16,
      nightEmissive: 1.05,
    });
    hogarSign.rotation.y = -Math.PI / 2;
    hogarSign.position.set(35.65, 4.7, -10.5);
    hogarSign.userData.storeId = 'hogar-china';
    this.pickableMeshes.push(hogarSign);
    group.add(hogarSign);

    const hogarGlassTex = createStorefrontWindowTexture('#BA1D24');
    const hogarDoor = this.createSignBox(6.8, 2.9, 0.25, hogarGlassTex, '#252B2E', {
      dayEmissive: 0.16,
      nightEmissive: 1.0,
    });
    hogarDoor.rotation.y = -Math.PI / 2;
    hogarDoor.position.set(35.65, 1.6, -10.5);
    hogarDoor.userData.storeId = 'hogar-china';
    this.pickableMeshes.push(hogarDoor);
    group.add(hogarDoor);

    const hHl = this.createHighlightBox(19.0, 8.0, 21.0, [45.0, 4.0, -10.5]);
    this.storeHighlightMesh.set('hogar-china', hHl);
    group.add(hHl);

    // ======================== PASEO GASTRONÓMICO (ZONA G-1 a G-10, OPEN PROMENADE AT Z = 7.8) ========================
    const foodSlab = new THREE.Mesh(
      new THREE.BoxGeometry(20.5, 0.28, 15.2),
      new THREE.MeshStandardMaterial({ color: '#E3D5BF', roughness: 0.72 })
    );
    foodSlab.position.set(44.2, 0.18, 7.8);
    foodSlab.receiveShadow = true;
    group.add(foodSlab);

    // Architectural wooden pergola cleanly framing the central open dining court (Z: 5.0..10.6, CLEAR of signs!)
    const woodMat = new THREE.MeshStandardMaterial({ color: '#7D4F30', roughness: 0.65 });
    for (const px of [35.5, 44.2, 52.8]) {
      for (const pz of [5.2, 10.4]) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.28, 4.1, 0.28), woodMat);
        post.position.set(px, 2.25, pz);
        post.castShadow = true;
        group.add(post);
      }
    }
    for (let bx = 35.5; bx <= 52.8; bx += 2.16) {
      const beam = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.22, 5.6), woodMat);
      beam.position.set(bx, 4.35, 7.8);
      beam.castShadow = true;
      group.add(beam);
    }

    // Crisp unclipped "PASEO GASTRONÓMICO" sign cleanly mounted on the South terrace arch (Z = 14.9, ZERO beam collision!)
    const gastroSignTex = createSignTexture({
      title: 'PASEO GASTRONÓMICO',
      subtitle: 'CAFÉ · CREPAS · ANTOJITOS · COCINA ITALIANA',
      bg: '#232825',
      fg: '#F7F1E4',
      accent: '#E86A1F',
      width: 1180,
      height: 240,
    });
    const gastroSign = this.createSignBox(11.8, 1.55, 0.35, gastroSignTex, '#181C1A', {
      dayEmissive: 0.22,
      nightEmissive: 1.3,
      emissiveTint: '#FFE0B8',
      doubleSided: true,
    });
    gastroSign.position.set(43.2, 4.85, 14.5);
    group.add(gastroSign);

    // Bistro tables & umbrellas tucked cleanly along the South-side bays (Z = 9.5) leaving Z = 7.8 walkway wide open!
    const umbrellaColors = ['#008A16', '#D8B78E', '#C95A36', '#008A16'];
    const tableCoords: Array<[number, number]> = [
      [37.4, 9.6],
      [41.8, 9.6],
      [46.2, 9.6],
      [50.4, 9.6],
    ];
    tableCoords.forEach(([tx, tz], i) => {
      const pole = new THREE.Mesh(
        new THREE.CylinderGeometry(0.06, 0.06, 2.4, 8),
        new THREE.MeshStandardMaterial({ color: '#33383C' })
      );
      pole.position.set(tx, 1.4, tz);
      group.add(pole);

      const table = new THREE.Mesh(
        new THREE.CylinderGeometry(0.68, 0.68, 0.1, 14),
        new THREE.MeshStandardMaterial({ color: '#F5F1E8' })
      );
      table.position.set(tx, 1.0, tz);
      group.add(table);

      const canopy = new THREE.Mesh(
        new THREE.ConeGeometry(1.3, 0.5, 10),
        new THREE.MeshStandardMaterial({ color: umbrellaColors[i % umbrellaColors.length], roughness: 0.72 })
      );
      canopy.position.set(tx, 2.65, tz);
      canopy.castShadow = true;
      group.add(canopy);
    });

    const gastroLight = new THREE.PointLight('#FFC97A', 0, 28, 1.5);
    gastroLight.position.set(44.2, 3.8, 7.8);
    this.scene.add(gastroLight);
    this.registerNightPointLight(gastroLight, 14, 34);

    this.groundFloorGroup.add(group);
  }

  /**
   * SOUTH-EAST CORNER — Pabellón Carl's Jr. (Local H) on Av. México (X = 46.0, Z = 28.5)
   */
  private buildCarlsJrPavilion() {
    const group = new THREE.Group();
    group.position.set(46.0, 0.14, 28.5);
    this.addWalkCollider(0, 46.0, 28.5, 11.6, 8.6);

    const bodyMat = new THREE.MeshStandardMaterial({ color: '#27292C', roughness: 0.65 });
    const brickMat = new THREE.MeshStandardMaterial({ color: '#8A3B28', roughness: 0.85 });
    const redMat = new THREE.MeshStandardMaterial({
      color: '#D9261C',
      emissive: '#B5170E',
      emissiveIntensity: 0.25,
    });
    this.registerNightEmissive(redMat, 0.2, 1.35);

    const main = new THREE.Mesh(new THREE.BoxGeometry(11.6, 4.4, 8.6), bodyMat);
    main.position.y = 2.2;
    main.castShadow = true;
    main.receiveShadow = true;
    main.userData.storeId = 'carls-jr';
    this.pickableMeshes.push(main);
    group.add(main);

    const tower = new THREE.Mesh(new THREE.BoxGeometry(3.6, 5.6, 4.2), brickMat);
    tower.position.set(-4.1, 2.8, 2.3);
    tower.castShadow = true;
    tower.userData.storeId = 'carls-jr';
    this.pickableMeshes.push(tower);
    group.add(tower);

    const band = new THREE.Mesh(new THREE.BoxGeometry(12.0, 0.45, 9.0), redMat);
    band.position.y = 4.25;
    group.add(band);

    const carlsTex = createSignTexture({ title: "Carl's Jr.", style: 'carls', width: 1024, height: 280 });
    const signSouth = this.createSignBox(7.2, 1.85, 0.35, carlsTex, '#191919', {
      dayEmissive: 0.25,
      nightEmissive: 1.45,
      doubleSided: true,
    });
    signSouth.position.set(1.2, 4.9, 4.42);
    signSouth.userData.storeId = 'carls-jr';
    this.pickableMeshes.push(signSouth);
    group.add(signSouth);

    const glassTex = createStorefrontWindowTexture('#FFC61A');
    const frontWin = this.createSignBox(7.0, 2.6, 0.3, glassTex, '#191919', {
      dayEmissive: 0.2,
      nightEmissive: 1.25,
      emissiveTint: '#FFEAC0',
    });
    frontWin.position.set(1.2, 1.5, 4.35);
    group.add(frontWin);

    const hl = this.createHighlightBox(12.4, 5.8, 9.4, [0, 2.9, 0]);
    this.storeHighlightMesh.set('carls-jr', hl);
    group.add(hl);

    const light = new THREE.PointLight('#FFB347', 0, 24, 1.5);
    light.position.set(46.0, 4.5, 34.5);
    this.scene.add(light);
    this.registerNightPointLight(light, 12, 30);

    this.groundFloorGroup.add(group);
  }

  /**
   * Generates clickable, zero-collision 3D storefront bays for all remaining 104 stores!
   * All Planta Alta signs sit strictly below Y = 9.6 so NOTHING ever pokes through the closed roof (Y = 10.15)!
   */
  private buildAllStoreUnits() {
    const customHeroIds = new Set(['chedraui-selecto', 'hogar-china', 'cinepolis', 'carls-jr']);
    const windowTexCache = new Map<string, THREE.CanvasTexture>();
    const bayWallMat = new THREE.MeshStandardMaterial({ color: '#F2EEE4', roughness: 0.78 });

    const customSigns: Record<string, SignOptionsOverride> = {
      'farmacias-guadalajara': { title: 'Farmacias Guadalajara', style: 'farmacia' },
      marti: { title: 'MARTÍ', subtitle: 'DEPORTES · LOCAL A-15', bg: '#0A5E5A', fg: '#FFFFFF', accent: '#38BDF8' },
      zaragoza: { title: 'ZARAGOZA', subtitle: 'MODA & MARCAS · A-7', bg: '#1F1E24', fg: '#F5EDE0', accent: '#D8B78E' },
      'mas-vision': { title: '+VISIÓN', subtitle: 'ÓPTICA · A-4', bg: '#0B5394', fg: '#FFFFFF', accent: '#38BDF8' },
      'banco-actinver': { title: 'ACTINVER', subtitle: 'BANCA · A-5', bg: '#122640', fg: '#FFFFFF', accent: '#C8A252' },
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

      const [sx, sy, sz] = store.size;
      const [px, , pz] = store.position;
      const baseElevation = store.floor === 1 ? 5.38 : 0.3;

      // Register Walk-Mode AABB collider so pedestrian never walks through stores!
      this.addWalkCollider(store.floor, px, pz, sx, sz, 0.35);

      const unitGroup = new THREE.Group();
      unitGroup.position.set(px, baseElevation, pz);

      const glassMat = new THREE.MeshStandardMaterial({
        map: winTex,
        emissiveMap: winTex,
        emissive: new THREE.Color('#FFF0CF'),
        emissiveIntensity: 0.16,
        roughness: 0.22,
      });
      this.registerNightEmissive(glassMat, 0.14, 0.98);

      // Put glazed retail facade cleanly on the side facing the corridor/street, clean stucco on party walls!
      const mats = [
        store.facing === 'E' ? glassMat : bayWallMat,
        store.facing === 'W' ? glassMat : bayWallMat,
        bayWallMat,
        bayWallMat,
        store.facing === 'S' ? glassMat : bayWallMat,
        store.facing === 'N' ? glassMat : bayWallMat,
      ];

      const box = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), mats);
      box.position.y = sy / 2;
      box.castShadow = true;
      box.receiveShadow = true;
      box.userData.storeId = store.id;
      this.pickableMeshes.push(box);
      unitGroup.add(box);

      // Refined architectural cutaway limestone ceiling slab
      const roofCap = new THREE.Mesh(
        new THREE.BoxGeometry(sx + 0.06, 0.18, sz + 0.06),
        new THREE.MeshStandardMaterial({ color: '#EAE3D6', roughness: 0.78 })
      );
      roofCap.position.y = sy + 0.09;
      roofCap.receiveShadow = true;
      roofCap.userData.storeId = store.id;
      this.pickableMeshes.push(roofCap);
      unitGroup.add(roofCap);

      // Sleek thin category color accent collar strictly on the storefront's corridor-facing edge!
      const collarMat = new THREE.MeshStandardMaterial({
        color: catMeta.color,
        emissive: catMeta.color,
        emissiveIntensity: 0.14,
        roughness: 0.4,
      });
      this.registerNightEmissive(collarMat, 0.12, 0.85);
      const collarW = store.facing === 'N' || store.facing === 'S' ? sx + 0.1 : 0.16;
      const collarD = store.facing === 'E' || store.facing === 'W' ? sz + 0.1 : 0.16;
      const trim = new THREE.Mesh(new THREE.BoxGeometry(collarW, 0.22, collarD), collarMat);
      trim.position.set(
        store.facing === 'E' ? sx / 2 + 0.02 : store.facing === 'W' ? -sx / 2 - 0.02 : 0,
        sy + 0.02,
        store.facing === 'S' ? sz / 2 + 0.02 : store.facing === 'N' ? -sz / 2 - 0.02 : 0
      );
      unitGroup.add(trim);

      // Custom illuminated framed signboard facing the exact street/corridor direction (NEVER pokes through roof!)
      const signCfg = customSigns[store.id];
      if (signCfg) {
        const sTex = createSignTexture({
          ...signCfg,
          width: 820,
          height: 220,
        });
        const signSpan = store.facing === 'E' || store.facing === 'W' ? Math.min(sz - 0.2, 6.2) : sx - 0.12;
        const signH = store.floor === 1 ? 0.92 : 1.05;
        const signBoard = this.createSignBox(signSpan, signH, 0.24, sTex, '#1E2428', {
          dayEmissive: 0.22,
          nightEmissive: 1.38,
        });

        // On Planta Alta (baseY 5.38 + sy 3.4 = 8.78), sign center at sy + 0.46 -> top at 9.70 < 10.15 roof!
        const signY = store.floor === 1 ? sy + 0.36 : sy + 0.56;
        if (store.facing === 'S') {
          signBoard.position.set(0, signY, sz / 2 + 0.14);
        } else if (store.facing === 'N') {
          signBoard.rotation.y = Math.PI;
          signBoard.position.set(0, signY, -sz / 2 - 0.14);
        } else if (store.facing === 'E') {
          signBoard.rotation.y = Math.PI / 2;
          signBoard.position.set(sx / 2 + 0.14, signY, 0);
        } else {
          signBoard.rotation.y = -Math.PI / 2;
          signBoard.position.set(-sx / 2 - 0.14, signY, 0);
        }

        signBoard.userData.storeId = store.id;
        this.pickableMeshes.push(signBoard);
        unitGroup.add(signBoard);
      }

      const hl = this.createHighlightBox(sx + 0.35, sy + 0.45, sz + 0.35, [0, sy / 2 + 0.08, 0]);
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
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(pos[0], pos[1], pos[2]);
    mesh.visible = false;
    return mesh;
  }

  /**
   * Guadalajara Landscaping — every tree & palm placed cleanly on sidewalks/medians with ZERO car/building/route clipping!
   */
  private buildLandscapingAndFoliage() {
    const jacarandaPositions: Array<[number, number, number]> = [
      [-58, 0, 38.2],
      [-26, 0, 38.2],
      [22, 0, 38.2],
      [62, 0, 38.2],
      [-24, 0, 48.1],
      [18, 0, 48.1],
      [59, 0, 12],
      [-60, 0, -10],
    ];
    jacarandaPositions.forEach(([x, y, z], i) => {
      const tree = this.createTree('jacaranda', 1.0 + (i % 3) * 0.12);
      tree.position.set(x, y, z);
      this.scene.add(tree);
      this.treesToSway.push({ obj: tree, phase: i * 1.1, amp: 0.015 });
    });

    const greenTreePositions: Array<[number, number, number]> = [
      [-42, 0, 38.2],
      [-4, 0, 38.2],
      [34, 0, 38.2],
      [-46, 0, 48.1],
      [-2, 0, 48.1],
      [42, 0, 48.1],
      [59, 0, -10],
      [59, 0, -24],
      [-60, 0, 12],
      [-24, 0, -34],
      [28, 0, -34],
    ];
    greenTreePositions.forEach(([x, y, z], i) => {
      const tree = this.createTree('green', 0.95 + (i % 4) * 0.1);
      tree.position.set(x, y, z);
      this.scene.add(tree);
      this.treesToSway.push({ obj: tree, phase: i * 0.8 + 2.0, amp: 0.014 });
    });

    // Royal Palms cleanly positioned on planter islands (ZERO collision with routes, sidewalks, or Carl's Jr.!)
    const palmPositions: Array<[number, number]> = [
      [-5.5, 19.3],
      [13.5, 19.3],
      [-24.5, 19.3],
      [33.2, 19.3],
      [55.2, 16.5],
      [35.2, 31.8], // safely 6+ units west of Carl's Jr. overhang!
    ];
    palmPositions.forEach(([px, pz], i) => {
      const palm = this.createPalmTree(1.0 + (i % 2) * 0.12);
      palm.position.set(px, 0.14, pz);
      this.scene.add(palm);
      this.treesToSway.push({ obj: palm, phase: i * 1.3, amp: 0.022 });
    });

    // Interior potted Atrium planters (Planta Baja, clear of corridors!)
    const potCoords: Array<[number, number]> = [
      [-6.0, 2.5],
      [14.0, 2.5],
      [-6.0, -7.8],
      [14.0, -7.8],
    ];
    potCoords.forEach(([px, pz]) => {
      const planter = new THREE.Group();
      planter.position.set(px, 0.3, pz);
      const pot = new THREE.Mesh(
        new THREE.CylinderGeometry(0.62, 0.52, 0.8, 12),
        new THREE.MeshStandardMaterial({ color: '#D8C3A5', roughness: 0.72 })
      );
      pot.position.y = 0.4;
      planter.add(pot);
      const foliage = new THREE.Mesh(
        new THREE.DodecahedronGeometry(0.88, 1),
        new THREE.MeshStandardMaterial({ color: '#2F8B43', roughness: 0.85 })
      );
      foliage.position.y = 1.38;
      foliage.scale.set(1, 1.32, 1);
      foliage.castShadow = true;
      planter.add(foliage);
      this.groundFloorGroup.add(planter);
    });
  }

  private createTree(kind: 'jacaranda' | 'green', scale: number): THREE.Group {
    const g = new THREE.Group();
    const trunk = new THREE.Mesh(
      new THREE.CylinderGeometry(0.24, 0.36, 3.0, 8),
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
      new THREE.BoxGeometry(1.72, 0.7, 3.75),
      new THREE.MeshStandardMaterial({ color: colorHex, metalness: 0.4, roughness: 0.35 })
    );
    body.position.y = 0.55;
    body.castShadow = true;
    g.add(body);

    const cabin = new THREE.Mesh(
      new THREE.BoxGeometry(1.46, 0.55, 1.95),
      new THREE.MeshStandardMaterial({ color: '#1F2933', metalness: 0.65, roughness: 0.18 })
    );
    cabin.position.set(0, 1.1, -0.15);
    cabin.castShadow = true;
    g.add(cabin);

    const wheelMat = new THREE.MeshStandardMaterial({ color: '#1A1C1E', roughness: 0.8 });
    for (const wx of [-0.84, 0.84]) {
      for (const wz of [-1.12, 1.12]) {
        const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.31, 0.31, 0.24, 10), wheelMat);
        wheel.rotation.z = Math.PI / 2;
        wheel.position.set(wx, 0.31, wz);
        g.add(wheel);
      }
    }

    if (hasLights) {
      const headMat = new THREE.MeshStandardMaterial({
        color: '#FFFCE6',
        emissive: '#FFE8A3',
        emissiveIntensity: 0.4,
      });
      const tailMat = new THREE.MeshStandardMaterial({
        color: '#FF3333',
        emissive: '#FF1F1F',
        emissiveIntensity: 0.45,
      });
      this.registerNightEmissive(headMat, 0.3, 4.2);
      this.registerNightEmissive(tailMat, 0.3, 3.8);

      for (const lx of [-0.54, 0.54]) {
        const hl = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.2, 0.12), headMat);
        hl.position.set(lx, 0.58, 1.9);
        g.add(hl);
        const tl = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.2, 0.12), tailMat);
        tl.position.set(lx, 0.58, -1.9);
        g.add(tl);
      }

      // Subtle headlight forward cone glow on road at night!
      const beamMat = new THREE.MeshStandardMaterial({
        color: '#FFF4C2',
        emissive: '#FFE299',
        emissiveIntensity: 0,
        transparent: true,
        opacity: 0.22,
        depthWrite: false,
      });
      this.registerNightEmissive(beamMat, 0.0, 2.2);
      const beam = new THREE.Mesh(new THREE.PlaneGeometry(1.8, 4.2), beamMat);
      beam.rotation.x = -Math.PI / 2;
      beam.position.set(0, 0.16, 4.0);
      g.add(beam);
    }
    return g;
  }

  /**
   * Stylized architectural shoppers strolling cleanly along open corridors (NEVER through stores or fountain!)
   */
  private buildAmbientWalkersAndPets() {
    const shirtColors = ['#00AB1A', '#D9483B', '#2563EB', '#F59E0B', '#9333EA', '#0D9488', '#334155', '#E11D48'];

    const loops: Array<{ pts: [number, number, number][]; count: number; pet?: boolean }> = [
      // Atrium circular promenade (clear of central fountain & stage)
      {
        pts: [
          [-2.0, 0.3, 3.1],
          [9.5, 0.3, 3.1],
          [9.5, 0.3, -4.5],
          [-2.0, 0.3, -4.5],
        ],
        count: 6,
        pet: true,
      },
      // South exterior sidewalk promenade (Z = 17.4)
      {
        pts: [
          [-34, 0.16, 17.4],
          [4, 0.16, 17.4],
          [35, 0.16, 17.4],
          [35, 0.16, 16.4],
          [-34, 0.16, 16.4],
        ],
        count: 9,
        pet: true,
      },
      // Paseo Gastronómico open center walkway (Z = 7.8)
      {
        pts: [
          [34.5, 0.3, 7.8],
          [50.5, 0.3, 7.8],
          [50.5, 0.3, 6.8],
          [34.5, 0.3, 6.8],
        ],
        count: 4,
        pet: true,
      },
      // Upper Mezzanine loop (Planta Alta balconies)
      {
        pts: [
          [-14.6, 5.4, 7.4],
          [23.0, 5.4, 7.4],
          [23.0, 5.4, -16.8],
          [-14.6, 5.4, -16.8],
        ],
        count: 7,
      },
      // Subterranean Cinépolis Foyer moviegoers (Nivel Sótano)
      {
        pts: [
          [-10.5, -5.25, -10.8],
          [8.0, -5.25, -10.8],
          [8.0, -5.25, -14.8],
          [-10.5, -5.25, -14.8],
        ],
        count: 5,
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
          speed: 0.11 + (walkerIdx % 5) * 0.022,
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
        pos: new THREE.Vector3(-40, 12.2, 8),
        storeId: 'chedraui-selecto',
        kind: 'store',
      },
      {
        id: 'lm-cinepolis',
        label: 'Cinépolis',
        sublabel: 'Subterráneo · D-8',
        color: '#1D5FD6',
        pos: new THREE.Vector3(-8, 12.2, -18),
        storeId: 'cinepolis',
        kind: 'store',
      },
      {
        id: 'lm-atrio',
        label: 'Atrio Central',
        sublabel: 'Fuente y Eventos',
        color: '#00AB1A',
        pos: new THREE.Vector3(7, 12.2, -1.5),
        kind: 'landmark',
      },
      {
        id: 'lm-farmacia',
        label: 'Farmacias GDL 24H',
        sublabel: 'Local A-10',
        color: '#059669',
        pos: new THREE.Vector3(16.4, 5.8, 14.5),
        storeId: 'farmacias-guadalajara',
        kind: 'store',
      },
      {
        id: 'lm-hogar',
        label: 'Hogar China',
        sublabel: 'Local G',
        color: '#BA1D24',
        pos: new THREE.Vector3(44, 9.5, -10.5),
        storeId: 'hogar-china',
        kind: 'store',
      },
      {
        id: 'lm-gastro',
        label: 'Paseo Gastronómico',
        sublabel: 'Zona G · Terrazas',
        color: '#D9483B',
        pos: new THREE.Vector3(44.2, 6.4, 7.8),
        storeId: 'casa-real',
        kind: 'store',
      },
      {
        id: 'lm-carls',
        label: "Carl's Jr.",
        sublabel: 'Local H · Drive-Thru',
        color: '#DC2626',
        pos: new THREE.Vector3(46, 7.2, 28.5),
        storeId: 'carls-jr',
        kind: 'store',
      },
      {
        id: 'lm-marti',
        label: 'Martí',
        sublabel: 'Local A-15',
        color: '#0D9488',
        pos: new THREE.Vector3(-13.6, 5.8, 14.5),
        storeId: 'marti',
        kind: 'store',
      },
      {
        id: 'lm-zaragoza',
        label: 'Zaragoza',
        sublabel: 'Local A-7',
        color: '#B8458A',
        pos: new THREE.Vector3(28.6, 5.8, 14.5),
        storeId: 'zaragoza',
        kind: 'store',
      },
    ];
  }

  // ==================== PUBLIC CONTROLS ====================

  private clearHover() {
    if (this.hoveredStoreId) {
      this.hoveredStoreId = null;
      this.updateStoreHighlights();
    }
    this.callbacks.onHoverStore(null, 0, 0);
  }

  public setTimeOfDay(mode: TimeOfDay) {
    this.applyLightingImmediate(mode);
  }

  private applyLightingImmediate(mode: TimeOfDay) {
    if (mode === 'day') {
      this.skyMat.uniforms.uTopColor.value.set('#3A89DC');
      this.skyMat.uniforms.uMidColor.value.set('#9ED0F8');
      this.skyMat.uniforms.uHorizonColor.value.set('#EAF4FA');
      (this.scene.fog as THREE.FogExp2).color.set('#DDEDF8');
      (this.scene.fog as THREE.FogExp2).density = 0.0026;

      this.hemiLight.color.set('#DDF0FF');
      this.hemiLight.groundColor.set('#C9BBA3');
      this.hemiLight.intensity = 1.0;

      this.sunLight.color.set('#FFF7E6');
      this.sunLight.intensity = 2.05;
      this.sunLight.position.set(52, 74, 58);

      this.fillLight.color.set('#B9DBFF');
      this.fillLight.intensity = 0.45;
      this.renderer.toneMappingExposure = 1.08;

      this.nightLights.forEach((n) => (n.light.intensity = 0));
      this.emissiveNightMaterials.forEach((e) => (e.mat.emissiveIntensity = e.dayIntensity));
    } else if (mode === 'sunset') {
      this.skyMat.uniforms.uTopColor.value.set('#2B2C5D');
      this.skyMat.uniforms.uMidColor.value.set('#C7655C');
      this.skyMat.uniforms.uHorizonColor.value.set('#FFC985');
      (this.scene.fog as THREE.FogExp2).color.set('#E2A37E');
      (this.scene.fog as THREE.FogExp2).density = 0.0034;

      this.hemiLight.color.set('#FFBA84');
      this.hemiLight.groundColor.set('#63474D');
      this.hemiLight.intensity = 0.82;

      this.sunLight.color.set('#FF9C4D');
      this.sunLight.intensity = 2.3;
      this.sunLight.position.set(-76, 26, 44);

      this.fillLight.color.set('#7A88D6');
      this.fillLight.intensity = 0.42;
      this.renderer.toneMappingExposure = 1.02;

      this.nightLights.forEach((n) => (n.light.intensity = n.sunset));
      this.emissiveNightMaterials.forEach((e) => {
        e.mat.emissiveIntensity = e.dayIntensity + (e.nightIntensity - e.dayIntensity) * 0.65;
      });
    } else {
      this.skyMat.uniforms.uTopColor.value.set('#081021');
      this.skyMat.uniforms.uMidColor.value.set('#142442');
      this.skyMat.uniforms.uHorizonColor.value.set('#223454');
      (this.scene.fog as THREE.FogExp2).color.set('#16233B');
      (this.scene.fog as THREE.FogExp2).density = 0.0038;

      this.hemiLight.color.set('#4D74B3');
      this.hemiLight.groundColor.set('#181F29');
      this.hemiLight.intensity = 0.45;

      this.sunLight.color.set('#89B4F8');
      this.sunLight.intensity = 0.55;
      this.sunLight.position.set(-40, 62, -45);

      this.fillLight.color.set('#294575');
      this.fillLight.intensity = 0.35;
      this.renderer.toneMappingExposure = 1.18;

      this.nightLights.forEach((n) => (n.light.intensity = n.night));
      this.emissiveNightMaterials.forEach((e) => (e.mat.emissiveIntensity = e.nightIntensity));
    }
  }

  public setFloorFilter(filter: FloorFilter, autoFly = true) {
    this.clearHover();
    this.floorFilter = filter;
    this.roofOpen = filter !== 'all';
    if (filter === 'sotano' && autoFly && this.cameraMode === 'orbit') {
      this.flyTo(new THREE.Vector3(16, 24, 16), new THREE.Vector3(-12, -3.5, -14), 1.05);
    }
  }

  public setRoofOpen(open: boolean) {
    this.clearHover();
    this.roofOpen = open;
  }

  public setActiveCategory(category: CategoryId) {
    this.clearHover();
    this.activeCategory = category;
    this.updateStoreHighlights();
  }

  public setWalkFloor(floor: FloorLevel) {
    this.walkFloor = floor;
    if (this.cameraMode === 'walk') {
      if (floor === -1) {
        this.floorFilter = 'sotano';
        this.roofOpen = true;
        this.camera.position.set(6.0, -3.3, -11.4);
        this.walkYaw = Math.PI / 2; // facing West into Cinépolis foyer
      } else if (floor === 1) {
        this.floorFilter = 'pa';
        this.roofOpen = true;
        this.camera.position.set(4.0, 7.3, 7.4);
        this.walkYaw = 0; // looking North across Atrium
      } else {
        this.floorFilter = 'all';
        this.roofOpen = false;
        this.camera.position.set(4.0, 2.2, 20.5);
        this.walkYaw = 0; // looking North into Pórtico Principal
      }
      this.walkPitch = -0.02;
      this.applyWalkOrientation();
      this.callbacks.onFloorSync?.(this.floorFilter, this.roofOpen);
    }
  }

  public setCameraMode(mode: CameraMode) {
    this.clearHover();
    this.cameraMode = mode;
    if (mode === 'walk') {
      this.camFlyActive = false;
      this.controls.enabled = false;
      this.setWalkFloor(this.floorFilter === 'sotano' ? -1 : this.floorFilter === 'pa' ? 1 : 0);
    } else {
      this.controls.enabled = true;
      if (mode === 'tour') {
        this.tourSegment = 0;
        this.tourElapsed = 0;
        this.camFlyActive = false;
        const first = TOUR_KEYFRAMES[0];
        this.floorFilter = first.floor;
        this.roofOpen = first.roofOpen;
        this.callbacks.onFloorSync?.(first.floor, first.roofOpen);
      } else if (mode === 'orbit') {
        if (this.camera.position.y < 5) {
          this.flyTo(DEFAULT_CAM_POS, DEFAULT_CAM_TARGET, 1.0);
        } else {
          const dir = new THREE.Vector3();
          this.camera.getWorldDirection(dir);
          this.controls.target.copy(this.camera.position).add(dir.multiplyScalar(25));
          this.controls.target.y = Math.max(-4, Math.min(8, this.controls.target.y));
        }
      }
    }
  }

  public resetView() {
    this.clearHover();
    this.activeCategory = 'all';
    this.selectedStoreId = null;
    this.selectionBeacon.visible = false;
    this.floorFilter = 'all';
    this.roofOpen = false;
    this.updateStoreHighlights();
    this.setCameraMode('orbit');
    this.flyTo(DEFAULT_CAM_POS, DEFAULT_CAM_TARGET, 1.1);
  }

  public flyToCoords(camPos: [number, number, number], targetPos: [number, number, number]) {
    this.clearHover();
    if (this.cameraMode !== 'orbit') {
      this.cameraMode = 'orbit';
      this.controls.enabled = true;
    }
    this.flyTo(new THREE.Vector3(...camPos), new THREE.Vector3(...targetPos), 1.05);
  }

  public focusStore(store: StoreItem | null) {
    this.clearHover();
    this.selectedStoreId = store?.id ?? null;
    this.updateStoreHighlights();

    if (!store) {
      this.selectionBeacon.visible = false;
      return;
    }

    // Automatically switch to the store's real level (exiting Sótano cleanly for Planta Baja anchors too!)
    if (store.floor === -1) {
      this.floorFilter = 'sotano';
      this.roofOpen = true;
    } else if (store.floor === 0) {
      if (store.anchor) {
        this.floorFilter = 'all';
        this.roofOpen = false;
      } else {
        this.floorFilter = 'pb';
        this.roofOpen = true;
      }
    } else if (store.floor === 1) {
      this.floorFilter = 'pa';
      this.roofOpen = true;
    }

    const baseY = store.floor === -1 ? -5.3 : store.floor === 1 ? 5.4 : 0.3;
    const tx = store.position[0];
    const ty = baseY + (store.floor === -1 ? 1.8 : store.anchor ? 3.2 : 2.0);
    const tz = store.position[2];

    this.selectionBeacon.position.set(tx, baseY, tz);
    this.selectionBeacon.visible = true;

    // Smart framing offset: shift target slightly West (-X) so the target store sits in the OPEN RIGHT-CENTER viewport,
    // NEVER hidden behind the left-hand Store Detail Card or top category pills!
    const offset =
      store.floor === -1
        ? new THREE.Vector3(14, 18, 25)
        : store.anchor
          ? new THREE.Vector3(8, 20, 32)
          : new THREE.Vector3(6, 15, 22);

    const visualShiftX = store.anchor ? -6.5 : -4.2;
    const camTarget = new THREE.Vector3(tx + visualShiftX, ty, tz);
    const camPos = camTarget.clone().add(offset);

    if (this.cameraMode !== 'orbit') {
      this.cameraMode = 'orbit';
      this.controls.enabled = true;
    }
    this.flyTo(camPos, camTarget, 1.05);
  }

  public setWayfindingRoute(route: ComputedRoute | null) {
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

    this.roofOpen = true;
    const hasUnderground = route.points.some(([, y]) => y < -1);
    if (hasUnderground || route.destination.floor === -1) {
      this.floorFilter = 'sotano';
    } else if (route.destination.floor === 0 && !route.changesFloor) {
      this.floorFilter = 'pb';
    } else {
      this.floorFilter = 'pa';
    }

    const vecs = route.points.map(([x, y, z]) => new THREE.Vector3(x, y + 0.52, z));
    this.routeCurve = new THREE.CatmullRomCurve3(vecs, false, 'catmullrom', 0.08);

    const outerGeo = new THREE.TubeGeometry(this.routeCurve, 110, 0.4, 10, false);
    const outerMat = new THREE.MeshBasicMaterial({
      color: '#00E626',
      transparent: true,
      opacity: 0.28,
      depthWrite: false,
    });
    this.routeGroup.add(new THREE.Mesh(outerGeo, outerMat));

    const coreGeo = new THREE.TubeGeometry(this.routeCurve, 110, 0.17, 10, false);
    const coreMat = new THREE.MeshStandardMaterial({
      color: '#1BFF43',
      emissive: '#00D924',
      emissiveIntensity: 1.5,
      roughness: 0.2,
    });
    this.routeGroup.add(new THREE.Mesh(coreGeo, coreMat));

    const pulseGeo = new THREE.SphereGeometry(0.4, 12, 12);
    const pulseMat = new THREE.MeshBasicMaterial({ color: '#FFFFFF' });
    for (let i = 0; i < 8; i++) {
      const m = new THREE.Mesh(pulseGeo, pulseMat);
      m.userData.offset = i / 8;
      this.routePulses.push(m);
      this.routeGroup.add(m);
    }

    const startRing = new THREE.Mesh(
      new THREE.RingGeometry(0.85, 1.35, 24),
      new THREE.MeshBasicMaterial({ color: '#FFFFFF', side: THREE.DoubleSide })
    );
    startRing.rotation.x = -Math.PI / 2;
    startRing.position.copy(vecs[0]);
    this.routeGroup.add(startRing);

    // Frame route nicely toward right-center so left Store Detail Card never covers start/end!
    const box = new THREE.Box3().setFromPoints(vecs);
    const center = box.getCenter(new THREE.Vector3());
    const size = box.getSize(new THREE.Vector3());
    const span = Math.max(size.x, size.z, 24);
    const framedTarget = new THREE.Vector3(center.x - 5.5, center.y, center.z);
    this.flyTo(
      new THREE.Vector3(framedTarget.x + span * 0.22, Math.max(25, span * 0.68), framedTarget.z + span * 0.9),
      framedTarget,
      1.15
    );
  }

  private flyTo(pos: THREE.Vector3, target: THREE.Vector3, duration = 1.05) {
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

  // ==================== INPUT, OCCLUDED RAYCAST & WALK COLLISION ====================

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
        this.walkPitch = Math.max(-0.5, Math.min(0.55, this.walkPitch - dy * 0.0038));
        this.applyWalkOrientation();
      }
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;
      return;
    }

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

  private isObjectTreeVisible(obj: THREE.Object3D): boolean {
    let p: THREE.Object3D | null = obj;
    while (p) {
      if (!p.visible) return false;
      p = p.parent;
    }
    return true;
  }

  /**
   * Occlusion-aware raycaster: if a closed roof slab or solid wall is closer than any interior store,
   * returns null so clicking a closed roof NEVER punches through to hidden interior locals!
   */
  private pickStoreAtPointer(): StoreItem | null {
    this.raycaster.setFromCamera(this.pointerNDC, this.camera);
    const combined = [...this.pickableMeshes, ...this.occluderMeshes];
    const hits = this.raycaster.intersectObjects(combined, false);

    for (const h of hits) {
      if (!this.isObjectTreeVisible(h.object)) continue;
      // Hit a closed roof or solid wall first -> stop!
      if (!h.object.userData.storeId) {
        return null;
      }
      const storeId = h.object.userData.storeId as string;
      if (this.storeById.has(storeId)) {
        return this.storeById.get(storeId)!;
      }
    }
    return null;
  }

  private applyWalkOrientation() {
    const euler = new THREE.Euler(this.walkPitch, this.walkYaw, 0, 'YXZ');
    this.camera.quaternion.setFromEuler(euler);
  }

  private walkPointBlocked(x: number, z: number): boolean {
    if (this.walkFloor === -1) {
      if (x < -45.5 || x > 14.5 || z < -26.5 || z > 5.5) return true;
    } else if (this.walkFloor === 1) {
      if (x < -23.2 || x > 31.2 || z < -26.2 || z > 14.2) return true;
      // Don't fall into the open Central Atrium void on Planta Alta!
      if (x > -7.8 && x < 15.8 && z > -10.0 && z < 4.0) return true;
    } else {
      if (x < -55 || x > 56 || z < -26.5 || z > 36) return true;
    }

    for (const c of this.walkColliders) {
      if (c.floor !== this.walkFloor) continue;
      if (x > c.minX && x < c.maxX && z > c.minZ && z < c.maxZ) {
        return true;
      }
    }
    return false;
  }

  // ==================== ANIMATION LOOP ====================

  private animate = () => {
    if (this.disposed) return;
    this.animFrameId = requestAnimationFrame(this.animate);

    const dt = Math.min(this.clock.getDelta(), 0.05);
    const elapsed = this.clock.elapsedTime;

    // 1. Crisp, fast cutaway transitions (no giant slabs hovering slowly in front of camera!)
    const targetRoofLift = this.roofOpen || this.floorFilter !== 'all' ? 1 : 0;
    this.roofLiftProgress += (targetRoofLift - this.roofLiftProgress) * Math.min(1, dt * 13);
    this.roofGroup.position.y = this.roofLiftProgress * 9;
    this.roofGroup.visible = this.roofLiftProgress < 0.55;

    const targetUpperLift = this.floorFilter === 'pb' || this.floorFilter === 'sotano' ? 1 : 0;
    this.upperLiftProgress += (targetUpperLift - this.upperLiftProgress) * Math.min(1, dt * 13);
    this.upperFloorGroup.position.y = this.upperLiftProgress * 8;
    this.upperFloorGroup.visible = this.upperLiftProgress < 0.55;

    const targetGroundLift = this.floorFilter === 'sotano' ? 1 : 0;
    this.groundLiftProgress += (targetGroundLift - this.groundLiftProgress) * Math.min(1, dt * 13);
    this.groundFloorGroup.position.y = this.groundLiftProgress * 7;
    this.groundFloorGroup.visible = this.groundLiftProgress < 0.55;
    this.sotanoBlueprintGroup.visible = this.floorFilter === 'sotano';

    // 2. Camera movement (Walk with real AABB collision / Smart Tour / Clamped Orbit)
    if (this.cameraMode === 'walk') {
      const moveSpeed = 12.5 * dt;
      const forward = new THREE.Vector3(-Math.sin(this.walkYaw), 0, -Math.cos(this.walkYaw));
      const right = new THREE.Vector3(Math.cos(this.walkYaw), 0, -Math.sin(this.walkYaw));

      let dx = 0;
      let dz = 0;
      if (this.keysPressed.has('w') || this.keysPressed.has('arrowup')) {
        dx += forward.x * moveSpeed;
        dz += forward.z * moveSpeed;
      }
      if (this.keysPressed.has('s') || this.keysPressed.has('arrowdown')) {
        dx -= forward.x * moveSpeed;
        dz -= forward.z * moveSpeed;
      }
      if (this.keysPressed.has('d') || this.keysPressed.has('arrowright')) {
        dx += right.x * moveSpeed;
        dz += right.z * moveSpeed;
      }
      if (this.keysPressed.has('a') || this.keysPressed.has('arrowleft')) {
        dx -= right.x * moveSpeed;
        dz -= right.z * moveSpeed;
      }

      // Axis-separated collision slide
      const nx = this.camera.position.x + dx;
      if (!this.walkPointBlocked(nx, this.camera.position.z)) {
        this.camera.position.x = nx;
      }
      const nz = this.camera.position.z + dz;
      if (!this.walkPointBlocked(this.camera.position.x, nz)) {
        this.camera.position.z = nz;
      }

      this.camera.position.y = this.walkFloor === -1 ? -3.3 : this.walkFloor === 1 ? 7.3 : 2.2;
      this.applyWalkOrientation();
    } else if (this.cameraMode === 'tour') {
      const kfA = TOUR_KEYFRAMES[this.tourSegment];
      const kfB = TOUR_KEYFRAMES[(this.tourSegment + 1) % TOUR_KEYFRAMES.length];
      this.tourElapsed += dt;
      let t = this.tourElapsed / kfA.duration;
      if (t >= 1) {
        this.tourElapsed = 0;
        this.tourSegment = (this.tourSegment + 1) % TOUR_KEYFRAMES.length;
        const nextKf = TOUR_KEYFRAMES[this.tourSegment];
        this.floorFilter = nextKf.floor;
        this.roofOpen = nextKf.roofOpen;
        this.callbacks.onFloorSync?.(nextKf.floor, nextKf.roofOpen);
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

      // Bulletproof OrbitControls safety clamp: NEVER clip beneath ground or into slabs!
      this.controls.target.x = Math.max(-55, Math.min(60, this.controls.target.x));
      this.controls.target.z = Math.max(-42, Math.min(48, this.controls.target.z));
      this.controls.target.y = Math.max(-4.8, Math.min(11.0, this.controls.target.y));
      const minCamY = this.floorFilter === 'sotano' ? 2.8 : 3.4;
      if (this.camera.position.y < minCamY) {
        this.camera.position.y = minCamY;
      }
    }

    // 3. Selection beacon animation
    if (this.selectionBeacon.visible) {
      const s = 1 + Math.sin(elapsed * 4.5) * 0.16;
      this.selectionRing.scale.set(s, s, 1);
      const diamond = this.selectionBeacon.getObjectByName('beaconDiamond');
      if (diamond) {
        diamond.rotation.y = elapsed * 2.2;
        diamond.position.y = 7.2 + Math.sin(elapsed * 3.4) * 0.4;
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
      const sc = 0.6 + p * 3.5;
      ring.scale.set(sc, sc, 1);
      (ring.material as THREE.MeshBasicMaterial).opacity = (1 - p) * 0.62;
    }
    for (const drop of this.fountainDroplets) {
      const phase = (elapsed * 1.6 + (drop.userData.phase as number)) % 1;
      const angle = drop.userData.angle as number;
      const radius = 0.12 + phase * 1.1;
      const y = 1.85 + 1.1 * Math.sin(phase * Math.PI) - phase * 0.62;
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

    this.renderer.render(this.scene, this.camera);
    this.projectSpatialMarkers();
  };

  private projectSpatialMarkers() {
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    const out: ProjectedMarker[] = [];

    // Keep pins strictly clear of the left Store Detail Card when a store is open, AND below top category pills!
    const minX = this.selectedStoreId ? Math.min(410, w * 0.34) : 48;
    const projectPoint = (v: THREE.Vector3): { x: number; y: number; inView: boolean } => {
      this.projVec.copy(v).project(this.camera);
      const inFront = this.projVec.z > -1 && this.projVec.z < 1;
      const sx = (this.projVec.x * 0.5 + 0.5) * w;
      const sy = (-this.projVec.y * 0.5 + 0.5) * h;
      const inside = inFront && sx > minX && sx < w - 48 && sy > 142 && sy < h - 98;
      return { x: sx, y: sy, inView: inside };
    };

    if (this.activeCategory === 'all') {
      if (this.floorFilter === 'sotano') {
        const subPins: Array<{ id: string; label: string; sublabel: string; color: string; pos: THREE.Vector3; storeId?: string }> = [
          {
            id: 'lm-cine-sub',
            label: 'Cinépolis Subterráneo',
            sublabel: 'Local D-8 · Salas 1–4',
            color: '#1D5FD6',
            pos: new THREE.Vector3(-3.0, -0.4, -19.0),
            storeId: 'cinepolis',
          },
          {
            id: 'lm-parking-sub',
            label: 'Estacionamiento Subterráneo',
            sublabel: 'Nivel Sótano · Acceso Directo',
            color: '#00AB1A',
            pos: new THREE.Vector3(-31.0, -1.0, -7.5),
          },
          {
            id: 'lm-esc-sub',
            label: 'Escaleras al Atrio Central',
            sublabel: 'Sube a Planta Baja',
            color: '#F59E0B',
            pos: new THREE.Vector3(11.2, -1.4, -7.8),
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
          if (
            this.floorFilter === 'pb' &&
            linkedStore?.floor === 1 &&
            lm.storeId !== this.selectedStoreId
          ) {
            continue;
          }
          const pinPos =
            lm.id === 'lm-cinepolis' && this.floorFilter === 'pb'
              ? new THREE.Vector3(10.6, 5.2, -6.2)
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
      const matching = STORES.filter((s) => {
        if (s.category !== this.activeCategory) return false;
        if (this.floorFilter === 'pb' && s.floor === 1) return false;
        if (this.floorFilter === 'sotano' && s.floor !== -1) return false;
        return true;
      }).slice(0, 12);
      for (const s of matching) {
        const baseY = s.floor === -1 ? -0.4 : s.floor === 1 ? 9.2 : 4.6;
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

    if (this.selectedStoreId && !out.some((m) => m.storeId === this.selectedStoreId)) {
      const s = this.storeById.get(this.selectedStoreId);
      if (s) {
        const baseY = s.floor === -1 ? -0.2 : s.floor === 1 ? 9.6 : 4.8;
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
