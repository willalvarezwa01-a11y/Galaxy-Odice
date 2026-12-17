import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  createLandingPadTexture,
  createNebulaSkyTexture,
  createPlanetSpaceTexture,
  createRadialShadowTexture,
  createTechPanelTexture,
  createTerrainDetailTexture,
} from './materials';
import {
  createAncientMonolithModel,
  createAstronautModel,
  createCometModel,
  createFaunaModel,
  createFloraModel,
  createGolemMobModel,
  createHostileNpcModel,
  createNpcModel,
  createPlanetLandmarkModel,
  createResourceNodeModel,
  createRogueDroneModel,
  createRoverModel,
  createSpaceshipModel,
  createSpaceStationModel,
  createStalkerMobModel,
  createStarportOutpostProps,
  createStructureModel,
  createWeaponModel,
} from './models';
import { groundHeightAt, OUTPOST_NPCS, PLANET_MAP, PLANETS, WEAPON_MAP } from './planetsData';
import {
  CameraMode,
  EngineTelemetry,
  GameMode,
  HostileKind,
  HudPrompt,
  NpcProfile,
  PlacedStructure,
  PlanetConfig,
  PlanetId,
  RadarBlip,
  RemotePlayerState,
  SpeciesInfo,
  StructureType,
  SurfaceVehicleMode,
  UpgradesState,
  WeaponId,
} from './types';
import { soundEngine } from './audio';

// Pre-allocated math helpers — zero GC inside render loop
const _v1 = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _v3 = new THREE.Vector3();
const _camTarget = new THREE.Vector3();
const _camDesired = new THREE.Vector3();
const _dummy = new THREE.Object3D();
const _color = new THREE.Color();
const _raycaster = new THREE.Raycaster();
const _pointer = new THREE.Vector2();

export interface PlanetScreenMarker {
  id: PlanetId;
  name: string;
  x: number;
  y: number;
  visible: boolean;
  dist: number;
  color: string;
}

export interface EngineCallbacks {
  onTelemetry: (telemetry: EngineTelemetry) => void;
  onPlanetMarkers: (markers: PlanetScreenMarker[]) => void;
  onScanSpecies: (species: SpeciesInfo) => void;
  onCollectResource: (kind: 'titanium' | 'crystals', amount: number) => void;
  onDroneDefeated: (inSpace: boolean, kind?: HostileKind) => void;
  onOpenNpcDialogue: (npc: NpcProfile) => void;
  onPlaceStructure: (type: StructureType, planetId: PlanetId, x: number, z: number, rotationY: number) => boolean;
  onModeChanged: (mode: GameMode, planetId: PlanetId) => void;
  onWebGLContextError: (lost: boolean) => void;
  onDiscoverRelic?: (relicName: string) => void;
  onLocalShot?: (shot: {
    mode: GameMode;
    planetId: PlanetId;
    weapon: WeaponId;
    ox: number;
    oy: number;
    oz: number;
    dx: number;
    dy: number;
    dz: number;
  }) => void;
}

interface FloraEntity {
  id: string;
  species: SpeciesInfo;
  mesh: THREE.Group;
  x: number;
  z: number;
  y: number;
  phase: number;
}

interface FaunaEntity {
  id: string;
  species: SpeciesInfo;
  mesh: THREE.Group;
  x: number;
  y: number;
  z: number;
  vx: number;
  vz: number;
  angle: number;
  speed: number;
  phase: number;
  homeX: number;
  homeZ: number;
  baseFlyAlt: number;
  state: 'wander' | 'graze' | 'flee';
  stateTimer: number;
}

interface ResourceEntity {
  id: string;
  kind: 'titanium' | 'crystals';
  mesh: THREE.Group;
  x: number;
  y: number;
  z: number;
  collected: boolean;
  respawnTimer: number;
}

interface NpcEntity {
  profile: NpcProfile;
  mesh: THREE.Group;
  x: number;
  y: number;
  z: number;
  homeX: number;
  homeZ: number;
  wpAngle: number;
  state: 'patrol' | 'inspect' | 'greet';
  stateTimer: number;
}

interface HostileEntity {
  kind: HostileKind;
  mesh: THREE.Group;
  hpBarGroup: THREE.Group;
  hpFill: THREE.Mesh;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  homeX: number;
  homeZ: number;
  angle: number;
  hp: number;
  maxHp: number;
  fireCooldown: number;
  stateTimer: number;
  respawnTimer: number;
  alive: boolean;
  grounded: boolean;
  aiState: 'patrol' | 'alert' | 'chase' | 'strafe' | 'windup' | 'pounce' | 'retreat';
  strafeDir: number;
  hitFlash: number;
  isBoss?: boolean;
}

interface ProjectileEntity {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  life: number;
  fromEnemy: boolean;
  damage: number;
  knockback: number;
  aoeRadius: number;
  gravityScale: number;
  color: number;
  visualOnly?: boolean;
}

interface ShockwaveEntity {
  mesh: THREE.Mesh;
  life: number;
  maxLife: number;
  maxRadius: number;
}

interface LootDropEntity {
  mesh: THREE.Mesh;
  kind: 'titanium' | 'crystals' | 'shield';
  amount: number;
  x: number;
  y: number;
  z: number;
  vy: number;
  life: number;
}

interface ObstacleCircle {
  x: number;
  z: number;
  r: number;
}

interface SparkParticle {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  life: number;
}

interface SpaceOrbEntity {
  mesh: THREE.Mesh;
  active: boolean;
  respawn: number;
}

interface SpaceEnemyEntity {
  mesh: THREE.Group;
  pos: THREE.Vector3;
  orbitAngle: number;
  orbitRadius: number;
  hp: number;
  alive: boolean;
  respawn: number;
  fireCooldown: number;
}

export class SpaceEngine {
  private container: HTMLElement;
  private callbacks: EngineCallbacks;
  private isSoftwareGl: boolean;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private clock = new THREE.Clock();
  private frameId = 0;
  private disposed = false;

  // Lighting
  private keyLight!: THREE.DirectionalLight;
  private hemiLight!: THREE.HemisphereLight;
  private rimLight!: THREE.DirectionalLight;
  private sunLight!: THREE.PointLight;

  // Root groups
  private spaceRoot = new THREE.Group();
  private surfaceRoot = new THREE.Group();
  private remoteRoot = new THREE.Group();

  // State
  private mode: GameMode = 'surface';
  private vehicleMode: SurfaceVehicleMode = 'foot';
  private cameraMode: CameraMode = 'third';
  private currentPlanetId: PlanetId = 'earth';
  private equippedWeapon: WeaponId = 'plasma_rifle';
  private upgrades: UpgradesState = { warpDriveLevel: 1, scannerRangeLevel: 1, jetpackLevel: 1, weaponLevel: 1 };
  private scannedSpeciesSet = new Set<string>();
  private savedStructures: PlacedStructure[] = [];
  private shield = 100;
  private lastHitTime = 0;
  private lastCombatNoisePos = new THREE.Vector3(9999, 0, 9999);
  private lastCombatNoiseTime = -10;

  // Input state
  private keys: Record<string, boolean> = {};
  private isDragging = false;
  private activePointerId: number | null = null;
  private lastPointerX = 0;
  private lastPointerY = 0;
  private dragMoved = 0;
  private camYaw = 0;
  private camPitch = 0.28;
  private camZoom = 11.5;
  private virtualMoveX = 0;
  private virtualMoveY = 0;
  private virtualActionJumpOrBoost = false;
  private virtualFiring = false;
  private virtualPitch = 0;
  private dashCooldown = 0;
  private dashInvulnTimer = 0;

  // Space mode actors
  private spaceShip!: THREE.Group;
  private spaceShipPos = new THREE.Vector3(270, 8, 24);
  private spaceShipVel = new THREE.Vector3();
  private spaceShipYaw = Math.PI;
  private spaceShipPitch = 0;
  private spacePlanets = new Map<PlanetId, { group: THREE.Group; mesh: THREE.Mesh; angle: number; config: PlanetConfig }>();
  private spaceOrbs: SpaceOrbEntity[] = [];
  private spaceEnemies: SpaceEnemyEntity[] = [];
  private asteroidBelt: THREE.InstancedMesh | null = null;
  private sunCorona: THREE.Mesh | null = null;
  private spaceStations: { mesh: THREE.Group; orbitRadius: number; angle: number; speed: number }[] = [];
  private spaceComets: { mesh: THREE.Group; rx: number; rz: number; angle: number; speed: number; yOff: number }[] = [];
  private autopilotTarget: PlanetId | null = null;

  // Surface mode actors
  private astronaut!: THREE.Group;
  private astronautPos = new THREE.Vector3(0, 0, 12);
  private astronautVelX = 0;
  private astronautVelY = 0;
  private astronautVelZ = 0;
  private astronautYaw = Math.PI;
  private astronautGrounded = true;
  private isSwimming = false;
  private wasUnderwaterCam = false;
  private waterRippleTimer = 0;
  private walkCycle = 0;
  private fpsWeaponGroup = new THREE.Group();
  private fpsRecoil = 0;
  private fpsBob = 0;

  private rover!: THREE.Group;
  private roverPos = new THREE.Vector3(9.5, 0, 7.5);
  private roverSpeed = 0;
  private roverVelY = 0;
  private roverYaw = Math.PI;

  private landedShip!: THREE.Group;
  private terrainMesh: THREE.Mesh | null = null;
  private waterMesh: THREE.Mesh | null = null;
  private skyParticles: THREE.Points | null = null;
  private auroraBand: THREE.Mesh | null = null;
  private landmarks: THREE.Group[] = [];
  private monoliths: { id: string; name: string; mesh: THREE.Group; x: number; y: number; z: number; discovered: boolean }[] = [];
  private discoveredRelicIds = new Set<string>();
  private shootingStars: { mesh: THREE.Mesh; speed: number; angle: number; height: number }[] = [];
  private floraList: FloraEntity[] = [];
  private faunaList: FaunaEntity[] = [];
  private resourceList: ResourceEntity[] = [];
  private npcList: NpcEntity[] = [];
  private hostileList: HostileEntity[] = [];
  private rockObstacles: ObstacleCircle[] = [];
  private lootDrops: LootDropEntity[] = [];
  private shockwaves: ShockwaveEntity[] = [];
  private projectiles: ProjectileEntity[] = [];
  private sparks: SparkParticle[] = [];
  private structureMeshes: THREE.Group[] = [];
  private turretCooldowns = new Map<THREE.Group, number>();
  private shieldZapCooldown = new Map<THREE.Group, number>();
  private hasRoverGarageOnPlanet = false;
  private fireCooldown = 0;
  private scanPulseMesh!: THREE.Mesh;
  private scanPulseTimer = 0;

  // Build mode
  private activeBuildType: StructureType | null = null;
  private buildPreviewGroup: THREE.Group | null = null;
  private buildRotationY = 0;
  private buildPlacementPos = new THREE.Vector3();
  private buildValid = false;

  // Transition state
  private takeoffAnim = 0;
  private landingAnim = 0;
  private lastTelemetryEmit = 0;
  private shadowTex: THREE.CanvasTexture;
  private padTex: THREE.CanvasTexture;
  private techTex: THREE.CanvasTexture;
  private remoteActors = new Map<
    string,
    {
      state: RemotePlayerState;
      group: THREE.Group;
      astronaut: THREE.Group;
      rover: THREE.Group;
      ship: THREE.Group;
      labelSprite: THREE.Sprite;
      targetPos: THREE.Vector3;
      curPos: THREE.Vector3;
      targetYaw: number;
      targetPitch: number;
      animPhase: number;
    }
  >();

  constructor(
    container: HTMLElement,
    initialPlanet: PlanetId,
    initialMode: GameMode,
    structures: PlacedStructure[],
    scannedSpecies: string[],
    upgrades: UpgradesState,
    equippedWeapon: WeaponId,
    callbacks: EngineCallbacks,
  ) {
    this.container = container;
    this.currentPlanetId = initialPlanet;
    this.mode = initialMode;
    this.savedStructures = structures;
    this.scannedSpeciesSet = new Set(scannedSpecies);
    this.upgrades = upgrades;
    this.equippedWeapon = equippedWeapon;
    this.callbacks = callbacks;

    this.isSoftwareGl = this.detectSoftwareWebGL();
    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.78;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    const w = container.clientWidth || window.innerWidth;
    const h = Math.max(1, container.clientHeight || window.innerHeight);
    this.renderer.setSize(w, h);

    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    const pmremGenerator = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environmentIntensity = 0.3;
    pmremGenerator.dispose();

    this.camera = new THREE.PerspectiveCamera(64, w / h, 0.18, 3600);
    this.scene.add(this.camera);
    this.fpsWeaponGroup.position.set(0.32, -0.26, -0.58);
    this.fpsWeaponGroup.visible = false;
    this.camera.add(this.fpsWeaponGroup);

    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    this.shadowTex = createRadialShadowTexture();
    this.padTex = createLandingPadTexture(maxAniso);
    this.techTex = createTechPanelTexture(maxAniso);

    this.setupLighting();
    this.scene.add(this.spaceRoot);
    this.scene.add(this.surfaceRoot);
    this.scene.add(this.remoteRoot);

    this.buildSolarSystem(maxAniso);
    this.applyMode(this.mode, this.currentPlanetId, true);

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.bindEvents();
    this.startLoop();
  }

  private detectSoftwareWebGL(): boolean {
    try {
      const canvas = document.createElement('canvas');
      const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
      if (!gl) return true;
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
      const gpu = String(gl.getParameter(param));
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    } catch {
      return true;
    }
  }

  private setupLighting() {
    this.hemiLight = new THREE.HemisphereLight(0x84aee0, 0x111827, 0.46);
    this.scene.add(this.hemiLight);

    this.keyLight = new THREE.DirectionalLight(0xe6d3ad, 1.05);
    this.keyLight.position.set(70, 110, 60);
    this.keyLight.castShadow = !this.isSoftwareGl;
    this.keyLight.shadow.mapSize.width = 1024;
    this.keyLight.shadow.mapSize.height = 1024;
    const d = 80;
    this.keyLight.shadow.camera.left = -d;
    this.keyLight.shadow.camera.right = d;
    this.keyLight.shadow.camera.top = d;
    this.keyLight.shadow.camera.bottom = -d;
    this.keyLight.shadow.camera.near = 2;
    this.keyLight.shadow.camera.far = 300;
    this.keyLight.shadow.bias = -0.0005;
    this.keyLight.shadow.normalBias = 0.02;
    this.scene.add(this.keyLight);
    this.scene.add(this.keyLight.target);

    this.rimLight = new THREE.DirectionalLight(0x5b8ec9, 0.24);
    this.rimLight.position.set(-55, 42, -65);
    this.scene.add(this.rimLight);

    this.sunLight = new THREE.PointLight(0xe8d09e, 1.55, 2600, 0.22);
    this.sunLight.position.set(0, 0, 0);
    this.spaceRoot.add(this.sunLight);
  }

  // ============================================================
  // OPEN-WORLD SOLAR SYSTEM CONSTRUCTION
  // ============================================================
  private buildSolarSystem(maxAniso: number) {
    // Deep Nebula Sky Dome
    const spaceSky = new THREE.Mesh(
      new THREE.SphereGeometry(2200, 24, 16),
      new THREE.MeshBasicMaterial({
        map: createNebulaSkyTexture(0x0b1638, 0x1e1b4b),
        side: THREE.BackSide,
      }),
    );
    this.spaceRoot.add(spaceSky);

    // Deep starfield
    const starCount = 3000;
    const starPositions = new Float32Array(starCount * 3);
    const starColors = new Float32Array(starCount * 3);
    for (let i = 0; i < starCount; i++) {
      const r = 1150 + Math.random() * 950;
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      starPositions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      starPositions[i * 3 + 1] = r * Math.cos(phi);
      starPositions[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);

      const tint = 0.75 + Math.random() * 0.25;
      _color.setHSL(0.55 + Math.random() * 0.18, 0.35, tint);
      starColors[i * 3] = _color.r;
      starColors[i * 3 + 1] = _color.g;
      starColors[i * 3 + 2] = _color.b;
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPositions, 3));
    starGeo.setAttribute('color', new THREE.BufferAttribute(starColors, 3));
    const starMat = new THREE.PointsMaterial({ size: 3.0, vertexColors: true, sizeAttenuation: true });
    this.spaceRoot.add(new THREE.Points(starGeo, starMat));

    // Sun + soft corona
    const sunCore = new THREE.Mesh(
      new THREE.SphereGeometry(38, 32, 32),
      new THREE.MeshBasicMaterial({ color: 0xdcb562 }),
    );
    this.spaceRoot.add(sunCore);

    this.sunCorona = new THREE.Mesh(
      new THREE.SphereGeometry(45, 32, 32),
      new THREE.MeshBasicMaterial({
        color: 0xd97706,
        transparent: true,
        opacity: 0.22,
        side: THREE.BackSide,
      }),
    );
    this.spaceRoot.add(this.sunCorona);

    // All 8 planets + orbits + rings
    for (const cfg of PLANETS) {
      const orbitPoints: THREE.Vector3[] = [];
      const segments = 128;
      for (let i = 0; i <= segments; i++) {
        const a = (i / segments) * Math.PI * 2;
        orbitPoints.push(new THREE.Vector3(Math.cos(a) * cfg.orbitRadius, 0, Math.sin(a) * cfg.orbitRadius));
      }
      const orbitGeo = new THREE.BufferGeometry().setFromPoints(orbitPoints);
      const orbitLine = new THREE.Line(
        orbitGeo,
        new THREE.LineBasicMaterial({ color: cfg.atmosphereColor, transparent: true, opacity: 0.25 }),
      );
      this.spaceRoot.add(orbitLine);

      const planetGroup = new THREE.Group();
      const tex = createPlanetSpaceTexture(cfg, maxAniso);
      const planetMat = new THREE.MeshStandardMaterial({
        map: tex,
        roughness: 0.62,
        metalness: 0.1,
      });
      const planetMesh = new THREE.Mesh(new THREE.SphereGeometry(cfg.spaceRadius, 32, 24), planetMat);
      planetGroup.add(planetMesh);

      const atmo = new THREE.Mesh(
        new THREE.SphereGeometry(cfg.spaceRadius * 1.13, 24, 18),
        new THREE.MeshBasicMaterial({
          color: cfg.atmosphereColor,
          transparent: true,
          opacity: 0.2,
          side: THREE.BackSide,
        }),
      );
      planetGroup.add(atmo);

      if (cfg.hasRings && cfg.ringInner && cfg.ringOuter) {
        const ringGeo = new THREE.RingGeometry(cfg.ringInner, cfg.ringOuter, 64);
        ringGeo.rotateX(Math.PI / 2);
        const ringMat = new THREE.MeshStandardMaterial({
          color: cfg.ringColor || 0xfde68a,
          roughness: 0.7,
          metalness: 0.1,
          side: THREE.DoubleSide,
          transparent: true,
          opacity: 0.78,
        });
        const ringMesh = new THREE.Mesh(ringGeo, ringMat);
        ringMesh.rotation.z = cfg.ringTilt || 0.35;
        planetGroup.add(ringMesh);
      }

      const x = Math.cos(cfg.initialAngle) * cfg.orbitRadius;
      const z = Math.sin(cfg.initialAngle) * cfg.orbitRadius;
      planetGroup.position.set(x, 0, z);
      this.spaceRoot.add(planetGroup);
      this.spacePlanets.set(cfg.id, { group: planetGroup, mesh: planetMesh, angle: cfg.initialAngle, config: cfg });
    }

    // Asteroid Belt between Mars and Jupiter
    const asteroidCount = 220;
    const astGeo = new THREE.DodecahedronGeometry(1.7, 0);
    const astMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.88, metalness: 0.2 });
    this.asteroidBelt = new THREE.InstancedMesh(astGeo, astMat, asteroidCount);
    for (let i = 0; i < asteroidCount; i++) {
      const a = (i / asteroidCount) * Math.PI * 2 + Math.random() * 0.1;
      const r = 415 + Math.random() * 42;
      _dummy.position.set(Math.cos(a) * r, (Math.random() - 0.5) * 16, Math.sin(a) * r);
      _dummy.rotation.set(Math.random() * Math.PI, Math.random() * Math.PI, Math.random() * Math.PI);
      _dummy.scale.setScalar(0.55 + Math.random() * 1.5);
      _dummy.updateMatrix();
      this.asteroidBelt.setMatrixAt(i, _dummy.matrix);
    }
    this.asteroidBelt.instanceMatrix.needsUpdate = true;
    this.asteroidBelt.computeBoundingSphere();
    this.spaceRoot.add(this.asteroidBelt);

    // Space Crystal Orbs
    const orbGeo = new THREE.OctahedronGeometry(2.4, 0);
    const orbMat = new THREE.MeshStandardMaterial({
      color: 0x22d3ee,
      emissive: 0x06b6d4,
      emissiveIntensity: 0.75,
      roughness: 0.22,
      metalness: 0.4,
    });
    for (let i = 0; i < 40; i++) {
      const r = 135 + (i / 40) * 730;
      const a = i * 1.15;
      const orb = new THREE.Mesh(orbGeo, orbMat);
      orb.position.set(Math.cos(a) * r, (Math.random() - 0.5) * 10, Math.sin(a) * r);
      this.spaceRoot.add(orb);
      this.spaceOrbs.push({ mesh: orb, active: true, respawn: 0 });
    }

    // Orbital Research Stations & Sweeping Comets for immersive deep space
    const stationSpecs = [
      { r: 292, angle: 0.55, speed: 0.032, color: 0x38bdf8 },
      { r: 585, angle: 3.1, speed: 0.018, color: 0xf59e0b },
    ];
    stationSpecs.forEach((st) => {
      const mesh = createSpaceStationModel(st.color);
      mesh.scale.setScalar(1.9);
      mesh.position.set(Math.cos(st.angle) * st.r, 12, Math.sin(st.angle) * st.r);
      this.spaceRoot.add(mesh);
      this.spaceStations.push({ mesh, orbitRadius: st.r, angle: st.angle, speed: st.speed });
    });

    const cometSpecs = [
      { rx: 380, rz: 660, angle: 0.4, speed: 0.14, yOff: 22, color: 0x7dd3fc },
      { rx: 740, rz: 460, angle: 2.5, speed: 0.11, yOff: -18, color: 0xa5f3fc },
      { rx: 920, rz: 620, angle: 4.3, speed: 0.09, yOff: 14, color: 0xc084fc },
    ];
    cometSpecs.forEach((cm) => {
      const mesh = createCometModel(cm.color);
      this.spaceRoot.add(mesh);
      this.spaceComets.push({ mesh, rx: cm.rx, rz: cm.rz, angle: cm.angle, speed: cm.speed, yOff: cm.yOff });
    });

    // Space Pirate Rogue Fighters (reduced count for comfortable space travel)
    for (let i = 0; i < 8; i++) {
      const r = 210 + i * 85;
      const a = i * 1.95;
      const drone = i % 3 === 0 ? createHostileNpcModel() : createRogueDroneModel();
      drone.scale.setScalar(i % 3 === 0 ? 2.1 : 2.5);
      drone.position.set(Math.cos(a) * r, (i % 3 - 1) * 6, Math.sin(a) * r);
      this.spaceRoot.add(drone);
      this.spaceEnemies.push({
        mesh: drone,
        pos: drone.position.clone(),
        orbitAngle: a,
        orbitRadius: r,
        hp: 3,
        alive: true,
        respawn: 0,
        fireCooldown: 2.0 + (i % 4) * 0.5,
      });
    }

    // Player Spaceship
    this.spaceShip = createSpaceshipModel(this.isSoftwareGl, this.techTex);
    this.spaceShip.scale.setScalar(1.35);
    this.spaceRoot.add(this.spaceShip);
  }

  // ============================================================
  // EXPANDED PLANETARY SURFACE OPEN WORLD (560x560)
  // ============================================================
  private disposeGroupChildren(group: THREE.Group) {
    while (group.children.length > 0) {
      const child = group.children[0];
      group.remove(child);
      child.traverse((obj) => {
        const m = obj as THREE.Mesh;
        if (m.geometry) m.geometry.dispose();
        if (m.material) {
          if (Array.isArray(m.material)) m.material.forEach((mat) => mat.dispose());
          else m.material.dispose();
        }
      });
    }
  }

  private createHealthBarMesh(yOffset: number): { hpBarGroup: THREE.Group; hpFill: THREE.Mesh } {
    const hpBarGroup = new THREE.Group();
    hpBarGroup.position.y = yOffset;
    hpBarGroup.visible = false;
    const bg = new THREE.Mesh(
      new THREE.PlaneGeometry(1.5, 0.18),
      new THREE.MeshBasicMaterial({ color: 0x0f172a, side: THREE.DoubleSide }),
    );
    hpBarGroup.add(bg);
    const fillGeo = new THREE.PlaneGeometry(1.42, 0.11);
    fillGeo.translate(0.71, 0, 0);
    const hpFill = new THREE.Mesh(
      fillGeo,
      new THREE.MeshBasicMaterial({ color: 0xef4444, side: THREE.DoubleSide }),
    );
    hpFill.position.set(-0.71, 0, 0.01);
    hpBarGroup.add(hpFill);
    return { hpBarGroup, hpFill };
  }

  private buildPlanetSurface(planet: PlanetConfig) {
    this.disposeGroupChildren(this.surfaceRoot);
    this.floraList = [];
    this.faunaList = [];
    this.resourceList = [];
    this.npcList = [];
    this.hostileList = [];
    this.rockObstacles = [];
    this.landmarks = [];
    this.monoliths = [];
    this.shootingStars = [];
    this.lootDrops = [];
    this.shockwaves = [];
    this.projectiles = [];
    this.sparks = [];
    this.structureMeshes = [];
    this.turretCooldowns.clear();
    this.shieldZapCooldown.clear();
    this.hasRoverGarageOnPlanet = false;
    this.vehicleMode = 'foot';
    this.isSwimming = false;
    this.wasUnderwaterCam = false;
    this.waterRippleTimer = 0;

    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    this.scene.background = new THREE.Color(planet.skyColor);
    this.scene.fog = new THREE.FogExp2(planet.fogColor, planet.fogDensity * 0.62);

    this.hemiLight.color.setHex(planet.ambientSky);
    this.hemiLight.groundColor.setHex(planet.ambientGround);
    this.hemiLight.intensity = 0.46;
    this.keyLight.color.setHex(planet.sunColor);
    this.keyLight.intensity = planet.sunIntensity * 0.56;

    // Sky Dome with stars / deep atmospheric gradient covering 960x960 world
    const skyDome = new THREE.Mesh(
      new THREE.SphereGeometry(680, 28, 18),
      new THREE.MeshBasicMaterial({
        map: createNebulaSkyTexture(planet.skyColor, planet.fogColor),
        side: THREE.BackSide,
      }),
    );
    this.surfaceRoot.add(skyDome);

    // Subtle High-Altitude Aurora Ribbon
    this.auroraBand = new THREE.Mesh(
      new THREE.TorusGeometry(420, 18, 8, 56),
      new THREE.MeshBasicMaterial({
        color: planet.atmosphereColor,
        transparent: true,
        opacity: 0.065,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    this.auroraBand.position.set(0, 185, -60);
    this.auroraBand.rotation.set(1.38, 0.22, 0.15);
    this.surfaceRoot.add(this.auroraBand);

    // Animated Shooting Stars / Sky Meteors across the horizon
    for (let i = 0; i < 2; i++) {
      const meteor = new THREE.Mesh(
        new THREE.ConeGeometry(0.42, 16, 8),
        new THREE.MeshBasicMaterial({ color: i === 0 ? 0xfef08a : planet.atmosphereColor, transparent: true, opacity: 0.72 }),
      );
      meteor.rotation.z = Math.PI / 2;
      this.surfaceRoot.add(meteor);
      this.shootingStars.push({ mesh: meteor, speed: 0.16 + i * 0.08, angle: i * Math.PI, height: 188 + i * 28 });
    }

    // Neighboring Moon + Soft Horizon Sun Disc
    const moon = new THREE.Mesh(
      new THREE.SphereGeometry(30, 20, 16),
      new THREE.MeshStandardMaterial({
        color: planet.atmosphereColor,
        emissive: planet.atmosphereColor,
        emissiveIntensity: 0.1,
        roughness: 0.86,
      }),
    );
    moon.position.set(-310, 230, -390);
    this.surfaceRoot.add(moon);

    const sunOrb = new THREE.Mesh(
      new THREE.SphereGeometry(18, 16, 12),
      new THREE.MeshBasicMaterial({ color: 0xd6bf84 }),
    );
    sunOrb.position.set(340, 255, -400);
    this.surfaceRoot.add(sunOrb);

    if (planet.hasRings) {
      const skyRing = new THREE.Mesh(
        new THREE.RingGeometry(340, 500, 64),
        new THREE.MeshBasicMaterial({
          color: planet.ringColor || 0xc8b278,
          transparent: true,
          opacity: 0.26,
          side: THREE.DoubleSide,
        }),
      );
      skyRing.position.set(220, 230, -320);
      skyRing.rotation.set(0.95, 0.35, 0.2);
      this.surfaceRoot.add(skyRing);
    }

    // Expanded 960x960 Open-World Terrain Mesh
    const size = 960;
    const segs = 148;
    const terrainGeo = new THREE.PlaneGeometry(size, size, segs, segs);
    terrainGeo.rotateX(-Math.PI / 2);
    const posAttr = terrainGeo.attributes.position;
    const colors = new Float32Array(posAttr.count * 3);
    const cA = new THREE.Color(planet.groundColorA);
    const cB = new THREE.Color(planet.groundColorB);

    for (let i = 0; i < posAttr.count; i++) {
      const x = posAttr.getX(i);
      const z = posAttr.getZ(i);
      const y = groundHeightAt(planet, x, z);
      posAttr.setY(i, y);

      const t = THREE.MathUtils.clamp((y + 5) / 13, 0, 1);
      _color.copy(cA).lerp(cB, t);
      colors[i * 3] = _color.r;
      colors[i * 3 + 1] = _color.g;
      colors[i * 3 + 2] = _color.b;
    }
    terrainGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    terrainGeo.computeVertexNormals();

    const terrainTex = createTerrainDetailTexture(planet, maxAniso);
    const terrainMat = new THREE.MeshStandardMaterial({
      map: terrainTex,
      vertexColors: true,
      roughness: 0.85,
      metalness: 0.05,
    });
    this.terrainMesh = new THREE.Mesh(terrainGeo, terrainMat);
    this.terrainMesh.receiveShadow = true;
    this.surfaceRoot.add(this.terrainMesh);

    if (planet.waterLevel !== undefined && planet.waterColor !== undefined) {
      const waterGeo = new THREE.PlaneGeometry(size, size);
      waterGeo.rotateX(-Math.PI / 2);
      const waterMat = new THREE.MeshStandardMaterial({
        color: planet.waterColor,
        roughness: 0.34,
        metalness: 0.22,
        transparent: true,
        opacity: 0.78,
      });
      this.waterMesh = new THREE.Mesh(waterGeo, waterMat);
      this.waterMesh.position.y = planet.waterLevel;
      this.surfaceRoot.add(this.waterMesh);
    } else {
      this.waterMesh = null;
    }

    // Floating Atmospheric Spores / Fireflies Particles across expanded world
    const sporeCount = 340;
    const sporePos = new Float32Array(sporeCount * 3);
    for (let i = 0; i < sporeCount; i++) {
      const a = Math.random() * Math.PI * 2;
      const r = 12 + Math.random() * 360;
      const x = Math.cos(a) * r;
      const z = Math.sin(a) * r;
      sporePos[i * 3] = x;
      sporePos[i * 3 + 1] = groundHeightAt(planet, x, z) + 1.5 + Math.random() * 14;
      sporePos[i * 3 + 2] = z;
    }
    const sporeGeo = new THREE.BufferGeometry();
    sporeGeo.setAttribute('position', new THREE.BufferAttribute(sporePos, 3));
    this.skyParticles = new THREE.Points(
      sporeGeo,
      new THREE.PointsMaterial({
        color: planet.atmosphereColor,
        size: 0.42,
        transparent: true,
        opacity: 0.36,
      }),
    );
    this.surfaceRoot.add(this.skyParticles);

    // Central Starport Landing Pad + Outpost Props
    const padBase = new THREE.Mesh(
      new THREE.CylinderGeometry(7.6, 8.3, 0.36, 28),
      new THREE.MeshStandardMaterial({ map: this.padTex, roughness: 0.5, metalness: 0.4 }),
    );
    padBase.position.set(0, groundHeightAt(planet, 0, 0) + 0.18, 0);
    padBase.receiveShadow = true;
    this.surfaceRoot.add(padBase);

    const outpostProps = createStarportOutpostProps(this.techTex);
    outpostProps.position.set(0, groundHeightAt(planet, 0, 0), 0);
    this.surfaceRoot.add(outpostProps);

    // Parked Hero Spaceship
    this.landedShip = createSpaceshipModel(this.isSoftwareGl, this.techTex);
    this.landedShip.scale.setScalar(1.35);
    this.landedShip.position.set(0, groundHeightAt(planet, 0, 0) + 0.36, 0);
    this.landedShip.rotation.y = Math.PI * 0.15;
    this.surfaceRoot.add(this.landedShip);

    // Drivable Planetary Rover parked on Rover Bay Pad!
    this.rover = createRoverModel(this.isSoftwareGl, this.techTex);
    this.roverPos.set(9.5, groundHeightAt(planet, 9.5, 7.5) + 0.16, 7.5);
    this.roverSpeed = 0;
    this.roverYaw = Math.PI;
    this.rover.position.copy(this.roverPos);
    this.rover.rotation.y = this.roverYaw;
    this.surfaceRoot.add(this.rover);

    // 3 Interactive Friendly Colonist NPCs with Patrol/Inspect AI
    const npcCoords: [number, number][] = [
      [-6.5, 8.2],
      [6.0, -7.2],
      [-8.5, -5.0],
    ];
    OUTPOST_NPCS.forEach((profile, idx) => {
      const [nx, nz] = npcCoords[idx % npcCoords.length];
      const ny = groundHeightAt(planet, nx, nz);
      const npcMesh = createNpcModel(profile);
      npcMesh.position.set(nx, ny, nz);
      npcMesh.lookAt(0, ny, 11);
      this.surfaceRoot.add(npcMesh);
      this.npcList.push({
        profile,
        mesh: npcMesh,
        x: nx,
        y: ny,
        z: nz,
        homeX: nx,
        homeZ: nz,
        wpAngle: idx * 2.1,
        state: 'patrol',
        stateTimer: 2 + idx,
      });
    });

    // 10 Glowing Bioluminescent Geyser Landmarks scattered across the expanded 960x960 world
    for (let i = 0; i < 10; i++) {
      const a = i * ((Math.PI * 2) / 10) + planet.terrainSeed * 0.4;
      const dist = 62 + (i % 3) * 95 + (i > 5 ? 55 : 0);
      const lx = Math.cos(a) * dist;
      const lz = Math.sin(a) * dist;
      const ly = groundHeightAt(planet, lx, lz);
      const landmark = createPlanetLandmarkModel(planet.atmosphereColor);
      landmark.position.set(lx, ly, lz);
      this.surfaceRoot.add(landmark);
      this.landmarks.push(landmark);
      this.rockObstacles.push({ x: lx, z: lz, r: 3.1 });
    }

    // 5 Ancient Scannable Alien Monolith Sanctuaries across the world
    const relicTitles = ['Monolito Solar', 'Altar Estelar', 'Obelisco Cósmico', 'Santuario Orbital', 'Núcleo Ancestral'];
    for (let i = 0; i < 5; i++) {
      const a = i * ((Math.PI * 2) / 5) + planet.terrainSeed * 0.75 + 0.5;
      const dist = 56 + i * 62;
      const mx = Math.cos(a) * dist;
      const mz = Math.sin(a) * dist;
      const my = groundHeightAt(planet, mx, mz);
      const monolith = createAncientMonolithModel(planet.atmosphereColor);
      monolith.position.set(mx, my, mz);
      this.surfaceRoot.add(monolith);
      this.rockObstacles.push({ x: mx, z: mz, r: 3.3 });
      const relicId = `${planet.id}_relic_${i}`;
      this.monoliths.push({
        id: relicId,
        name: `${relicTitles[i]} de ${planet.name}`,
        mesh: monolith,
        x: mx,
        y: my,
        z: mz,
        discovered: this.discoveredRelicIds.has(relicId),
      });
    }

    // 240 Instanced Perimeter Rocks + Solid Collision Bounds across expanded world
    const rockCount = 240;
    const rockGeo = new THREE.DodecahedronGeometry(1.5, 0);
    const rockMat = new THREE.MeshStandardMaterial({
      color: planet.rockColor,
      roughness: 0.9,
      metalness: 0.08,
    });
    const instancedRocks = new THREE.InstancedMesh(rockGeo, rockMat, rockCount);
    instancedRocks.castShadow = !this.isSoftwareGl;
    instancedRocks.receiveShadow = true;
    for (let i = 0; i < rockCount; i++) {
      const a = i * 2.39996 + planet.terrainSeed;
      const dist = 30 + ((i * 29) % 362);
      const rx = Math.cos(a) * dist;
      const rz = Math.sin(a) * dist;
      const ry = groundHeightAt(planet, rx, rz);
      _dummy.position.set(rx, ry + 0.4, rz);
      _dummy.rotation.set(i * 0.7, i * 1.3, 0);
      const sc = 0.7 + (i % 6) * 0.52;
      _dummy.scale.set(sc * 1.2, sc * 0.85, sc);
      _dummy.updateMatrix();
      instancedRocks.setMatrixAt(i, _dummy.matrix);
      this.rockObstacles.push({ x: rx, z: rz, r: sc * 1.25 });
    }
    instancedRocks.instanceMatrix.needsUpdate = true;
    instancedRocks.computeBoundingSphere();
    this.surfaceRoot.add(instancedRocks);

    // Rich Living Flora (92 specimens across expanded terrain)
    for (let i = 0; i < 92; i++) {
      const species = planet.flora[i % 2];
      const a = i * 1.54 + planet.terrainSeed * 0.5;
      const dist = i < 4 ? 17 + i * 3.5 : 26 + ((i * 23) % 355);
      const fx = Math.cos(a) * dist;
      const fz = Math.sin(a) * dist;
      const fy = groundHeightAt(planet, fx, fz);

      const mesh = createFloraModel(species);
      mesh.position.set(fx, fy, fz);
      mesh.rotation.y = (i * 1.1) % (Math.PI * 2);
      this.surfaceRoot.add(mesh);
      this.floraList.push({ id: `${species.id}_${i}`, species, mesh, x: fx, y: fy, z: fz, phase: i * 0.7 });
    }

    // Rich Living Fauna (42 creatures with Flocking + Grazing + Fleeing AI)
    for (let i = 0; i < 42; i++) {
      const species = planet.fauna[i % 2];
      const a = i * 1.85 + planet.terrainSeed;
      const dist = i < 3 ? 19 + i * 4 : 26 + ((i * 29) % 335);
      const x = Math.cos(a) * dist;
      const z = Math.sin(a) * dist;
      const groundY = groundHeightAt(planet, x, z);
      const flyAlt = species.isFlying ? 5.2 + (i % 3) * 2.8 : 0;
      const y = groundY + flyAlt;

      const mesh = createFaunaModel(species);
      mesh.position.set(x, y, z);
      this.surfaceRoot.add(mesh);

      this.faunaList.push({
        id: `${species.id}_${i}`,
        species,
        mesh,
        x,
        y,
        z,
        vx: 0,
        vz: 0,
        angle: a,
        speed: species.isFlying ? 5.4 : 2.6 + (i % 3) * 0.65,
        phase: i * 0.9,
        homeX: x,
        homeZ: z,
        baseFlyAlt: flyAlt,
        state: i % 3 === 0 ? 'graze' : 'wander',
        stateTimer: 1.5 + (i % 4),
      });
    }

    // Harvestable Titanium & Crystal Nodes (40 nodes across expanded terrain)
    for (let i = 0; i < 40; i++) {
      const kind = i % 2 === 0 ? 'titanium' : 'crystals';
      const a = i * 2.75 + 0.8;
      const dist = i < 3 ? 15 + i * 4 : 28 + ((i * 31) % 342);
      const rx = Math.cos(a) * dist;
      const rz = Math.sin(a) * dist;
      const ry = groundHeightAt(planet, rx, rz);

      const mesh = createResourceNodeModel(kind);
      mesh.position.set(rx, ry, rz);
      this.surfaceRoot.add(mesh);

      this.resourceList.push({
        id: `res_${planet.id}_${i}`,
        kind,
        mesh,
        x: rx,
        y: ry,
        z: rz,
        collected: false,
        respawnTimer: 0,
      });
    }

    // 7 Balanced Hostile Patrols placed away from the starting outpost (98m..345m) for peaceful exploration
    const hostileSpawns: { kind: HostileKind; dist: number; angle: number; isBoss?: boolean }[] = [
      { kind: 'drone', dist: 98, angle: 0.6 },
      { kind: 'stalker', dist: 136, angle: 2.1 },
      { kind: 'pirate_npc', dist: 172, angle: 3.8 },
      { kind: 'golem', dist: 215, angle: 5.2 },
      { kind: 'drone', dist: 255, angle: 1.3 },
      { kind: 'stalker', dist: 298, angle: 4.4 },
      { kind: 'golem', dist: 345, angle: 2.8, isBoss: true },
    ];

    hostileSpawns.forEach((sp, i) => {
      const a = sp.angle + planet.terrainSeed * 0.35;
      const dx = Math.cos(a) * sp.dist;
      const dz = Math.sin(a) * sp.dist;
      const dy = groundHeightAt(planet, dx, dz);

      let hMesh: THREE.Group;
      let maxHp = 3;
      let barY = 2.9;

      if (sp.kind === 'stalker') {
        hMesh = createStalkerMobModel(planet.atmosphereColor);
        maxHp = 3.5;
        barY = 2.4;
      } else if (sp.kind === 'golem') {
        hMesh = createGolemMobModel(planet.rockColor, planet.atmosphereColor);
        maxHp = sp.isBoss ? 12 : 7;
        barY = 4.4;
      } else if (sp.kind === 'pirate_npc') {
        hMesh = createHostileNpcModel();
        maxHp = sp.isBoss ? 7.5 : 4;
        barY = 3.15;
      } else {
        hMesh = createRogueDroneModel();
        maxHp = 3.5;
        barY = 3.0;
      }

      if (sp.isBoss) {
        hMesh.scale.setScalar(1.36);
      }

      const { hpBarGroup, hpFill } = this.createHealthBarMesh(barY);
      hMesh.add(hpBarGroup);
      hMesh.position.set(dx, dy, dz);
      this.surfaceRoot.add(hMesh);

      this.hostileList.push({
        kind: sp.kind,
        mesh: hMesh,
        hpBarGroup,
        hpFill,
        x: dx,
        y: dy,
        z: dz,
        vx: 0,
        vy: 0,
        vz: 0,
        homeX: dx,
        homeZ: dz,
        angle: a,
        hp: maxHp,
        maxHp,
        fireCooldown: 1.4 + (i % 5) * 0.3,
        stateTimer: 1.0,
        respawnTimer: 0,
        alive: true,
        grounded: true,
        aiState: 'patrol',
        strafeDir: i % 2 === 0 ? 1 : -1,
        hitFlash: 0,
        isBoss: sp.isBoss,
      });
    });

    // Existing saved structures
    this.rebuildSavedStructures(planet);

    // Astronaut Explorer with currently equipped 3D weapon
    this.astronaut = createAstronautModel();
    this.applyEquippedWeaponMesh();
    this.astronautPos.set(0, groundHeightAt(planet, 0, 11.5), 11.5);
    this.astronautVelX = 0;
    this.astronautVelY = 0;
    this.astronautVelZ = 0;
    this.astronautGrounded = true;
    this.astronautYaw = Math.PI;
    this.astronaut.position.copy(this.astronautPos);

    const contactShadow = new THREE.Mesh(
      new THREE.PlaneGeometry(1.8, 1.8),
      new THREE.MeshBasicMaterial({ map: this.shadowTex, transparent: true, depthWrite: false, opacity: 0.55 }),
    );
    contactShadow.rotation.x = -Math.PI / 2;
    contactShadow.position.y = 0.04;
    this.astronaut.add(contactShadow);
    this.surfaceRoot.add(this.astronaut);

    // Scanner pulse ring
    this.scanPulseMesh = new THREE.Mesh(
      new THREE.RingGeometry(0.6, 0.95, 32),
      new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.85,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    this.scanPulseMesh.rotation.x = -Math.PI / 2;
    this.scanPulseMesh.visible = false;
    this.surfaceRoot.add(this.scanPulseMesh);

    if (this.activeBuildType) {
      this.setBuildMode(this.activeBuildType);
    }

    this.camYaw = 0;
    this.camPitch = this.cameraMode === 'first' ? 0 : 0.28;
    this.camera.position.set(this.astronautPos.x, this.astronautPos.y + 5.5, this.astronautPos.z + 10);
    this.camera.lookAt(this.astronautPos.x, this.astronautPos.y + 1.5, this.astronautPos.z);
    this.applyEquippedWeaponMesh();
    this.syncCameraVisibility();
  }

  private rebuildSavedStructures(planet: PlanetConfig) {
    this.structureMeshes.forEach((m) => {
      this.surfaceRoot.remove(m);
    });
    this.structureMeshes = [];
    this.turretCooldowns.clear();
    this.shieldZapCooldown.clear();

    const onPlanet = this.savedStructures.filter((s) => s.planetId === planet.id);
    this.hasRoverGarageOnPlanet = onPlanet.some((s) => s.type === 'rover_garage');
    for (const s of onPlanet) {
      const mesh = createStructureModel(s.type, this.isSoftwareGl, false, this.techTex);
      const y = groundHeightAt(planet, s.x, s.z);
      mesh.position.set(s.x, y, s.z);
      mesh.rotation.y = s.rotationY;
      mesh.userData.structureType = s.type;
      this.surfaceRoot.add(mesh);
      this.structureMeshes.push(mesh);
      if (s.type === 'defense_turret' || s.type === 'missile_battery') {
        this.turretCooldowns.set(mesh, 0);
      } else if (s.type === 'shield_generator') {
        this.shieldZapCooldown.set(mesh, 0);
      }
    }
  }

  // ============================================================
  // PUBLIC GAMEPLAY CONTROLS
  // ============================================================
  private syncCameraVisibility() {
    const showFpsFoot = this.mode === 'surface' && this.vehicleMode === 'foot' && this.cameraMode === 'first';
    if (this.astronaut) {
      this.astronaut.visible = this.mode === 'surface' && this.vehicleMode === 'foot' && this.cameraMode === 'third';
    }
    this.fpsWeaponGroup.visible = showFpsFoot && !this.activeBuildType;
  }

  public toggleCameraMode() {
    if (this.mode !== 'surface') return;
    this.cameraMode = this.cameraMode === 'third' ? 'first' : 'third';
    this.syncCameraVisibility();
    soundEngine.playEnterVehicle();
  }

  private applyEquippedWeaponMesh() {
    if (this.astronaut) {
      const mount = this.astronaut.userData.weaponMount as THREE.Group | undefined;
      if (mount) {
        this.disposeGroupChildren(mount);
        mount.add(createWeaponModel(this.equippedWeapon));
      }
    }
    this.disposeGroupChildren(this.fpsWeaponGroup);
    const fpsMesh = createWeaponModel(this.equippedWeapon);
    fpsMesh.rotation.y = Math.PI;
    fpsMesh.scale.setScalar(0.92);
    this.fpsWeaponGroup.add(fpsMesh);
    this.syncCameraVisibility();
  }

  public syncState(
    scannedSpecies: string[],
    structures: PlacedStructure[],
    upgrades: UpgradesState,
    equippedWeapon: WeaponId,
  ) {
    this.scannedSpeciesSet = new Set(scannedSpecies);
    this.upgrades = upgrades;
    if (this.equippedWeapon !== equippedWeapon) {
      this.equippedWeapon = equippedWeapon;
      this.applyEquippedWeaponMesh();
    }
    const prevCount = this.savedStructures.length;
    const prevLastId = prevCount > 0 ? this.savedStructures[prevCount - 1].id : '';
    const nextLastId = structures.length > 0 ? structures[structures.length - 1].id : '';
    this.savedStructures = structures;
    if (this.mode === 'surface' && (prevCount !== structures.length || prevLastId !== nextLastId)) {
      this.rebuildSavedStructures(PLANET_MAP[this.currentPlanetId]);
    }
  }

  public getLocalNetworkSnapshot() {
    if (this.mode === 'space') {
      return {
        mode: this.mode,
        planetId: this.currentPlanetId,
        vehicleMode: this.vehicleMode,
        weapon: this.equippedWeapon,
        x: this.spaceShipPos.x,
        y: this.spaceShipPos.y,
        z: this.spaceShipPos.z,
        yaw: this.spaceShipYaw,
        pitch: this.spaceShipPitch,
        speed: Math.round(this.spaceShipVel.length()),
        isMoving: this.spaceShipVel.lengthSq() > 1,
      };
    }
    const isRover = this.vehicleMode === 'rover';
    const pos = isRover ? this.roverPos : this.astronautPos;
    const speed = isRover
      ? Math.abs(this.roverSpeed)
      : Math.hypot(this.astronautVelX, this.astronautVelZ);
    return {
      mode: this.mode,
      planetId: this.currentPlanetId,
      vehicleMode: this.vehicleMode,
      weapon: this.equippedWeapon,
      x: pos.x,
      y: pos.y,
      z: pos.z,
      yaw: isRover ? this.roverYaw : this.astronautYaw,
      pitch: 0,
      speed: Math.round(speed),
      isMoving: speed > 0.35,
    };
  }

  private createNameplateSprite(name: string, colorHex: string): THREE.Sprite {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 64;
    const ctx = canvas.getContext('2d')!;
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    ctx.fillStyle = 'rgba(6, 11, 24, 0.85)';
    ctx.beginPath();
    ctx.roundRect(12, 12, 232, 40, 20);
    ctx.fill();

    ctx.strokeStyle = colorHex;
    ctx.lineWidth = 2.5;
    ctx.stroke();

    ctx.fillStyle = colorHex;
    ctx.beginPath();
    ctx.arc(36, 32, 6, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 21px sans-serif';
    ctx.textBaseline = 'middle';
    ctx.fillText(name.slice(0, 16), 52, 33, 180);

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    const mat = new THREE.SpriteMaterial({
      map: tex,
      transparent: true,
      depthTest: true,
      depthWrite: false,
    });
    const sprite = new THREE.Sprite(mat);
    sprite.scale.set(3.2, 0.8, 1);
    return sprite;
  }

  public setRemotePlayers(players: RemotePlayerState[]) {
    const activeIds = new Set(players.map((p) => p.id));

    for (const [id, actor] of this.remoteActors) {
      if (!activeIds.has(id)) {
        this.remoteRoot.remove(actor.group);
        this.disposeGroupChildren(actor.group);
        this.remoteActors.delete(id);
      }
    }

    for (const p of players) {
      let actor = this.remoteActors.get(p.id);
      if (!actor) {
        const group = new THREE.Group();
        const astronaut = createAstronautModel();
        const rover = createRoverModel(this.isSoftwareGl, this.techTex);
        const ship = createSpaceshipModel(this.isSoftwareGl, this.techTex);
        const labelSprite = this.createNameplateSprite(p.name, p.color);
        labelSprite.position.set(0, 3.0, 0);

        group.add(astronaut);
        group.add(rover);
        group.add(ship);
        group.add(labelSprite);
        this.remoteRoot.add(group);

        actor = {
          state: p,
          group,
          astronaut,
          rover,
          ship,
          labelSprite,
          targetPos: new THREE.Vector3(p.x, p.y, p.z),
          curPos: new THREE.Vector3(p.x, p.y, p.z),
          targetYaw: p.yaw,
          targetPitch: p.pitch,
          animPhase: Math.random() * 6,
        };
        group.position.copy(actor.curPos);
        this.remoteActors.set(p.id, actor);
      } else {
        actor.state = p;
        actor.targetPos.set(p.x, p.y, p.z);
        actor.targetYaw = p.yaw;
        actor.targetPitch = p.pitch;
      }
    }
  }

  public spawnRemoteProjectile(shot: {
    mode: GameMode;
    planetId: PlanetId;
    weapon: WeaponId;
    ox: number;
    oy: number;
    oz: number;
    dx: number;
    dy: number;
    dz: number;
  }) {
    if (shot.mode !== this.mode) return;
    if (this.mode === 'surface' && shot.planetId !== this.currentPlanetId) return;

    const wp = WEAPON_MAP[shot.weapon] || WEAPON_MAP.plasma_rifle;
    const dir = new THREE.Vector3(shot.dx, shot.dy, shot.dz);
    if (dir.lengthSq() < 0.0001) dir.set(0, 0, 1);
    dir.normalize();

    const isSpace = this.mode === 'space';
    const bolt = new THREE.Mesh(
      new THREE.SphereGeometry(isSpace ? 0.45 : 0.18, 8, 8),
      new THREE.MeshBasicMaterial({ color: wp.color }),
    );
    bolt.position.set(shot.ox, shot.oy, shot.oz);
    if (isSpace) {
      this.spaceRoot.add(bolt);
    } else {
      this.surfaceRoot.add(bolt);
    }
    this.projectiles.push({
      mesh: bolt,
      vel: dir.multiplyScalar(isSpace ? 235 : wp.speed),
      life: isSpace ? 1.5 : 1.2,
      fromEnemy: false,
      damage: 0,
      knockback: 0,
      aoeRadius: 0,
      gravityScale: isSpace ? 0 : wp.gravityScale,
      color: wp.color,
      visualOnly: true,
    });
  }

  private updateRemoteActors(dt: number, elapsed: number) {
    for (const [, actor] of this.remoteActors) {
      const sameRealm =
        actor.state.mode === this.mode &&
        (this.mode === 'space' || actor.state.planetId === this.currentPlanetId);
      actor.group.visible = sameRealm;
      if (!sameRealm) continue;

      if (actor.curPos.distanceToSquared(actor.targetPos) > 1600) {
        actor.curPos.copy(actor.targetPos);
      } else {
        actor.curPos.lerp(actor.targetPos, 1 - Math.exp(-12 * dt));
      }
      actor.group.position.copy(actor.curPos);

      let diff = actor.targetYaw - actor.group.rotation.y;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      actor.group.rotation.y += diff * (1 - Math.exp(-12 * dt));

      const showShip = actor.state.mode === 'space';
      const showRover = !showShip && actor.state.vehicleMode === 'rover';
      const showFoot = !showShip && !showRover;

      actor.ship.visible = showShip;
      actor.rover.visible = showRover;
      actor.astronaut.visible = showFoot;

      if (showShip) {
        actor.ship.rotation.x = THREE.MathUtils.lerp(actor.ship.rotation.x, -actor.targetPitch, 0.2);
        actor.labelSprite.position.set(0, 3.6, 0);
        actor.labelSprite.scale.set(5.2, 1.3, 1);
      } else if (showRover) {
        actor.labelSprite.position.set(0, 3.2, 0);
        actor.labelSprite.scale.set(3.6, 0.9, 1);
      } else {
        actor.labelSprite.position.set(0, 2.7, 0);
        actor.labelSprite.scale.set(3.0, 0.75, 1);
        const { leftLeg, rightLeg, leftArm, rightArm } = actor.astronaut.userData as {
          leftLeg?: THREE.Object3D;
          rightLeg?: THREE.Object3D;
          leftArm?: THREE.Object3D;
          rightArm?: THREE.Object3D;
        };
        if (actor.state.isMoving) {
          actor.animPhase += dt * 11;
          const s = Math.sin(actor.animPhase) * 0.55;
          if (leftLeg) leftLeg.rotation.x = s;
          if (rightLeg) rightLeg.rotation.x = -s;
          if (leftArm) leftArm.rotation.x = -s * 0.6;
          if (rightArm) rightArm.rotation.x = s * 0.4;
        } else {
          const idle = Math.sin(elapsed * 2 + actor.animPhase) * 0.05;
          if (leftLeg) leftLeg.rotation.x = THREE.MathUtils.lerp(leftLeg.rotation.x, 0, 0.2);
          if (rightLeg) rightLeg.rotation.x = THREE.MathUtils.lerp(rightLeg.rotation.x, 0, 0.2);
          if (leftArm) leftArm.rotation.x = idle;
          if (rightArm) rightArm.rotation.x = -idle;
        }
      }
    }
  }

  public setVirtualJoystick(x: number, y: number) {
    this.virtualMoveX = THREE.MathUtils.clamp(x, -1, 1);
    this.virtualMoveY = THREE.MathUtils.clamp(y, -1, 1);
  }

  public setVirtualBoostOrJump(active: boolean) {
    if (active && !this.virtualActionJumpOrBoost && this.mode === 'surface' && this.vehicleMode === 'foot' && (this.astronautGrounded || this.isSwimming)) {
      const planet = PLANET_MAP[this.currentPlanetId];
      const jetPower = 12.5 + (this.upgrades.jetpackLevel - 1) * 3.2;
      this.astronautVelY = this.isSwimming ? 9.5 : jetPower / Math.pow(planet.gravity, 0.58);
      this.astronautGrounded = false;
      soundEngine.playJump();
    }
    this.virtualActionJumpOrBoost = active;
  }

  public setVirtualFiring(active: boolean) {
    this.virtualFiring = active;
    if (active) {
      this.fireWeapon();
    }
  }

  public triggerDash() {
    if (this.mode !== 'surface' || this.dashCooldown > 0) return;
    this.dashCooldown = 1.6;
    this.dashInvulnTimer = 0.34;
    soundEngine.playJump();

    const sinY = Math.sin(this.camYaw);
    const cosY = Math.cos(this.camYaw);
    const kbFwd = (this.keys['KeyW'] || this.keys['ArrowUp'] ? 1 : 0) - (this.keys['KeyS'] || this.keys['ArrowDown'] ? 1 : 0);
    const kbRight = (this.keys['KeyD'] ? 1 : 0) - (this.keys['KeyA'] ? 1 : 0);
    const moveFwd = kbFwd + (Math.abs(this.virtualMoveY) > 0.1 ? this.virtualMoveY : 0);
    const moveRight = kbRight + (Math.abs(this.virtualMoveX) > 0.1 ? this.virtualMoveX : 0);

    let dx = -sinY;
    let dz = -cosY;
    if (Math.abs(moveFwd) > 0.1 || Math.abs(moveRight) > 0.1) {
      dx = -sinY * moveFwd + cosY * moveRight;
      dz = -cosY * moveFwd - sinY * moveRight;
    }
    const len = Math.hypot(dx, dz) || 1;
    dx /= len;
    dz /= len;

    if (this.vehicleMode === 'rover') {
      this.roverSpeed = Math.max(this.roverSpeed, 36);
      this.spawnSparkBurst(_v1.copy(this.roverPos).add(_v2.set(0, 0.8, 0)), 0x38bdf8, this.surfaceRoot, 10);
    } else {
      this.astronautVelX = dx * 28;
      this.astronautVelZ = dz * 28;
      this.astronautVelY = Math.max(this.astronautVelY, 3.6);
      this.spawnSparkBurst(_v1.copy(this.astronautPos).add(_v2.set(0, 1.0, 0)), 0x38bdf8, this.surfaceRoot, 12);
    }
  }

  public setVirtualPitch(pitch: number) {
    this.virtualPitch = THREE.MathUtils.clamp(pitch, -1, 1);
  }

  public setBuildMode(type: StructureType | null) {
    this.activeBuildType = type;
    if (this.buildPreviewGroup) {
      this.surfaceRoot.remove(this.buildPreviewGroup);
      this.buildPreviewGroup = null;
    }
    if (type && this.mode === 'surface') {
      if (this.vehicleMode === 'rover') {
        this.toggleRover();
      }
      this.buildPreviewGroup = createStructureModel(type, this.isSoftwareGl, true, this.techTex);
      this.surfaceRoot.add(this.buildPreviewGroup);
    }
    this.syncCameraVisibility();
  }

  public rotateBuildPreview() {
    this.buildRotationY += Math.PI / 4;
  }

  public confirmBuildPlacement() {
    if (this.mode !== 'surface' || !this.activeBuildType || !this.buildValid) return;
    const ok = this.callbacks.onPlaceStructure(
      this.activeBuildType,
      this.currentPlanetId,
      this.buildPlacementPos.x,
      this.buildPlacementPos.z,
      this.buildRotationY,
    );
    if (ok) {
      soundEngine.playBuild();
      this.setBuildMode(null);
    }
  }

  public toggleRover() {
    if (this.mode !== 'surface') return;
    const planet = PLANET_MAP[this.currentPlanetId];
    if (this.vehicleMode === 'rover') {
      this.vehicleMode = 'foot';
      const sideX = this.roverPos.x + Math.cos(this.roverYaw) * 2.4;
      const sideZ = this.roverPos.z - Math.sin(this.roverYaw) * 2.4;
      this.astronautPos.set(sideX, groundHeightAt(planet, sideX, sideZ), sideZ);
      this.roverSpeed = 0;
      this.syncCameraVisibility();
      soundEngine.playEnterVehicle();
    } else if (this.astronautPos.distanceTo(this.roverPos) < 8.5) {
      this.vehicleMode = 'rover';
      this.setBuildMode(null);
      this.syncCameraVisibility();
      soundEngine.playEnterVehicle();
    }
  }

  public fireWeapon() {
    if (this.fireCooldown > 0) return;
    const wp = WEAPON_MAP[this.equippedWeapon];
    const dmgMult = 1 + (this.upgrades.weaponLevel - 1) * 0.35;
    const cdMult = 1 - (this.upgrades.weaponLevel - 1) * 0.12;
    const dmg = wp.damage * dmgMult;
    this.fireCooldown = wp.cooldown * cdMult;

    if (this.mode === 'space') {
      // Twin wingtip ship plasma cannons powered by upgrades + weapon tier
      soundEngine.playLaser(true);
      const fwd = new THREE.Vector3(
        Math.sin(this.spaceShipYaw) * Math.cos(this.spaceShipPitch),
        Math.sin(this.spaceShipPitch),
        Math.cos(this.spaceShipYaw) * Math.cos(this.spaceShipPitch),
      ).normalize();
      const right = new THREE.Vector3().crossVectors(fwd, new THREE.Vector3(0, 1, 0)).normalize();

      [-2.2, 2.2].forEach((offset) => {
        const bolt = new THREE.Mesh(
          new THREE.SphereGeometry(0.48, 8, 8),
          new THREE.MeshBasicMaterial({ color: wp.color }),
        );
        bolt.position.copy(this.spaceShipPos).addScaledVector(right, offset).addScaledVector(fwd, 3.2);
        this.spaceRoot.add(bolt);
        this.projectiles.push({
          mesh: bolt,
          vel: fwd.clone().multiplyScalar(235).add(this.spaceShipVel),
          life: 1.8,
          fromEnemy: false,
          damage: dmg,
          knockback: 0,
          aoeRadius: 0,
          gravityScale: 0,
          color: wp.color,
        });
      });
      this.callbacks.onLocalShot?.({
        mode: 'space',
        planetId: this.currentPlanetId,
        weapon: this.equippedWeapon,
        ox: this.spaceShipPos.x + fwd.x * 3.2,
        oy: this.spaceShipPos.y + fwd.y * 3.2,
        oz: this.spaceShipPos.z + fwd.z * 3.2,
        dx: fwd.x,
        dy: fwd.y,
        dz: fwd.z,
      });
      return;
    }

    // Surface Mode: fire active crafted weapon!
    soundEngine.playWeaponShot(this.equippedWeapon);
    this.fpsRecoil = 1.0;
    const origin =
      this.vehicleMode === 'rover'
        ? this.roverPos.clone().add(new THREE.Vector3(0, 2.05, 0))
        : this.astronautPos.clone().add(new THREE.Vector3(0, this.cameraMode === 'first' ? 1.56 : 1.45, 0));

    this.lastCombatNoisePos.copy(origin);
    this.lastCombatNoiseTime = this.clock.elapsedTime;

    const aimDir = new THREE.Vector3();
    this.camera.getWorldDirection(aimDir);
    if (wp.gravityScale > 0) {
      aimDir.y = THREE.MathUtils.clamp(aimDir.y + 0.16, -0.92, 0.92);
    }
    aimDir.normalize();

    // Soft aim-assist toward nearest alive hostile within 50m & 22 degree cone
    let bestHostile: HostileEntity | null = null;
    let bestDot = 0.88;
    for (const h of this.hostileList) {
      if (!h.alive) continue;
      _v1.set(h.x, h.y + 1.4, h.z).sub(origin);
      const dist = _v1.length();
      if (dist < 52) {
        _v1.normalize();
        const dot = _v1.dot(aimDir);
        if (dot > bestDot) {
          bestDot = dot;
          bestHostile = h;
        }
      }
    }
    if (bestHostile && wp.gravityScale === 0) {
      aimDir.set(bestHostile.x, bestHostile.y + 1.4, bestHostile.z).sub(origin).normalize();
    } else if (this.vehicleMode === 'foot' && this.cameraMode === 'third') {
      this.astronautYaw = Math.atan2(aimDir.x, aimDir.z);
    }

    const rightAxis = new THREE.Vector3().crossVectors(aimDir, new THREE.Vector3(0, 1, 0)).normalize();
    const upAxis = new THREE.Vector3().crossVectors(rightAxis, aimDir).normalize();

    for (let i = 0; i < wp.pellets; i++) {
      const dir = aimDir.clone();
      if (wp.spread > 0) {
        const sx = (Math.random() - 0.5) * wp.spread;
        const sy = (Math.random() - 0.5) * wp.spread * 0.6;
        dir.addScaledVector(rightAxis, sx).addScaledVector(upAxis, sy).normalize();
      }

      const boltSize = wp.id === 'nova_launcher' ? 0.34 : wp.id === 'rail_sniper' ? 0.16 : 0.19;
      const bolt = new THREE.Mesh(
        new THREE.SphereGeometry(boltSize, 8, 8),
        new THREE.MeshBasicMaterial({ color: wp.color }),
      );
      bolt.scale.set(1, 1, wp.id === 'rail_sniper' ? 4.8 : wp.id === 'nova_launcher' ? 1.2 : 2.2);
      bolt.position.copy(origin).addScaledVector(dir, 1.3);
      bolt.lookAt(origin.clone().addScaledVector(dir, 10));
      this.surfaceRoot.add(bolt);

      this.projectiles.push({
        mesh: bolt,
        vel: dir.multiplyScalar(wp.speed),
        life: wp.id === 'nova_launcher' ? 2.4 : wp.id === 'scatter_blaster' ? 0.65 : 1.5,
        fromEnemy: false,
        damage: dmg,
        knockback: wp.knockback,
        aoeRadius: wp.aoeRadius,
        gravityScale: wp.gravityScale,
        color: wp.color,
      });
    }
    this.callbacks.onLocalShot?.({
      mode: 'surface',
      planetId: this.currentPlanetId,
      weapon: this.equippedWeapon,
      ox: origin.x + aimDir.x * 1.3,
      oy: origin.y + aimDir.y * 1.3,
      oz: origin.z + aimDir.z * 1.3,
      dx: aimDir.x,
      dy: aimDir.y,
      dz: aimDir.z,
    });
  }

  public triggerTakeoff() {
    if (this.mode !== 'surface' || this.takeoffAnim > 0) return;
    if (this.vehicleMode === 'rover') {
      this.toggleRover();
    }
    this.setBuildMode(null);
    this.takeoffAnim = 1.35;
    soundEngine.playLaunchOrLand(true);
  }

  public triggerLanding(planetId: PlanetId) {
    if (this.mode !== 'space' || this.landingAnim > 0) return;
    this.autopilotTarget = null;
    this.currentPlanetId = planetId;
    this.landingAnim = 1.0;
    soundEngine.playLaunchOrLand(false);
  }

  public engageAutopilot(planetId: PlanetId) {
    if (this.mode === 'surface') {
      this.autopilotTarget = planetId;
      this.triggerTakeoff();
    } else {
      this.autopilotTarget = planetId;
    }
  }

  public instantWarpToPlanet(planetId: PlanetId) {
    this.autopilotTarget = null;
    this.setBuildMode(null);
    this.applyMode('surface', planetId, false);
    soundEngine.playLaunchOrLand(false);
  }

  public triggerPrimaryInteract() {
    if (this.mode === 'space') {
      const near = this.findNearestSpacePlanet();
      if (near && near.dist < near.config.spaceRadius + 40) {
        this.triggerLanding(near.config.id);
      }
      return;
    }

    const playerPos = this.vehicleMode === 'rover' ? this.roverPos : this.astronautPos;
    const scanRange = 9.0 + this.upgrades.scannerRangeLevel * 4.5;

    // 1. Check nearby NPCs first (on foot)
    if (this.vehicleMode === 'foot') {
      for (const npc of this.npcList) {
        if (Math.hypot(npc.x - playerPos.x, npc.z - playerPos.z) < 5.5) {
          soundEngine.playNpcChime();
          this.callbacks.onOpenNpcDialogue(npc.profile);
          return;
        }
      }
    }

    // 2. Check Ancient Monolith Relics
    for (const m of this.monoliths) {
      if (!m.discovered && Math.hypot(m.x - playerPos.x, m.z - playerPos.z) <= Math.max(10.5, scanRange)) {
        m.discovered = true;
        this.discoveredRelicIds.add(m.id);
        this.triggerScanPulse(_v1.set(m.x, m.y, m.z));
        soundEngine.playMissionComplete();
        this.callbacks.onDiscoverRelic?.(m.name);
        return;
      }
    }

    // 3. Check scan/harvest interactables
    const target = this.findNearestInteractable(scanRange);
    if (target) {
      if (target.kind === 'harvest' && target.res) {
        target.res.collected = true;
        target.res.respawnTimer = 26;
        target.res.mesh.visible = false;
        soundEngine.playCollect();
        this.callbacks.onCollectResource(target.res.kind, target.res.kind === 'titanium' ? 14 : 12);
        return;
      }
      if (target.kind === 'scan' && target.species) {
        this.triggerScanPulse(target.pos);
        soundEngine.playScan();
        this.callbacks.onScanSpecies(target.species);
        return;
      }
    }

    // 3. Check Rover entry
    if (this.vehicleMode === 'foot' && playerPos.distanceTo(this.roverPos) < 6.5) {
      this.toggleRover();
      return;
    }

    // 4. Check Spaceship takeoff
    if (playerPos.distanceTo(this.landedShip.position) < 11) {
      this.triggerTakeoff();
    }
  }

  private triggerScanPulse(targetPos: THREE.Vector3) {
    this.scanPulseMesh.position.set(targetPos.x, targetPos.y + 0.25, targetPos.z);
    this.scanPulseMesh.scale.setScalar(0.5);
    this.scanPulseMesh.visible = true;
    this.scanPulseTimer = 0.65;
  }

  private spawnSparkBurst(pos: THREE.Vector3, colorHex: number, parent: THREE.Group, count = 10) {
    const mat = new THREE.MeshBasicMaterial({ color: colorHex });
    const geo = new THREE.BoxGeometry(0.24, 0.24, 0.24);
    for (let i = 0; i < count; i++) {
      const m = new THREE.Mesh(geo, mat);
      m.position.copy(pos);
      parent.add(m);
      this.sparks.push({
        mesh: m,
        vel: new THREE.Vector3(
          (Math.random() - 0.5) * 16,
          3 + Math.random() * 10,
          (Math.random() - 0.5) * 16,
        ),
        life: 0.55 + Math.random() * 0.25,
      });
    }
  }

  private spawnShockwave(pos: THREE.Vector3, colorHex: number, maxRadius: number) {
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.4, 0.95, 24),
      new THREE.MeshBasicMaterial({
        color: colorHex,
        transparent: true,
        opacity: 0.9,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(pos.x, pos.y + 0.25, pos.z);
    this.surfaceRoot.add(ring);
    this.shockwaves.push({ mesh: ring, life: 0.42, maxLife: 0.42, maxRadius });
  }

  private clearProjectiles() {
    for (const p of this.projectiles) {
      p.mesh.parent?.remove(p.mesh);
      p.mesh.geometry.dispose();
      (p.mesh.material as THREE.Material).dispose();
    }
    this.projectiles = [];
    for (const sw of this.shockwaves) {
      sw.mesh.parent?.remove(sw.mesh);
      sw.mesh.geometry.dispose();
      (sw.mesh.material as THREE.Material).dispose();
    }
    this.shockwaves = [];
    for (const sp of this.sparks) {
      sp.mesh.parent?.remove(sp.mesh);
    }
    this.sparks = [];
  }

  private applyMode(mode: GameMode, planetId: PlanetId, isInit: boolean) {
    this.clearProjectiles();
    this.mode = mode;
    this.currentPlanetId = planetId;

    if (mode === 'space') {
      this.spaceRoot.visible = true;
      this.surfaceRoot.visible = false;
      this.scene.background = new THREE.Color(0x030610);
      this.scene.fog = new THREE.FogExp2(0x030610, 0.00022);

      this.hemiLight.color.setHex(0x60a5fa);
      this.hemiLight.groundColor.setHex(0x0f172a);
      this.hemiLight.intensity = 0.36;
      this.keyLight.color.setHex(0xe8d9b5);
      this.keyLight.intensity = 0.95;

      const pEntry = this.spacePlanets.get(planetId);
      if (pEntry) {
        const pPos = pEntry.group.position;
        const offset = pEntry.config.spaceRadius + 22;
        this.spaceShipPos.set(pPos.x + offset, 5, pPos.z + offset * 0.4);
        this.spaceShipVel.set(0, 0, 0);
        this.spaceShipYaw = Math.atan2(pPos.x - this.spaceShipPos.x, pPos.z - this.spaceShipPos.z) + Math.PI * 0.5;
        this.spaceShipPitch = 0;
      }
      this.camera.fov = 64;
      this.camera.updateProjectionMatrix();
      this.syncCameraVisibility();
    } else {
      this.spaceRoot.visible = false;
      this.surfaceRoot.visible = true;
      this.buildPlanetSurface(PLANET_MAP[planetId]);
      this.camera.fov = 64;
      this.camera.updateProjectionMatrix();
      this.syncCameraVisibility();
    }

    if (!isInit) {
      this.callbacks.onModeChanged(mode, planetId);
    }
  }

  // ============================================================
  // EVENT HANDLING
  // ============================================================
  private onKeyDown = (e: KeyboardEvent) => {
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) {
      if (document.activeElement === document.body) {
        e.preventDefault();
      }
    }
    this.keys[e.code] = true;

    if (e.code === 'KeyE') {
      this.triggerPrimaryInteract();
    } else if (e.code === 'KeyC' && this.mode === 'surface') {
      this.toggleCameraMode();
    } else if (e.code === 'KeyK' || e.code === 'ShiftRight') {
      this.triggerDash();
    } else if (e.code === 'KeyV') {
      this.toggleRover();
    } else if (e.code === 'KeyJ') {
      this.fireWeapon();
    } else if (e.code === 'KeyF') {
      if (this.mode === 'surface') {
        this.triggerTakeoff();
      } else {
        const near = this.findNearestSpacePlanet();
        if (near && near.dist < near.config.spaceRadius + 40) {
          this.triggerLanding(near.config.id);
        }
      }
    } else if (e.code === 'KeyR' && this.activeBuildType) {
      this.rotateBuildPreview();
    } else if (e.code === 'Enter' && this.activeBuildType) {
      this.confirmBuildPlacement();
    } else if (e.code === 'Escape' && this.activeBuildType) {
      this.setBuildMode(null);
    } else if (e.code === 'Space' && this.mode === 'surface' && this.vehicleMode === 'foot' && (this.astronautGrounded || this.isSwimming)) {
      const planet = PLANET_MAP[this.currentPlanetId];
      const jetPower = 12.5 + (this.upgrades.jetpackLevel - 1) * 3.2;
      this.astronautVelY = this.isSwimming ? 9.5 : jetPower / Math.pow(planet.gravity, 0.58);
      this.astronautGrounded = false;
      soundEngine.playJump();
    }
  };

  private onKeyUp = (e: KeyboardEvent) => {
    this.keys[e.code] = false;
  };

  private onWheel = (e: WheelEvent) => {
    if (this.mode === 'surface' && this.cameraMode === 'third') {
      this.camZoom = THREE.MathUtils.clamp(this.camZoom + e.deltaY * 0.01, 5.5, 24);
    }
  };

  private onPointerDown = (e: PointerEvent) => {
    if (this.activePointerId !== null) return;
    this.activePointerId = e.pointerId;
    this.isDragging = true;
    this.dragMoved = 0;
    this.lastPointerX = e.clientX;
    this.lastPointerY = e.clientY;
  };

  private onPointerMove = (e: PointerEvent) => {
    if (!this.isDragging || e.pointerId !== this.activePointerId) return;
    const dx = e.clientX - this.lastPointerX;
    const dy = e.clientY - this.lastPointerY;
    this.dragMoved += Math.abs(dx) + Math.abs(dy);
    this.lastPointerX = e.clientX;
    this.lastPointerY = e.clientY;

    if (this.mode === 'surface') {
      this.camYaw -= dx * 0.0075;
      this.camPitch = THREE.MathUtils.clamp(this.camPitch + dy * 0.0052, -1.44, 1.44);
    } else {
      this.spaceShipYaw -= dx * 0.006;
      this.spaceShipPitch = THREE.MathUtils.clamp(this.spaceShipPitch - dy * 0.0045, -1.25, 1.25);
    }
  };

  private onPointerUp = (e: PointerEvent) => {
    if (e.pointerId !== this.activePointerId) return;
    if (this.isDragging && this.dragMoved < 8) {
      if (this.mode === 'surface' && this.activeBuildType) {
        this.confirmBuildPlacement();
      } else if (this.mode === 'surface') {
        this.handleSurfaceTap(e);
      } else if (this.mode === 'space') {
        this.fireWeapon();
      }
    }
    this.isDragging = false;
    this.activePointerId = null;
  };

  private handleSurfaceTap(e: PointerEvent) {
    const rect = this.renderer.domElement.getBoundingClientRect();
    _pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    _pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    _raycaster.setFromCamera(_pointer, this.camera);

    const playerPos = this.vehicleMode === 'rover' ? this.roverPos : this.astronautPos;
    const scanRange = 14 + this.upgrades.scannerRangeLevel * 5;

    for (const npc of this.npcList) {
      if (npc.mesh.position.distanceTo(playerPos) <= 10) {
        if (_raycaster.intersectObject(npc.mesh, true).length > 0) {
          soundEngine.playNpcChime();
          this.callbacks.onOpenNpcDialogue(npc.profile);
          return;
        }
      }
    }
    for (const m of this.monoliths) {
      if (!m.discovered && m.mesh.position.distanceTo(playerPos) <= scanRange + 4) {
        if (_raycaster.intersectObject(m.mesh, true).length > 0) {
          m.discovered = true;
          this.discoveredRelicIds.add(m.id);
          this.triggerScanPulse(m.mesh.position);
          soundEngine.playMissionComplete();
          this.callbacks.onDiscoverRelic?.(m.name);
          return;
        }
      }
    }
    for (const f of this.faunaList) {
      if (f.mesh.position.distanceTo(playerPos) <= scanRange) {
        if (_raycaster.intersectObject(f.mesh, true).length > 0) {
          this.triggerScanPulse(f.mesh.position);
          soundEngine.playScan();
          this.callbacks.onScanSpecies(f.species);
          return;
        }
      }
    }
    for (const fl of this.floraList) {
      if (fl.mesh.position.distanceTo(playerPos) <= scanRange) {
        if (_raycaster.intersectObject(fl.mesh, true).length > 0) {
          this.triggerScanPulse(fl.mesh.position);
          soundEngine.playScan();
          this.callbacks.onScanSpecies(fl.species);
          return;
        }
      }
    }
    for (const r of this.resourceList) {
      if (!r.collected && r.mesh.position.distanceTo(playerPos) <= scanRange) {
        if (_raycaster.intersectObject(r.mesh, true).length > 0) {
          r.collected = true;
          r.respawnTimer = 26;
          r.mesh.visible = false;
          soundEngine.playCollect();
          this.callbacks.onCollectResource(r.kind, r.kind === 'titanium' ? 14 : 12);
          return;
        }
      }
    }

    // Tapping empty space or enemy fires weapon!
    this.fireWeapon();
  }

  private onResize = () => {
    if (this.disposed) return;
    const w = this.container.clientWidth || window.innerWidth;
    const h = Math.max(1, this.container.clientHeight || window.innerHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  };

  private onContextLost = (e: Event) => {
    e.preventDefault();
    this.callbacks.onWebGLContextError(true);
  };

  private onContextRestored = () => {
    this.callbacks.onWebGLContextError(false);
  };

  private bindEvents() {
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('resize', this.onResize);
    const canvas = this.renderer.domElement;
    canvas.style.touchAction = 'none';
    canvas.addEventListener('wheel', this.onWheel, { passive: true });
    canvas.addEventListener('pointerdown', this.onPointerDown);
    window.addEventListener('pointermove', this.onPointerMove);
    window.addEventListener('pointerup', this.onPointerUp);
    window.addEventListener('pointercancel', this.onPointerUp);
    canvas.addEventListener('webglcontextlost', this.onContextLost);
    canvas.addEventListener('webglcontextrestored', this.onContextRestored);
  }

  // ============================================================
  // GAME LOOP & SIMULATION
  // ============================================================
  private startLoop() {
    const afterDraw = (cb: () => void) => {
      const gl = this.renderer.getContext() as WebGL2RenderingContext;
      if (gl && typeof gl.fenceSync === 'function') {
        const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
        gl.flush();
        const poll = () => {
          if (this.disposed) return;
          const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
          if (state === gl.UNSIGNALED) {
            this.frameId = window.setTimeout(poll, 5);
          } else {
            if (sync) gl.deleteSync(sync);
            this.frameId = window.setTimeout(cb, 80);
          }
        };
        this.frameId = window.setTimeout(poll, 5);
      } else {
        this.frameId = window.setTimeout(cb, 80);
      }
    };

    const tick = () => {
      if (this.disposed) return;
      const dt = Math.min(0.05, this.clock.getDelta());
      const elapsed = this.clock.elapsedTime;

      this.updateSimulation(dt, elapsed);
      this.renderer.render(this.scene, this.camera);

      if (this.isSoftwareGl) {
        afterDraw(tick);
      } else {
        this.frameId = requestAnimationFrame(tick);
      }
    };

    if (this.isSoftwareGl) {
      this.frameId = window.setTimeout(tick, 16);
    } else {
      this.frameId = requestAnimationFrame(tick);
    }
  }

  private updateSimulation(dt: number, elapsed: number) {
    if (this.fireCooldown > 0) this.fireCooldown -= dt;
    if (this.dashCooldown > 0) this.dashCooldown -= dt;
    if (this.dashInvulnTimer > 0) this.dashInvulnTimer -= dt;
    if ((this.keys['KeyJ'] || this.virtualFiring) && this.fireCooldown <= 0 && !this.activeBuildType) {
      this.fireWeapon();
    }
    if (elapsed - this.lastHitTime > 4.0 && this.shield < 100) {
      this.shield = Math.min(100, this.shield + dt * 5.5);
    }

    for (const [, entry] of this.spacePlanets) {
      entry.angle += entry.config.orbitSpeed * dt * 0.25;
      entry.group.position.set(
        Math.cos(entry.angle) * entry.config.orbitRadius,
        0,
        Math.sin(entry.angle) * entry.config.orbitRadius,
      );
      entry.mesh.rotation.y += dt * 0.14;
    }
    if (this.asteroidBelt) {
      this.asteroidBelt.rotation.y += dt * 0.015;
    }
    if (this.sunCorona) {
      const pulse = 1 + Math.sin(elapsed * 2.1) * 0.035;
      this.sunCorona.scale.setScalar(pulse);
    }

    this.updateSparks(dt);
    this.updateRemoteActors(dt, elapsed);

    if (this.mode === 'surface') {
      this.updateSurface(dt, elapsed);
    } else {
      this.updateSpace(dt, elapsed);
    }
  }

  private updateSparks(dt: number) {
    for (let i = this.sparks.length - 1; i >= 0; i--) {
      const s = this.sparks[i];
      s.life -= dt;
      s.mesh.position.addScaledVector(s.vel, dt);
      s.vel.y -= 18 * dt;
      s.mesh.scale.setScalar(Math.max(0.01, s.life * 1.6));
      if (s.life <= 0) {
        s.mesh.parent?.remove(s.mesh);
        this.sparks.splice(i, 1);
      }
    }
  }

  private updateSpace(dt: number, elapsed: number) {
    if (this.landingAnim > 0) {
      this.landingAnim -= dt * 1.4;
      const pEntry = this.spacePlanets.get(this.currentPlanetId)!;
      _camTarget.copy(pEntry.group.position);
      this.spaceShipPos.lerp(_camTarget, 1 - Math.exp(-5 * dt));
      this.spaceShip.position.copy(this.spaceShipPos);
      this.camera.position.lerp(_v1.copy(this.spaceShipPos).add(_v2.set(0, 12, 24)), 1 - Math.exp(-5 * dt));
      this.camera.lookAt(pEntry.group.position);
      if (this.landingAnim <= 0) {
        this.applyMode('surface', this.currentPlanetId, false);
      }
      return;
    }

    const warpMult = 1 + (this.upgrades.warpDriveLevel - 1) * 0.45;
    const isBoosting = Boolean(this.keys['Space']) || this.virtualActionJumpOrBoost;

    if (this.autopilotTarget) {
      const targetEntry = this.spacePlanets.get(this.autopilotTarget);
      if (targetEntry) {
        _v1.copy(targetEntry.group.position).sub(this.spaceShipPos);
        const dist = _v1.length();
        const desiredYaw = Math.atan2(_v1.x, _v1.z);
        let diff = desiredYaw - this.spaceShipYaw;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        this.spaceShipYaw += diff * Math.min(1, dt * 4.5);
        this.spaceShipPitch = THREE.MathUtils.damp(this.spaceShipPitch, Math.atan2(_v1.y, Math.hypot(_v1.x, _v1.z)), 4, dt);

        if (dist < targetEntry.config.spaceRadius + 24) {
          this.triggerLanding(this.autopilotTarget);
          return;
        }
      }
    }

    if (this.keys['KeyA'] || this.keys['ArrowLeft']) {
      this.spaceShipYaw += dt * 1.9;
      this.autopilotTarget = null;
    }
    if (this.keys['KeyD'] || this.keys['ArrowRight']) {
      this.spaceShipYaw -= dt * 1.9;
      this.autopilotTarget = null;
    }
    if (Math.abs(this.virtualMoveX) > 0.12) {
      this.spaceShipYaw -= this.virtualMoveX * dt * 1.9;
      this.autopilotTarget = null;
    }
    if (this.keys['KeyQ']) {
      this.spaceShipPitch = THREE.MathUtils.clamp(this.spaceShipPitch + dt * 1.2, -0.75, 0.75);
    }
    if (this.keys['KeyZ'] || this.keys['KeyC']) {
      this.spaceShipPitch = THREE.MathUtils.clamp(this.spaceShipPitch - dt * 1.2, -0.75, 0.75);
    }
    if (Math.abs(this.virtualPitch) > 0.05) {
      this.spaceShipPitch = THREE.MathUtils.clamp(this.spaceShipPitch + this.virtualPitch * dt * 1.2, -0.75, 0.75);
    }

    const kbFwd =
      (this.keys['KeyW'] || this.keys['ArrowUp'] ? 1 : 0) -
      (this.keys['KeyS'] || this.keys['ArrowDown'] ? 0.5 : 0);
    const joyFwd = Math.abs(this.virtualMoveY) > 0.1 ? this.virtualMoveY : 0;
    const forwardInput = this.autopilotTarget ? 1 : THREE.MathUtils.clamp(kbFwd + joyFwd, -0.6, 1);

    _v1.set(
      Math.sin(this.spaceShipYaw) * Math.cos(this.spaceShipPitch),
      Math.sin(this.spaceShipPitch),
      Math.cos(this.spaceShipYaw) * Math.cos(this.spaceShipPitch),
    );

    const maxSpeed = (isBoosting || this.autopilotTarget ? 122 : 56) * warpMult;
    if (forwardInput !== 0) {
      this.spaceShipVel.addScaledVector(_v1, forwardInput * maxSpeed * dt * 2.2);
    }
    if (this.keys['ShiftLeft']) {
      this.spaceShipVel.multiplyScalar(Math.exp(-4.5 * dt));
    } else {
      this.spaceShipVel.multiplyScalar(Math.exp(-1.2 * dt));
    }
    if (this.spaceShipVel.length() > maxSpeed) {
      this.spaceShipVel.setLength(maxSpeed);
    }

    this.spaceShipPos.addScaledVector(this.spaceShipVel, dt);
    if (this.spaceShipPos.length() > 1250) {
      this.spaceShipPos.setLength(1250);
    }

    this.spaceShip.position.copy(this.spaceShipPos);
    this.spaceShip.rotation.set(-this.spaceShipPitch, this.spaceShipYaw, 0, 'YXZ');

    const flames = this.spaceShip.userData.flames as THREE.Mesh[] | undefined;
    if (flames) {
      const thrustRatio = THREE.MathUtils.clamp(this.spaceShipVel.length() / 45, 0.25, isBoosting || this.autopilotTarget ? 2.3 : 1.35);
      flames.forEach((f) => {
        f.scale.set(1, thrustRatio + Math.sin(elapsed * 28) * 0.15, 1);
      });
    }

    // Space crystal orbs
    for (const orb of this.spaceOrbs) {
      if (!orb.active) {
        orb.respawn -= dt;
        if (orb.respawn <= 0) {
          orb.active = true;
          orb.mesh.visible = true;
        }
        continue;
      }
      orb.mesh.rotation.y += dt * 1.8;
      if (orb.mesh.position.distanceTo(this.spaceShipPos) < 7.0) {
        orb.active = false;
        orb.respawn = 45;
        orb.mesh.visible = false;
        soundEngine.playCollect();
        this.callbacks.onCollectResource('crystals', 10);
      }
    }

    // Space Orbital Research Stations & Comets
    for (const st of this.spaceStations) {
      st.angle += st.speed * dt;
      st.mesh.position.set(Math.cos(st.angle) * st.orbitRadius, 12, Math.sin(st.angle) * st.orbitRadius);
      if (st.mesh.userData.wheel) {
        st.mesh.userData.wheel.rotation.y += dt * 0.65;
      }
    }
    for (const cm of this.spaceComets) {
      cm.angle += cm.speed * dt;
      const nx = Math.cos(cm.angle) * cm.rx;
      const nz = Math.sin(cm.angle) * cm.rz;
      const tx = Math.cos(cm.angle + 0.05) * cm.rx;
      const tz = Math.sin(cm.angle + 0.05) * cm.rz;
      cm.mesh.position.set(nx, cm.yOff + Math.sin(cm.angle * 2) * 14, nz);
      cm.mesh.lookAt(tx, cm.yOff + Math.sin((cm.angle + 0.05) * 2) * 14, tz);
    }

    // Space pirate patrols (calmer aggro radius for smoother exploration)
    for (const se of this.spaceEnemies) {
      if (!se.alive) {
        se.respawn -= dt;
        if (se.respawn <= 0) {
          se.alive = true;
          se.hp = 3;
          se.mesh.visible = true;
        }
        continue;
      }

      const distToShip = se.pos.distanceTo(this.spaceShipPos);
      if (distToShip < 145 && distToShip > 32) {
        _v2.copy(this.spaceShipPos).sub(se.pos).normalize();
        se.pos.addScaledVector(_v2, 22 * dt);
        se.mesh.lookAt(this.spaceShipPos);
      } else {
        se.orbitAngle += dt * 0.09;
        se.pos.set(
          Math.cos(se.orbitAngle) * se.orbitRadius,
          Math.sin(elapsed + se.orbitAngle) * 7,
          Math.sin(se.orbitAngle) * se.orbitRadius,
        );
        se.mesh.lookAt(
          Math.cos(se.orbitAngle + 0.1) * se.orbitRadius,
          Math.sin(elapsed + se.orbitAngle) * 7,
          Math.sin(se.orbitAngle + 0.1) * se.orbitRadius,
        );
      }
      se.mesh.position.copy(se.pos);
      if (se.mesh.userData.rotorGroup) se.mesh.userData.rotorGroup.rotation.y += dt * 4.5;

      se.fireCooldown -= dt;
      if (distToShip < 125 && se.fireCooldown <= 0) {
        se.fireCooldown = 3.2;
        _v2.copy(this.spaceShipPos).sub(se.pos).normalize();
        const eBolt = new THREE.Mesh(
          new THREE.SphereGeometry(0.45, 6, 6),
          new THREE.MeshBasicMaterial({ color: 0xf43f5e }),
        );
        eBolt.position.copy(se.pos).addScaledVector(_v2, 4.0);
        this.spaceRoot.add(eBolt);
        this.projectiles.push({
          mesh: eBolt,
          vel: _v2.clone().multiplyScalar(135),
          life: 2.0,
          fromEnemy: true,
          damage: 7,
          knockback: 0,
          aoeRadius: 0,
          gravityScale: 0,
          color: 0xf43f5e,
        });
      }
    }

    // Update space projectiles
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      p.life -= dt;
      p.mesh.position.addScaledVector(p.vel, dt);
      let hit = false;
      if (p.fromEnemy) {
        if (p.mesh.position.distanceTo(this.spaceShipPos) < 4.5) {
          hit = true;
          this.shield = Math.max(0, this.shield - p.damage);
          this.lastHitTime = elapsed;
          soundEngine.playHitShield();
          this.spawnSparkBurst(p.mesh.position, 0xf43f5e, this.spaceRoot, 8);
        }
      } else if (!p.visualOnly) {
        for (const se of this.spaceEnemies) {
          if (!se.alive) continue;
          if (p.mesh.position.distanceTo(se.pos) < 6.8) {
            se.hp -= p.damage;
            hit = true;
            this.spawnSparkBurst(se.pos, p.color, this.spaceRoot, 10);
            if (se.hp <= 0) {
              se.alive = false;
              se.respawn = 55;
              se.mesh.visible = false;
              soundEngine.playExplosion();
              this.callbacks.onDroneDefeated(true, 'pirate_npc');
              this.callbacks.onCollectResource('crystals', 18);
            }
            break;
          }
        }
      }
      if (hit || p.life <= 0) {
        this.spaceRoot.remove(p.mesh);
        p.mesh.geometry.dispose();
        (p.mesh.material as THREE.Material).dispose();
        this.projectiles.splice(i, 1);
      }
    }

    // Chase Camera + FOV boost
    const targetFov = isBoosting || this.autopilotTarget ? 78 : 64;
    if (Math.abs(this.camera.fov - targetFov) > 0.1) {
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 5, dt);
      this.camera.updateProjectionMatrix();
    }

    _camDesired
      .copy(this.spaceShipPos)
      .addScaledVector(_v1, -13.5)
      .add(_v2.set(0, 4.4, 0));
    this.camera.position.lerp(_camDesired, 1 - Math.exp(-8 * dt));
    _camTarget.copy(this.spaceShipPos).addScaledVector(_v1, 8);
    this.camera.lookAt(_camTarget);

    if (elapsed - this.lastTelemetryEmit > 0.08) {
      this.lastTelemetryEmit = elapsed;
      const near = this.findNearestSpacePlanet();
      const canLand = near && near.dist < near.config.spaceRadius + 40 ? near.config.id : null;

      this.callbacks.onTelemetry({
        speed: Math.round(this.spaceShipVel.length() * 12),
        altitude: Math.round(this.spaceShipPos.length()),
        shield: Math.round(this.shield),
        vehicleMode: 'foot',
        cameraMode: this.cameraMode,
        isSwimming: false,
        gravity: 0,
        nearestPlanetId: near?.config.id ?? null,
        nearestPlanetDist: near ? Math.round(near.dist) : 9999,
        canLandPlanetId: canLand,
        prompt: canLand
          ? {
              text: `Aterrizar en ${PLANET_MAP[canLand].name}`,
              actionKey: 'F',
              kind: 'land',
              targetId: canLand,
            }
          : null,
        buildValid: false,
        coords: {
          x: Math.round(this.spaceShipPos.x),
          y: Math.round(this.spaceShipPos.y),
          z: Math.round(this.spaceShipPos.z),
        },
        radarBlips: [],
      });

      const w = this.container.clientWidth || window.innerWidth;
      const h = Math.max(1, this.container.clientHeight || window.innerHeight);
      const markers: PlanetScreenMarker[] = [];
      for (const cfg of PLANETS) {
        const entry = this.spacePlanets.get(cfg.id)!;
        _v3.copy(entry.group.position);
        const dist = _v3.distanceTo(this.spaceShipPos);
        _v3.y += cfg.spaceRadius + 3.5;
        _v3.project(this.camera);
        const visible = _v3.z < 1 && _v3.x >= -1.1 && _v3.x <= 1.1 && _v3.y >= -1.1 && _v3.y <= 1.1;
        markers.push({
          id: cfg.id,
          name: cfg.name,
          x: ((_v3.x + 1) / 2) * w,
          y: ((-_v3.y + 1) / 2) * h,
          visible,
          dist: Math.round(dist),
          color: `#${cfg.atmosphereColor.toString(16).padStart(6, '0')}`,
        });
      }
      this.callbacks.onPlanetMarkers(markers);
    }
  }

  private findNearestSpacePlanet() {
    let best: { config: PlanetConfig; dist: number } | null = null;
    for (const [, entry] of this.spacePlanets) {
      const dist = entry.group.position.distanceTo(this.spaceShipPos);
      if (!best || dist < best.dist) {
        best = { config: entry.config, dist };
      }
    }
    return best;
  }

  private resolveObstacles(x: number, z: number, radius: number): { x: number; z: number; hit: boolean } {
    let px = x;
    let pz = z;
    let hit = false;

    // Landed Spaceship core obstacle
    const shipMin = 3.4 + radius;
    const sDistSq = px * px + pz * pz;
    if (sDistSq < shipMin * shipMin && sDistSq > 0.0001) {
      const d = Math.sqrt(sDistSq);
      px = (px / d) * shipMin;
      pz = (pz / d) * shipMin;
      hit = true;
    }

    // Built Colony Structures
    for (const st of this.structureMeshes) {
      const dx = px - st.position.x;
      const dz = pz - st.position.z;
      const minD = 2.5 + radius;
      const dSq = dx * dx + dz * dz;
      if (dSq < minD * minD && dSq > 0.0001) {
        const d = Math.sqrt(dSq);
        px = st.position.x + (dx / d) * minD;
        pz = st.position.z + (dz / d) * minD;
        hit = true;
      }
    }

    // Rocks & Bioluminescent Crystal Landmarks
    for (const obs of this.rockObstacles) {
      const dx = px - obs.x;
      const dz = pz - obs.z;
      const minD = obs.r + radius;
      const dSq = dx * dx + dz * dz;
      if (dSq < minD * minD && dSq > 0.0001) {
        const d = Math.sqrt(dSq);
        px = obs.x + (dx / d) * minD;
        pz = obs.z + (dz / d) * minD;
        hit = true;
      }
    }

    // World perimeter clamp for expanded 960x960 world (rim starts at 425m)
    const r = Math.hypot(px, pz);
    if (r > 415) {
      px *= 415 / r;
      pz *= 415 / r;
    }

    return { x: px, z: pz, hit };
  }

  private damageHostile(
    h: HostileEntity,
    damage: number,
    kbX: number,
    kbZ: number,
    kbUp: number,
    elapsed: number,
  ) {
    if (!h.alive) return;
    h.hp -= damage;
    h.hitFlash = 0.12;
    h.mesh.scale.setScalar((h.isBoss ? 1.36 : 1.0) * 1.08);
    h.vx += kbX;
    h.vz += kbZ;
    if (kbUp > 0) {
      h.vy = Math.max(h.vy, kbUp);
      h.grounded = false;
    }
    if (h.aiState === 'patrol') {
      h.aiState = 'alert';
      h.stateTimer = 0.6;
    }

    // Group aggro alert to nearby hostiles
    for (const ally of this.hostileList) {
      if (!ally.alive || ally === h || ally.aiState !== 'patrol') continue;
      if (Math.hypot(ally.x - h.x, ally.z - h.z) < 30) {
        ally.aiState = 'alert';
        ally.stateTimer = 0.4;
      }
    }

    const ratio = Math.max(0, h.hp / h.maxHp);
    h.hpFill.scale.x = Math.max(0.001, ratio);
    h.hpFill.position.x = -(1 - ratio) * 0.72;

    if (h.hp <= 0) {
      h.alive = false;
      h.respawnTimer = h.isBoss ? 78 : 58;
      h.mesh.visible = false;
      soundEngine.playExplosion();
      _v1.set(h.x, h.y + 1.4, h.z);
      this.spawnSparkBurst(_v1, 0xf97316, this.surfaceRoot, h.isBoss ? 26 : 18);
      this.spawnHostileLoot(h);
      this.callbacks.onDroneDefeated(false, h.kind);
      // Award base bonus directly too in case player doesn't walk to orbs right away
      const bossMult = h.isBoss ? 2 : 1;
      this.callbacks.onCollectResource('titanium', (h.kind === 'golem' ? 18 : 10) * bossMult);
      this.callbacks.onCollectResource('crystals', (h.kind === 'pirate_npc' ? 16 : 8) * bossMult);
      void elapsed;
    }
  }

  private spawnHostileLoot(h: HostileEntity) {
    const bossMult = h.isBoss ? 2 : 1;
    const drops: { kind: 'titanium' | 'crystals' | 'shield'; amount: number; color: number; offset: number }[] = [
      { kind: 'titanium', amount: 8 * bossMult, color: 0x94a3b8, offset: -0.75 },
      { kind: 'crystals', amount: 10 * bossMult, color: 0x38bdf8, offset: 0.75 },
      { kind: 'shield', amount: 22, color: 0x10b981, offset: 0.0 },
    ];
    for (const d of drops) {
      const orb = new THREE.Mesh(
        new THREE.OctahedronGeometry(d.kind === 'shield' ? 0.36 : 0.42, 0),
        new THREE.MeshStandardMaterial({
          color: d.color,
          emissive: d.color,
          emissiveIntensity: 0.9,
          roughness: 0.2,
          metalness: 0.5,
        }),
      );
      orb.position.set(h.x + d.offset, h.y + 1.3, h.z - d.offset * 0.6);
      this.surfaceRoot.add(orb);
      this.lootDrops.push({
        mesh: orb,
        kind: d.kind,
        amount: d.amount,
        x: orb.position.x,
        y: orb.position.y,
        z: orb.position.z,
        vy: 5.5 + Math.random() * 3.5,
        life: 32,
      });
    }
  }

  private detonateAoE(
    pos: THREE.Vector3,
    radius: number,
    damage: number,
    knockback: number,
    colorHex: number,
    fromEnemy: boolean,
    activePos: THREE.Vector3,
    elapsed: number,
  ) {
    this.spawnShockwave(pos, colorHex, radius);
    this.spawnSparkBurst(pos, colorHex, this.surfaceRoot, 16);
    soundEngine.playExplosion();

    if (fromEnemy) {
      if (this.dashInvulnTimer > 0) return;
      const distP = Math.hypot(activePos.x - pos.x, activePos.z - pos.z);
      if (distP < radius) {
        const falloff = 1 - distP / radius;
        const dmg = Math.max(4, Math.round(damage * falloff));
        this.shield = Math.max(0, this.shield - (this.vehicleMode === 'rover' ? Math.round(dmg * 0.5) : dmg));
        this.lastHitTime = elapsed;
        soundEngine.playHitShield();
        const nx = distP > 0.05 ? (activePos.x - pos.x) / distP : 0;
        const nz = distP > 0.05 ? (activePos.z - pos.z) / distP : 1;
        this.astronautVelX += nx * knockback * falloff;
        this.astronautVelZ += nz * knockback * falloff;
      }
      return;
    }

    for (const h of this.hostileList) {
      if (!h.alive) continue;
      const dx = h.x - pos.x;
      const dz = h.z - pos.z;
      const d = Math.hypot(dx, dz);
      if (d <= radius) {
        const falloff = Math.max(0.35, 1 - d / (radius * 1.15));
        const nx = d > 0.05 ? dx / d : 0;
        const nz = d > 0.05 ? dz / d : 1;
        this.damageHostile(h, damage * falloff, nx * knockback * falloff, nz * knockback * falloff, 6.5 * falloff, elapsed);
      }
    }
  }

  private updateSurface(dt: number, elapsed: number) {
    const planet = PLANET_MAP[this.currentPlanetId];

    if (this.takeoffAnim > 0) {
      this.takeoffAnim -= dt;
      this.landedShip.position.y += dt * 36;
      const flames = this.landedShip.userData.flames as THREE.Mesh[] | undefined;
      flames?.forEach((f) => f.scale.set(1.2, 2.5, 1.2));
      this.camera.lookAt(this.landedShip.position);
      if (this.takeoffAnim <= 0) {
        this.applyMode('space', this.currentPlanetId, false);
      }
      return;
    }

    // Living Environment Animations (Water Tide, Aurora Ribbon, Crystal Landmarks, Flora Breeze)
    if (this.waterMesh && planet.waterLevel !== undefined) {
      this.waterMesh.position.y = planet.waterLevel + Math.sin(elapsed * 1.1) * 0.14;
    }
    if (this.auroraBand) {
      this.auroraBand.rotation.z = 0.15 + Math.sin(elapsed * 0.25) * 0.08;
      const aMat = this.auroraBand.material as THREE.MeshBasicMaterial;
      aMat.opacity = 0.055 + Math.sin(elapsed * 0.8) * 0.02;
    }
    for (let i = 0; i < this.landmarks.length; i++) {
      const lm = this.landmarks[i];
      if (lm.userData.ring) lm.userData.ring.rotation.z += dt * 1.4;
      if (lm.userData.geyser) {
        const s = 0.85 + Math.sin(elapsed * 2.8 + i) * 0.22;
        lm.userData.geyser.scale.set(1, s, 1);
      }
    }
    for (let i = 0; i < this.monoliths.length; i++) {
      const m = this.monoliths[i];
      const u = m.mesh.userData;
      if (u.core) {
        u.core.rotation.y += dt * (m.discovered ? 2.4 : 1.1);
        u.core.position.y = 3.8 + Math.sin(elapsed * 2.2 + i) * 0.25;
      }
      if (u.ringA) u.ringA.rotation.set(elapsed * 0.9 + i, elapsed * 0.7, 0);
      if (u.ringB) u.ringB.rotation.set(-elapsed * 0.6, elapsed * 1.1 + i, 0.5);
    }
    for (const ss of this.shootingStars) {
      ss.angle += ss.speed * dt;
      const sx = Math.cos(ss.angle) * 380;
      const sz = Math.sin(ss.angle) * 380;
      ss.mesh.position.set(sx, ss.height + Math.sin(ss.angle * 3) * 18, sz);
      ss.mesh.lookAt(Math.cos(ss.angle + 0.1) * 380, ss.height + Math.sin((ss.angle + 0.1) * 3) * 18, Math.sin(ss.angle + 0.1) * 380);
    }
    for (const fl of this.floraList) {
      fl.mesh.rotation.z = Math.sin(elapsed * 1.5 + fl.phase) * 0.05;
    }

    if (this.keys['KeyQ']) this.camYaw += dt * 1.8;
    if (this.keys['ArrowLeft']) this.camYaw += dt * 1.8;
    if (this.keys['ArrowRight']) this.camYaw -= dt * 1.8;

    const kbFwd = (this.keys['KeyW'] || this.keys['ArrowUp'] ? 1 : 0) - (this.keys['KeyS'] || this.keys['ArrowDown'] ? 1 : 0);
    const kbRight = (this.keys['KeyD'] ? 1 : 0) - (this.keys['KeyA'] ? 1 : 0);
    const moveFwd = THREE.MathUtils.clamp(kbFwd + (Math.abs(this.virtualMoveY) > 0.1 ? this.virtualMoveY : 0), -1, 1);
    const moveRight = THREE.MathUtils.clamp(kbRight + (Math.abs(this.virtualMoveX) > 0.1 ? this.virtualMoveX : 0), -1, 1);

    const waterY = planet.waterLevel !== undefined && this.waterMesh ? this.waterMesh.position.y : -999;
    let activePos = this.astronautPos;
    let displaySpeed = 0;
    let isMovingSurface = false;

    if (this.vehicleMode === 'rover') {
      this.isSwimming = false;
      // DRIVABLE 3D ROVER PHYSICS + WATER DRAG + SUSPENSION + RAMMING + GARAGE TURBO
      const roverInWater = planet.waterLevel !== undefined && this.roverPos.y < waterY - 0.35;
      const garageMult = this.hasRoverGarageOnPlanet ? 1.22 : 1.0;
      const nitro = Boolean(this.keys['Space']) || this.virtualActionJumpOrBoost;
      const maxRoverSpeed = (nitro ? 36 : 25) * garageMult * (roverInWater ? 0.62 : 1.0);
      if (Math.abs(moveFwd) > 0.05) {
        this.roverSpeed += moveFwd * (nitro ? 40 : 26) * garageMult * (roverInWater ? 0.68 : 1.0) * dt;
      } else {
        this.roverSpeed *= Math.exp((roverInWater ? -5.0 : -3.2) * dt);
      }
      this.roverSpeed = THREE.MathUtils.clamp(this.roverSpeed, -13, maxRoverSpeed);

      if (Math.abs(moveRight) > 0.05 && Math.abs(this.roverSpeed) > 0.3) {
        const steerSign = this.roverSpeed >= 0 ? 1 : -1;
        this.roverYaw -= moveRight * steerSign * 2.15 * dt;
      }

      const vx = Math.sin(this.roverYaw) * this.roverSpeed;
      const vz = Math.cos(this.roverYaw) * this.roverSpeed;
      const resolved = this.resolveObstacles(this.roverPos.x + vx * dt, this.roverPos.z + vz * dt, 1.5);
      this.roverPos.x = resolved.x;
      this.roverPos.z = resolved.z;
      if (resolved.hit) {
        this.roverSpeed *= -0.35;
      }

      const gY = groundHeightAt(planet, this.roverPos.x, this.roverPos.z);
      this.roverVelY -= 24 * planet.gravity * dt;
      if (roverInWater && this.roverPos.y < waterY - 0.9) {
        this.roverVelY += 12 * dt;
      }
      this.roverPos.y += this.roverVelY * dt;
      if (this.roverPos.y <= gY) {
        const impactDrop = gY - this.roverPos.y;
        this.roverPos.y = gY;
        this.roverVelY = impactDrop > 0.25 ? Math.min(4.5, impactDrop * 6) : 0;
      }
      this.rover.position.copy(this.roverPos);

      // Sample terrain slope for realistic Rover pitch & roll
      const fwdX = Math.sin(this.roverYaw);
      const fwdZ = Math.cos(this.roverYaw);
      const rightX = Math.cos(this.roverYaw);
      const rightZ = -Math.sin(this.roverYaw);
      const hFront = groundHeightAt(planet, this.roverPos.x + fwdX * 1.6, this.roverPos.z + fwdZ * 1.6);
      const hBack = groundHeightAt(planet, this.roverPos.x - fwdX * 1.6, this.roverPos.z - fwdZ * 1.6);
      const hRight = groundHeightAt(planet, this.roverPos.x + rightX * 1.1, this.roverPos.z + rightZ * 1.1);
      const hLeft = groundHeightAt(planet, this.roverPos.x - rightX * 1.1, this.roverPos.z - rightZ * 1.1);
      const pitchSlope = Math.atan2(hBack - hFront, 3.2);
      const rollSlope = Math.atan2(hLeft - hRight, 2.2);

      this.rover.rotation.set(pitchSlope, this.roverYaw, rollSlope, 'YXZ');

      const wheels = this.rover.userData.wheels as THREE.Group[] | undefined;
      wheels?.forEach((w) => {
        w.rotation.x += this.roverSpeed * dt * 1.7;
      });

      // Rover high-speed ramming physics against hostiles
      if (Math.abs(this.roverSpeed) > 10) {
        for (const h of this.hostileList) {
          if (!h.alive) continue;
          const dx = h.x - this.roverPos.x;
          const dz = h.z - this.roverPos.z;
          const d = Math.hypot(dx, dz);
          if (d < 2.6 && d > 0.01) {
            const nx = dx / d;
            const nz = dz / d;
            this.damageHostile(h, 2.2, nx * 24, nz * 24, 9.0, elapsed);
            this.spawnSparkBurst(_v1.set(h.x, h.y + 1.2, h.z), 0xfbbf24, this.surfaceRoot, 10);
            this.roverSpeed *= 0.68;
          }
        }
      }

      this.astronautPos.copy(this.roverPos);
      activePos = this.roverPos;
      displaySpeed = Math.round(Math.abs(this.roverSpeed) * 3.6);
    } else {
      // ON-FOOT ASTRONAUT MOVEMENT + SWIMMING + HIGH-CLIMB JETPACK + PLANET GRAVITY
      const holdingJump = Boolean(this.keys['Space']) || this.virtualActionJumpOrBoost;
      const wasSwimming = this.isSwimming;
      const inWater = planet.waterLevel !== undefined && this.astronautPos.y < waterY - 0.62;
      this.isSwimming = inWater;
      if (inWater && !wasSwimming) {
        this.spawnSparkBurst(_v1.set(this.astronautPos.x, waterY + 0.15, this.astronautPos.z), 0x7dd3fc, this.surfaceRoot, 8);
      }

      const joyMag = Math.hypot(this.virtualMoveX, this.virtualMoveY);
      const isSprinting = Boolean(this.keys['ShiftLeft']) || joyMag > 0.82;
      const baseSpeed = isSprinting ? 14.5 : 8.5;
      const moveSpeed = inWater ? baseSpeed * 0.68 : baseSpeed;

      let nextX = this.astronautPos.x + this.astronautVelX * dt;
      let nextZ = this.astronautPos.z + this.astronautVelZ * dt;
      this.astronautVelX *= Math.exp((inWater ? -8.0 : -5.5) * dt);
      this.astronautVelZ *= Math.exp((inWater ? -8.0 : -5.5) * dt);

      if (Math.abs(moveFwd) > 0.05 || Math.abs(moveRight) > 0.05) {
        isMovingSurface = true;
        const sinY = Math.sin(this.camYaw);
        const cosY = Math.cos(this.camYaw);
        const dirX = -sinY * moveFwd + cosY * moveRight;
        const dirZ = -cosY * moveFwd - sinY * moveRight;
        const len = Math.hypot(dirX, dirZ) || 1;
        const inputStrength = Math.min(1, Math.hypot(moveFwd, moveRight));
        const nx = dirX / len;
        const nz = dirZ / len;

        nextX += nx * moveSpeed * inputStrength * dt;
        nextZ += nz * moveSpeed * inputStrength * dt;

        // Directional dive/surface when swimming forward
        if (inWater && Math.abs(moveFwd) > 0.15) {
          this.astronautVelY += -Math.sin(this.camPitch) * moveFwd * 13 * dt;
        }

        const targetYaw = Math.atan2(nx, nz);
        let diff = targetYaw - this.astronautYaw;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        this.astronautYaw += diff * Math.min(1, dt * 12);
        displaySpeed = Math.round(moveSpeed * inputStrength * 3.6);
      }
      if (this.cameraMode === 'first') {
        this.astronautYaw = this.camYaw + Math.PI;
      }

      const resolved = this.resolveObstacles(nextX, nextZ, 0.75);
      this.astronautPos.x = resolved.x;
      this.astronautPos.z = resolved.z;

      const groundY = groundHeightAt(planet, this.astronautPos.x, this.astronautPos.z);

      if (inWater) {
        // Swimming buoyancy + water drag + upward stroke
        const targetFloatY = waterY - 0.85;
        const submergeDepth = targetFloatY - this.astronautPos.y;
        this.astronautVelY += THREE.MathUtils.clamp(submergeDepth * 14, -6, 16) * dt;
        this.astronautVelY -= 4.5 * planet.gravity * dt;
        if (holdingJump) {
          this.astronautVelY += 20 * dt;
        }
        this.astronautVelY *= Math.exp(-3.6 * dt);
        this.astronautVelY = THREE.MathUtils.clamp(this.astronautVelY, -10, 12);
      } else {
        // Jetpack high-altitude climb overriding planetary gravity
        if (holdingJump) {
          if (this.astronautGrounded) {
            this.astronautGrounded = false;
            this.astronautVelY = Math.max(this.astronautVelY, 8.5 / Math.pow(planet.gravity, 0.5));
          }
          const jetAccel = 24 * planet.gravity + 19 + (this.upgrades.jetpackLevel - 1) * 6.5;
          const maxClimb = 19 + (this.upgrades.jetpackLevel - 1) * 5.0;
          this.astronautVelY = Math.min(this.astronautVelY + jetAccel * dt, maxClimb);
        }
        this.astronautVelY -= 24 * planet.gravity * dt;
        const maxJetCeiling = groundY + 95;
        if (this.astronautPos.y >= maxJetCeiling && this.astronautVelY > 0) {
          this.astronautVelY = 0;
        }
      }

      this.astronautPos.y += this.astronautVelY * dt;
      if (this.astronautPos.y <= groundY) {
        this.astronautPos.y = groundY;
        this.astronautVelY = 0;
        this.astronautGrounded = true;
      }

      this.astronaut.position.copy(this.astronautPos);
      this.astronaut.rotation.y = this.astronautYaw;

      const u = this.astronaut.userData;
      if (u.leftLegPivot) {
        if (inWater) {
          this.walkCycle += dt * (isMovingSurface ? 8.5 : 3.2);
          const stroke = Math.sin(this.walkCycle) * (isMovingSurface ? 0.65 : 0.25);
          u.leftLegPivot.rotation.x = stroke + 0.25;
          u.rightLegPivot.rotation.x = -stroke + 0.25;
          u.leftArmPivot.rotation.x = -stroke * 0.9 - 0.65;
          u.rightArmPivot.rotation.x = stroke * 0.9 - 0.65;
        } else if (isMovingSurface && this.astronautGrounded) {
          this.walkCycle += dt * (isSprinting ? 14 : 9.5);
          const swing = Math.sin(this.walkCycle) * 0.65;
          u.leftLegPivot.rotation.x = swing;
          u.rightLegPivot.rotation.x = -swing;
          u.leftArmPivot.rotation.x = -swing * 0.7;
          u.rightArmPivot.rotation.x = swing * 0.25 - 0.35;
        } else {
          u.leftLegPivot.rotation.x = THREE.MathUtils.damp(u.leftLegPivot.rotation.x, 0, 10, dt);
          u.rightLegPivot.rotation.x = THREE.MathUtils.damp(u.rightLegPivot.rotation.x, 0, 10, dt);
          u.leftArmPivot.rotation.x = THREE.MathUtils.damp(u.leftArmPivot.rotation.x, 0, 10, dt);
          u.rightArmPivot.rotation.x = THREE.MathUtils.damp(u.rightArmPivot.rotation.x, -0.35, 10, dt);
        }
        const jetOn = (!this.astronautGrounded || holdingJump) && !inWater;
        u.jetFlameL.visible = jetOn;
        u.jetFlameR.visible = jetOn;
      }
      activePos = this.astronautPos;
    }

    // Subtle water wake ripples when swimming or driving in water
    if (planet.waterLevel !== undefined && this.waterMesh && (this.isSwimming || (this.vehicleMode === 'rover' && activePos.y < waterY - 0.25 && Math.abs(this.roverSpeed) > 1.5))) {
      this.waterRippleTimer -= dt;
      if (this.waterRippleTimer <= 0) {
        this.waterRippleTimer = 0.55;
        this.spawnShockwave(_v1.set(activePos.x, waterY + 0.04, activePos.z), 0xbae6fd, 2.2);
      }
    }

    // Center directional shadow frustum on active player across the 960x960 world
    this.keyLight.target.position.set(activePos.x, activePos.y, activePos.z);
    this.keyLight.position.set(activePos.x + 65, activePos.y + 105, activePos.z + 55);

    // Friendly Colonist NPCs AI (Patrol, Inspect & Greet)
    for (const npc of this.npcList) {
      if (npc.mesh.userData.beacon) {
        npc.mesh.userData.beacon.rotation.y += dt * 1.8;
        npc.mesh.userData.beacon.position.y = 2.55 + Math.sin(elapsed * 2.4) * 0.12;
      }
      const dist = Math.hypot(npc.x - activePos.x, npc.z - activePos.z);
      if (dist < 11) {
        npc.state = 'greet';
        npc.mesh.lookAt(activePos.x, npc.y, activePos.z);
        if (npc.mesh.userData.rightArmPivot) {
          npc.mesh.userData.rightArmPivot.rotation.z = 0.6 + Math.sin(elapsed * 5) * 0.35;
        }
      } else {
        if (npc.mesh.userData.rightArmPivot) {
          npc.mesh.userData.rightArmPivot.rotation.z = THREE.MathUtils.damp(npc.mesh.userData.rightArmPivot.rotation.z, 0, 6, dt);
        }
        npc.stateTimer -= dt;
        if (npc.stateTimer <= 0) {
          if (npc.state === 'patrol') {
            npc.state = 'inspect';
            npc.stateTimer = 2.5 + Math.random() * 2;
          } else {
            npc.state = 'patrol';
            npc.wpAngle += 1.4;
            npc.stateTimer = 3.5 + Math.random() * 2.5;
          }
        }
        if (npc.state === 'patrol') {
          const tx = npc.homeX + Math.cos(npc.wpAngle) * 3.8;
          const tz = npc.homeZ + Math.sin(npc.wpAngle) * 3.8;
          const dx = tx - npc.x;
          const dz = tz - npc.z;
          const d = Math.hypot(dx, dz);
          if (d > 0.3) {
            npc.x += (dx / d) * 1.6 * dt;
            npc.z += (dz / d) * 1.6 * dt;
            npc.y = groundHeightAt(planet, npc.x, npc.z);
            npc.mesh.position.set(npc.x, npc.y, npc.z);
            npc.mesh.lookAt(tx, npc.y, tz);
          }
        }
      }
    }

    // Smart Fauna AI (Flocking, Grazing, Fleeing from Gunshots & Vehicles)
    const combatRecent = elapsed - this.lastCombatNoiseTime < 4.5;
    for (let i = 0; i < this.faunaList.length; i++) {
      const f = this.faunaList[i];
      f.stateTimer -= dt;
      const distPlayer = Math.hypot(f.x - activePos.x, f.z - activePos.z);
      const distNoise = combatRecent ? Math.hypot(f.x - this.lastCombatNoisePos.x, f.z - this.lastCombatNoisePos.z) : 999;

      if (distNoise < 32 || (distPlayer < (this.vehicleMode === 'rover' ? 14 : 7.5))) {
        f.state = 'flee';
        f.stateTimer = 2.4;
      } else if (f.stateTimer <= 0) {
        if (f.state === 'flee' || f.state === 'graze') {
          f.state = 'wander';
          f.stateTimer = 3.0 + Math.random() * 3.5;
        } else {
          f.state = f.species.isFlying ? 'wander' : 'graze';
          f.stateTimer = f.state === 'graze' ? 2.2 + Math.random() * 2.0 : 3.5;
        }
      }

      if (f.state === 'graze') {
        f.phase += dt * 1.4;
        f.mesh.rotation.x = Math.sin(f.phase * 2.0) * 0.14;
        continue;
      }
      f.mesh.rotation.x = THREE.MathUtils.damp(f.mesh.rotation.x, 0, 8, dt);

      const moveMult = f.state === 'flee' ? 2.15 : 1.0;
      f.phase += dt * 3.2 * moveMult;

      let steerX = Math.sin(f.angle);
      let steerZ = Math.cos(f.angle);

      if (f.state === 'flee') {
        const threatX = distNoise < 32 ? this.lastCombatNoisePos.x : activePos.x;
        const threatZ = distNoise < 32 ? this.lastCombatNoisePos.z : activePos.z;
        const fx = f.x - threatX;
        const fz = f.z - threatZ;
        const flen = Math.hypot(fx, fz) || 1;
        steerX = fx / flen;
        steerZ = fz / flen;
      } else {
        // Home tether
        const dxHome = f.homeX - f.x;
        const dzHome = f.homeZ - f.z;
        if (dxHome * dxHome + dzHome * dzHome > 540) {
          const hl = Math.hypot(dxHome, dzHome) || 1;
          steerX += (dxHome / hl) * 1.5;
          steerZ += (dzHome / hl) * 1.5;
        }

        // Flocking separation & cohesion with nearby same-species creatures
        let sepX = 0;
        let sepZ = 0;
        let cohX = 0;
        let cohZ = 0;
        let neighbors = 0;
        for (let j = 0; j < this.faunaList.length; j++) {
          if (i === j) continue;
          const other = this.faunaList[j];
          const dx = f.x - other.x;
          const dz = f.z - other.z;
          const dSq = dx * dx + dz * dz;
          if (dSq < 180 && dSq > 0.01) {
            const d = Math.sqrt(dSq);
            if (d < 4.5) {
              sepX += dx / d;
              sepZ += dz / d;
            }
            if (other.species.id === f.species.id) {
              cohX += other.x;
              cohZ += other.z;
              neighbors++;
            }
          }
        }
        steerX += sepX * 0.9 + Math.sin(elapsed * 0.65 + f.phase) * 0.35;
        steerZ += sepZ * 0.9 + Math.cos(elapsed * 0.65 + f.phase) * 0.35;
        if (neighbors > 0) {
          cohX = cohX / neighbors - f.x;
          cohZ = cohZ / neighbors - f.z;
          const cl = Math.hypot(cohX, cohZ) || 1;
          steerX += (cohX / cl) * 0.4;
          steerZ += (cohZ / cl) * 0.4;
        }
      }

      const desiredAngle = Math.atan2(steerX, steerZ);
      let aDiff = desiredAngle - f.angle;
      while (aDiff > Math.PI) aDiff -= Math.PI * 2;
      while (aDiff < -Math.PI) aDiff += Math.PI * 2;
      f.angle += aDiff * Math.min(1, dt * 3.2);

      let nx = f.x + Math.sin(f.angle) * f.speed * moveMult * dt;
      let nz = f.z + Math.cos(f.angle) * f.speed * moveMult * dt;
      if (!f.species.isFlying) {
        const res = this.resolveObstacles(nx, nz, 0.7);
        nx = res.x;
        nz = res.z;
        if (res.hit) f.angle += Math.PI * 0.5;
      }
      f.x = nx;
      f.z = nz;

      const gY = groundHeightAt(planet, f.x, f.z);
      f.y = f.species.isFlying ? gY + f.baseFlyAlt + Math.sin(f.phase * 0.9) * 0.9 : gY;
      f.mesh.position.set(f.x, f.y, f.z);
      f.mesh.rotation.y = f.angle;

      const anim = f.mesh.userData.animParts;
      if (anim?.isFlying) {
        const flap = Math.sin(f.phase * 2.2) * 0.52;
        anim.leftWingPivot.rotation.z = flap;
        anim.rightWingPivot.rotation.z = -flap;
      } else if (anim?.legs) {
        anim.legs.forEach((leg: THREE.Object3D, idx: number) => {
          leg.rotation.x = Math.sin(f.phase * 2.4 + (idx % 2 === 0 ? 0 : Math.PI)) * 0.42;
        });
      }
    }

    // Hostile Mobs & Mercenary Pirate NPCs: Physics + Multi-State Tactical AI
    for (const h of this.hostileList) {
      if (!h.alive) {
        h.respawnTimer -= dt;
        if (h.respawnTimer <= 0) {
          h.alive = true;
          h.hp = h.maxHp;
          h.x = h.homeX;
          h.z = h.homeZ;
          h.y = groundHeightAt(planet, h.x, h.z);
          h.vx = 0;
          h.vy = 0;
          h.vz = 0;
          h.aiState = 'patrol';
          h.hitFlash = 0;
          h.mesh.scale.setScalar(h.isBoss ? 1.36 : 1.0);
          h.hpFill.scale.x = 1;
          h.hpFill.position.x = 0;
          h.mesh.visible = true;
        }
        continue;
      }

      if (h.hitFlash > 0) {
        h.hitFlash -= dt;
        if (h.hitFlash <= 0) {
          h.mesh.scale.setScalar(h.isBoss ? 1.36 : 1.0);
        }
      }

      if (h.mesh.userData.rotorGroup) {
        h.mesh.userData.rotorGroup.rotation.y += dt * 4.8;
      }
      if (h.mesh.userData.orbitShards) {
        h.mesh.userData.orbitShards.rotation.y += dt * 2.2;
      }

      const dxP = activePos.x - h.x;
      const dzP = activePos.z - h.z;
      const distP = Math.hypot(dxP, dzP) || 0.001;
      const dirX = dxP / distP;
      const dirZ = dzP / distP;
      const perpX = -dirZ * h.strafeDir;
      const perpZ = dirX * h.strafeDir;

      // Detection / Leash check (calmer perimeter so exploration isn't interrupted constantly)
      const distHome = Math.hypot(h.x - h.homeX, h.z - h.homeZ);
      if (distP < 26 && distHome < 68) {
        if (h.aiState === 'patrol') h.aiState = 'chase';
      } else if (distP > 44 || distHome > 78) {
        h.aiState = 'patrol';
      }

      h.stateTimer -= dt;
      h.fireCooldown -= dt;

      let desiredVx = 0;
      let desiredVz = 0;

      if (h.aiState === 'patrol') {
        h.angle += dt * 0.65;
        const tx = h.homeX + Math.cos(h.angle) * 9;
        const tz = h.homeZ + Math.sin(h.angle) * 9;
        const dtx = tx - h.x;
        const dtz = tz - h.z;
        const dtl = Math.hypot(dtx, dtz) || 1;
        desiredVx = (dtx / dtl) * 2.6;
        desiredVz = (dtz / dtl) * 2.6;
        h.mesh.lookAt(tx, h.y, tz);
      } else if (h.kind === 'stalker') {
        // ACECHADOR: chases rapidly, flanks, winds up with telegraph ring, and leaps!
        h.mesh.lookAt(activePos.x, h.y, activePos.z);
        if (h.aiState === 'windup') {
          desiredVx = 0;
          desiredVz = 0;
          h.mesh.position.y += Math.sin(elapsed * 30) * 0.03;
          if (h.stateTimer <= 0) {
            h.aiState = 'pounce';
            h.stateTimer = 0.85;
            h.vx = dirX * 20;
            h.vz = dirZ * 20;
            h.vy = 9.0;
            h.grounded = false;
            this.spawnSparkBurst(_v1.set(h.x, h.y + 0.8, h.z), planet.atmosphereColor, this.surfaceRoot, 7);
          }
        } else if (h.aiState === 'pounce') {
          desiredVx = h.vx;
          desiredVz = h.vz;
          if (distP < 2.2) {
            if (this.dashInvulnTimer <= 0) {
              this.shield = Math.max(0, this.shield - (this.vehicleMode === 'rover' ? 6 : 13));
              this.lastHitTime = elapsed;
              soundEngine.playHitShield();
              this.astronautVelX += dirX * 10;
              this.astronautVelZ += dirZ * 10;
            }
            h.aiState = 'retreat';
            h.stateTimer = 1.1;
          } else if (h.stateTimer <= 0) {
            h.aiState = 'chase';
          }
        } else if (h.aiState === 'retreat') {
          desiredVx = -dirX * 6.5 + perpX * 4.0;
          desiredVz = -dirZ * 6.5 + perpZ * 4.0;
          if (h.stateTimer <= 0) h.aiState = 'chase';
        } else {
          if (distP < 13 && h.fireCooldown <= 0) {
            h.aiState = 'windup';
            h.stateTimer = 0.52;
            h.fireCooldown = 3.5;
            this.spawnShockwave(_v1.set(h.x, h.y + 0.2, h.z), 0xf43f5e, 3.2);
          } else {
            desiredVx = (dirX * 0.8 + perpX * 0.45) * 8.2;
            desiredVz = (dirZ * 0.8 + perpZ * 0.45) * 8.2;
          }
        }
        const legs = h.mesh.userData.legs as THREE.Object3D[] | undefined;
        legs?.forEach((lg, idx) => {
          lg.rotation.x = Math.sin(elapsed * 12 + idx * Math.PI * 0.5) * 0.5;
        });
      } else if (h.kind === 'golem') {
        // COLOSO CRISTALINO: heavy tank, advances, swings articulated gauntlets & hurls magma boulders
        h.mesh.lookAt(activePos.x, h.y, activePos.z);
        if (distP > 11) {
          desiredVx = dirX * 3.2;
          desiredVz = dirZ * 3.2;
        }
        const la = h.mesh.userData.leftArmPivot as THREE.Object3D | undefined;
        const ra = h.mesh.userData.rightArmPivot as THREE.Object3D | undefined;
        if (la && ra) {
          const sw = Math.sin(elapsed * 3.4) * 0.35;
          la.rotation.x = sw;
          ra.rotation.x = h.fireCooldown < 0.5 ? -1.4 : -sw;
        }
        if (distP < 36 && h.fireCooldown <= 0) {
          h.fireCooldown = h.isBoss ? 2.6 : 3.3;
          const origin = new THREE.Vector3(h.x, h.y + 3.0, h.z);
          const flightTime = Math.max(0.65, distP / 25);
          const g = 24 * planet.gravity * 0.85;
          const vxB = (activePos.x - origin.x) / flightTime;
          const vzB = (activePos.z - origin.z) / flightTime;
          const vyB = (activePos.y + 0.8 - origin.y + 0.5 * g * flightTime * flightTime) / flightTime;
          const boulder = new THREE.Mesh(
            new THREE.DodecahedronGeometry(h.isBoss ? 0.56 : 0.44, 0),
            new THREE.MeshBasicMaterial({ color: 0xf97316 }),
          );
          boulder.position.copy(origin);
          this.surfaceRoot.add(boulder);
          this.projectiles.push({
            mesh: boulder,
            vel: new THREE.Vector3(vxB, vyB, vzB),
            life: flightTime + 0.6,
            fromEnemy: true,
            damage: h.isBoss ? 20 : 16,
            knockback: 11,
            aoeRadius: h.isBoss ? 4.4 : 3.4,
            gravityScale: 0.85,
            color: 0xf97316,
          });
        }
      } else if (h.kind === 'pirate_npc') {
        // MERCENARIO PIRATA HOSTIL: tactical ranged cover/strafe & spacing
        h.mesh.lookAt(activePos.x, h.y, activePos.z);
        if (h.stateTimer <= 0) {
          h.strafeDir = -h.strafeDir;
          h.stateTimer = 1.8 + Math.random() * 1.4;
        }
        if (distP < 10.5) {
          desiredVx = -dirX * 5.2 + perpX * 3.6;
          desiredVz = -dirZ * 5.2 + perpZ * 3.6;
        } else if (distP > 23) {
          desiredVx = dirX * 5.2 + perpX * 2.5;
          desiredVz = dirZ * 5.2 + perpZ * 2.5;
        } else {
          desiredVx = perpX * 4.6;
          desiredVz = perpZ * 4.6;
        }

        const ll = h.mesh.userData.leftLegPivot as THREE.Object3D | undefined;
        const rl = h.mesh.userData.rightLegPivot as THREE.Object3D | undefined;
        if (ll && rl) {
          const sw = Math.sin(elapsed * 8.5) * 0.45;
          ll.rotation.x = sw;
          rl.rotation.x = -sw;
        }

        if (distP < 32 && h.fireCooldown <= 0) {
          h.fireCooldown = 2.15;
          const origin = new THREE.Vector3(h.x, h.y + 1.45, h.z);
          const dir = new THREE.Vector3(activePos.x, activePos.y + 1.2, activePos.z).sub(origin).normalize();
          const pBolt = new THREE.Mesh(
            new THREE.SphereGeometry(0.18, 6, 6),
            new THREE.MeshBasicMaterial({ color: 0xf43f5e }),
          );
          pBolt.position.copy(origin).addScaledVector(dir, 1.1);
          this.surfaceRoot.add(pBolt);
          this.projectiles.push({
            mesh: pBolt,
            vel: dir.multiplyScalar(38),
            life: 1.5,
            fromEnemy: true,
            damage: 9,
            knockback: 3.5,
            aoeRadius: 0,
            gravityScale: 0,
            color: 0xf43f5e,
          });
        }
      } else {
        // DRON CENTINELA: hovering strafe shooter
        h.mesh.lookAt(activePos.x, h.y, activePos.z);
        if (h.stateTimer <= 0) {
          h.strafeDir = -h.strafeDir;
          h.stateTimer = 2.2;
        }
        if (distP > 17) {
          desiredVx = dirX * 4.6 + perpX * 2.2;
          desiredVz = dirZ * 4.6 + perpZ * 2.2;
        } else {
          desiredVx = perpX * 4.0;
          desiredVz = perpZ * 4.0;
        }
        if (distP < 30 && h.fireCooldown <= 0) {
          h.fireCooldown = 2.65;
          const boltOrigin = new THREE.Vector3(h.x, h.y + 1.55, h.z);
          const dir = new THREE.Vector3(activePos.x, activePos.y + 1.2, activePos.z).sub(boltOrigin).normalize();
          const eBolt = new THREE.Mesh(
            new THREE.SphereGeometry(0.18, 6, 6),
            new THREE.MeshBasicMaterial({ color: 0xef4444 }),
          );
          eBolt.position.copy(boltOrigin);
          this.surfaceRoot.add(eBolt);
          this.projectiles.push({
            mesh: eBolt,
            vel: dir.multiplyScalar(32),
            life: 1.6,
            fromEnemy: true,
            damage: 9,
            knockback: 2.5,
            aoeRadius: 0,
            gravityScale: 0,
            color: 0xef4444,
          });
        }
      }

      // Apply knockback decay + obstacle push-out + gravity
      h.vx = THREE.MathUtils.damp(h.vx, desiredVx, h.grounded ? 6 : 1.5, dt);
      h.vz = THREE.MathUtils.damp(h.vz, desiredVz, h.grounded ? 6 : 1.5, dt);
      const resH = this.resolveObstacles(h.x + h.vx * dt, h.z + h.vz * dt, h.kind === 'golem' ? 1.5 : 0.85);
      h.x = resH.x;
      h.z = resH.z;

      h.vy -= 24 * planet.gravity * dt;
      h.y += h.vy * dt;
      const gY = groundHeightAt(planet, h.x, h.z) + (h.kind === 'drone' ? Math.sin(elapsed * 2.5 + h.angle) * 0.35 : 0);
      if (h.y <= gY) {
        h.y = gY;
        h.vy = 0;
        h.grounded = true;
      }
      h.mesh.position.set(h.x, h.y, h.z);

      // Update floating 3D HP bar facing camera
      h.hpBarGroup.visible = h.hp < h.maxHp || distP < 28;
      if (h.hpBarGroup.visible) {
        h.hpBarGroup.lookAt(this.camera.position);
      }
    }

    // Animate Structures + Auto Turrets, Missile Batteries, Shield Domes & Med Bays!
    for (const st of this.structureMeshes) {
      const sType = st.userData.structureType as StructureType | undefined;
      if (st.userData.drill) st.userData.drill.rotation.y += dt * 3.8;
      if (st.userData.dishPivot) st.userData.dishPivot.rotation.y += dt * 0.8;
      if (st.userData.orb) {
        st.userData.orb.rotation.y += dt * 1.4;
        if (sType === 'warp_beacon') {
          st.userData.orb.position.y = 3.95 + Math.sin(elapsed * 2.5) * 0.18;
        }
      }
      if (st.userData.ring) st.userData.ring.rotation.z += dt * 1.8;

      if (sType === 'shield_generator') {
        const distPlayer = Math.hypot(activePos.x - st.position.x, activePos.z - st.position.z);
        if (distPlayer < 26 && this.shield < 100) {
          this.shield = Math.min(100, this.shield + dt * 14);
        }
        let zCd = (this.shieldZapCooldown.get(st) ?? 0) - dt;
        if (zCd <= 0) {
          for (const h of this.hostileList) {
            if (!h.alive) continue;
            const dH = Math.hypot(h.x - st.position.x, h.z - st.position.z);
            if (dH < 22) {
              zCd = 1.6;
              const nx = dH > 0.05 ? (h.x - st.position.x) / dH : 1;
              const nz = dH > 0.05 ? (h.z - st.position.z) / dH : 0;
              this.damageHostile(h, 0.9, nx * 16, nz * 16, 4.5, elapsed);
              this.spawnSparkBurst(_v1.set(h.x, h.y + 1.2, h.z), 0x22d3ee, this.surfaceRoot, 8);
              break;
            }
          }
        }
        this.shieldZapCooldown.set(st, zCd);
      } else if (sType === 'med_bay') {
        const distPlayer = Math.hypot(activePos.x - st.position.x, activePos.z - st.position.z);
        if (distPlayer < 20 && this.shield < 100) {
          this.shield = Math.min(100, this.shield + dt * 8);
        }
      }

      if (st.userData.turretHead) {
        const isMissile = Boolean(st.userData.isMissileBattery);
        let cd = (this.turretCooldowns.get(st) ?? 0) - dt;
        let targetH: HostileEntity | null = null;
        let minD = isMissile ? 75 : 54;
        for (const h of this.hostileList) {
          if (!h.alive) continue;
          const dist = Math.hypot(h.x - st.position.x, h.z - st.position.z);
          if (dist < minD) {
            minD = dist;
            targetH = h;
          }
        }
        if (targetH) {
          st.userData.turretHead.lookAt(targetH.x, targetH.y + 1.5, targetH.z);
          if (cd <= 0) {
            cd = isMissile ? 2.1 : 0.85;
            const origin = st.position.clone().add(new THREE.Vector3(0, 2.35, 0));
            const dir = new THREE.Vector3(targetH.x, targetH.y + 1.5, targetH.z).sub(origin).normalize();
            const colorHex = isMissile ? 0xf97316 : 0xf43f5e;
            const tBolt = new THREE.Mesh(
              new THREE.SphereGeometry(isMissile ? 0.28 : 0.16, 6, 6),
              new THREE.MeshBasicMaterial({ color: colorHex }),
            );
            tBolt.position.copy(origin).addScaledVector(dir, 1.5);
            this.surfaceRoot.add(tBolt);
            this.projectiles.push({
              mesh: tBolt,
              vel: dir.multiplyScalar(isMissile ? 54 : 74),
              life: isMissile ? 1.8 : 1.2,
              fromEnemy: false,
              damage: isMissile ? 2.6 : 1.25,
              knockback: isMissile ? 18 : 3.5,
              aoeRadius: isMissile ? 5.5 : 0,
              gravityScale: 0,
              color: colorHex,
            });
          }
        } else {
          st.userData.turretHead.rotation.y += dt * 0.6;
        }
        this.turretCooldowns.set(st, cd);
      }
    }

    // Update Surface Projectiles (Ballistic Gravity, AoE Blast, Knockback, Mining)
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      p.life -= dt;
      if (p.gravityScale > 0) {
        p.vel.y -= 24 * planet.gravity * p.gravityScale * dt;
      }
      p.mesh.position.addScaledVector(p.vel, dt);
      let remove = p.life <= 0;

      const terrY = groundHeightAt(planet, p.mesh.position.x, p.mesh.position.z);
      if (!remove && p.mesh.position.y <= terrY + 0.15) {
        remove = true;
        if (p.aoeRadius > 0) {
          this.detonateAoE(p.mesh.position, p.aoeRadius, p.damage, p.knockback, p.color, p.fromEnemy, activePos, elapsed);
        } else {
          this.spawnSparkBurst(p.mesh.position, p.color, this.surfaceRoot, 4);
        }
      }

      if (!remove && p.fromEnemy) {
        _v1.copy(activePos).add(_v2.set(0, 1.2, 0));
        if (p.mesh.position.distanceTo(_v1) < 1.65) {
          remove = true;
          if (this.dashInvulnTimer <= 0) {
            if (p.aoeRadius > 0) {
              this.detonateAoE(p.mesh.position, p.aoeRadius, p.damage, p.knockback, p.color, true, activePos, elapsed);
            } else {
              this.shield = Math.max(0, this.shield - (this.vehicleMode === 'rover' ? Math.round(p.damage * 0.5) : p.damage));
              this.lastHitTime = elapsed;
              soundEngine.playHitShield();
              this.spawnSparkBurst(p.mesh.position, p.color, this.surfaceRoot, 5);
              const flatLen = Math.hypot(p.vel.x, p.vel.z) || 1;
              this.astronautVelX += (p.vel.x / flatLen) * p.knockback;
              this.astronautVelZ += (p.vel.z / flatLen) * p.knockback;
            }
          }
        }
      } else if (!remove && !p.visualOnly) {
        for (const h of this.hostileList) {
          if (!h.alive) continue;
          const hitRadius = h.kind === 'golem' ? 2.6 : 2.1;
          _v1.set(h.x, h.y + (h.kind === 'golem' ? 2.1 : 1.4), h.z);
          if (p.mesh.position.distanceTo(_v1) < hitRadius) {
            remove = true;
            if (p.aoeRadius > 0) {
              this.detonateAoE(p.mesh.position, p.aoeRadius, p.damage, p.knockback, p.color, false, activePos, elapsed);
            } else {
              const flatLen = Math.hypot(p.vel.x, p.vel.z) || 1;
              this.damageHostile(
                h,
                p.damage,
                (p.vel.x / flatLen) * p.knockback,
                (p.vel.z / flatLen) * p.knockback,
                p.knockback > 8 ? 4.5 : 0,
                elapsed,
              );
              this.spawnSparkBurst(_v1, p.color, this.surfaceRoot, 8);
            }
            break;
          }
        }
        // Check mining shot on Ore Nodes
        if (!remove) {
          for (const r of this.resourceList) {
            if (r.collected) continue;
            if (p.mesh.position.distanceTo(r.mesh.position) < 1.9) {
              remove = true;
              r.collected = true;
              r.respawnTimer = 26;
              r.mesh.visible = false;
              soundEngine.playCollect();
              this.spawnSparkBurst(r.mesh.position, 0x22d3ee, this.surfaceRoot, 10);
              this.callbacks.onCollectResource(r.kind, r.kind === 'titanium' ? 14 : 12);
              break;
            }
          }
        }
      }

      if (remove) {
        this.surfaceRoot.remove(p.mesh);
        p.mesh.geometry.dispose();
        (p.mesh.material as THREE.Material).dispose();
        this.projectiles.splice(i, 1);
      }
    }

    // Animate AoE Shockwaves
    for (let i = this.shockwaves.length - 1; i >= 0; i--) {
      const sw = this.shockwaves[i];
      sw.life -= dt;
      const t = 1 - Math.max(0, sw.life / sw.maxLife);
      sw.mesh.scale.setScalar(1 + t * sw.maxRadius);
      (sw.mesh.material as THREE.MeshBasicMaterial).opacity = Math.max(0, (1 - t) * 0.9);
      if (sw.life <= 0) {
        this.surfaceRoot.remove(sw.mesh);
        sw.mesh.geometry.dispose();
        (sw.mesh.material as THREE.Material).dispose();
        this.shockwaves.splice(i, 1);
      }
    }

    // Bouncing Physics Loot Drops + Magnet Pickup
    for (let i = this.lootDrops.length - 1; i >= 0; i--) {
      const ld = this.lootDrops[i];
      ld.life -= dt;
      ld.vy -= 20 * planet.gravity * dt;
      ld.y += ld.vy * dt;
      const gy = groundHeightAt(planet, ld.x, ld.z) + 0.55;
      if (ld.y <= gy) {
        ld.y = gy;
        ld.vy = Math.abs(ld.vy) > 1.5 ? -ld.vy * 0.45 : 0;
      }

      const dx = activePos.x - ld.x;
      const dz = activePos.z - ld.z;
      const dist = Math.hypot(dx, dz);
      if (dist < 8.5 && dist > 0.05) {
        const pull = (1 - dist / 8.5) * 18 * dt;
        ld.x += (dx / dist) * pull;
        ld.z += (dz / dist) * pull;
      }

      ld.mesh.position.set(ld.x, ld.y, ld.z);
      ld.mesh.rotation.y += dt * 2.8;

      if (dist < 2.0 || ld.life <= 0) {
        if (dist < 2.0) {
          soundEngine.playCollect();
          if (ld.kind === 'shield') {
            this.shield = Math.min(100, this.shield + ld.amount);
          } else {
            this.callbacks.onCollectResource(ld.kind, ld.amount);
          }
        }
        this.surfaceRoot.remove(ld.mesh);
        ld.mesh.geometry.dispose();
        (ld.mesh.material as THREE.Material).dispose();
        this.lootDrops.splice(i, 1);
      }
    }

    // Resource node respawn & gentle rotation
    for (const r of this.resourceList) {
      if (r.collected) {
        r.respawnTimer -= dt;
        if (r.respawnTimer <= 0) {
          r.collected = false;
          r.mesh.visible = true;
        }
      } else {
        r.mesh.rotation.y += dt * 0.45;
      }
    }

    if (this.skyParticles) {
      this.skyParticles.rotation.y += dt * 0.012;
    }

    if (this.scanPulseTimer > 0) {
      this.scanPulseTimer -= dt;
      const t = 1 - this.scanPulseTimer / 0.65;
      this.scanPulseMesh.scale.setScalar(0.5 + t * 4.5);
      (this.scanPulseMesh.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 1 - t);
      if (this.scanPulseTimer <= 0) this.scanPulseMesh.visible = false;
    }

    // Build mode holographic preview
    if (this.activeBuildType && this.buildPreviewGroup) {
      const fwdX = -Math.sin(this.camYaw);
      const fwdZ = -Math.cos(this.camYaw);
      const px = THREE.MathUtils.clamp(activePos.x + fwdX * 8.0, -395, 395);
      const pz = THREE.MathUtils.clamp(activePos.z + fwdZ * 8.0, -395, 395);
      const py = groundHeightAt(planet, px, pz);
      this.buildPlacementPos.set(px, py, pz);

      let valid = Math.hypot(px, pz) > 12.5;
      for (const st of this.structureMeshes) {
        if (Math.hypot(st.position.x - px, st.position.z - pz) < 5.0) {
          valid = false;
          break;
        }
      }
      this.buildValid = valid;
      this.buildPreviewGroup.position.set(px, py, pz);
      this.buildPreviewGroup.rotation.y = this.buildRotationY;
      this.buildPreviewGroup.traverse((obj) => {
        const m = obj as THREE.Mesh;
        if (m.isMesh && m.material && !Array.isArray(m.material)) {
          const mat = m.material as THREE.MeshStandardMaterial;
          if (mat.emissive) {
            mat.emissive.setHex(valid ? 0x06b6d4 : 0xef4444);
            mat.emissiveIntensity = 0.85;
          }
        }
      });
    }

    // First-Person OR Free Vertical 3rd-Person Camera
    const cosP = Math.cos(this.camPitch);
    const lookFwdX = -Math.sin(this.camYaw) * cosP;
    const lookFwdY = -Math.sin(this.camPitch);
    const lookFwdZ = -Math.cos(this.camYaw) * cosP;

    this.fpsRecoil = Math.max(0, this.fpsRecoil - dt * 6.5);
    if (this.cameraMode === 'first') {
      const eyeY = this.vehicleMode === 'rover' ? activePos.y + 1.65 : activePos.y + 1.68;
      const fwdOffset = this.vehicleMode === 'rover' ? 0.45 : 0;
      const eyeX = activePos.x + Math.sin(this.roverYaw) * fwdOffset;
      const eyeZ = activePos.z + Math.cos(this.roverYaw) * fwdOffset;
      this.camera.position.set(eyeX, eyeY, eyeZ);
      _camTarget.set(eyeX + lookFwdX * 22, eyeY + lookFwdY * 22, eyeZ + lookFwdZ * 22);
      this.camera.lookAt(_camTarget);

      if (this.fpsWeaponGroup.visible) {
        if (isMovingSurface && this.astronautGrounded) {
          this.fpsBob += dt * 11;
        }
        const bobX = isMovingSurface ? Math.cos(this.fpsBob * 0.5) * 0.016 : 0;
        const bobY = isMovingSurface ? Math.abs(Math.sin(this.fpsBob)) * 0.018 : Math.sin(elapsed * 2) * 0.004;
        this.fpsWeaponGroup.position.set(0.31 + bobX, -0.25 + bobY - this.fpsRecoil * 0.02, -0.56 + this.fpsRecoil * 0.09);
        this.fpsWeaponGroup.rotation.x = this.fpsRecoil * 0.14;
      }
    } else {
      const targetDist = this.vehicleMode === 'rover' ? Math.max(13.0, this.camZoom) : this.camZoom;
      const horiz = Math.cos(this.camPitch) * targetDist;
      const vert = Math.sin(this.camPitch) * targetDist + 1.85;
      _camDesired.set(
        activePos.x + Math.sin(this.camYaw) * horiz,
        activePos.y + vert,
        activePos.z + Math.cos(this.camYaw) * horiz,
      );
      const camGround = groundHeightAt(planet, _camDesired.x, _camDesired.z) + 1.0;
      if (_camDesired.y < camGround) _camDesired.y = camGround;

      this.camera.position.lerp(_camDesired, 1 - Math.exp(-12 * dt));
      const skyLift = this.camPitch < -0.1 ? (-this.camPitch - 0.1) * 4.0 : 0;
      _camTarget.set(
        activePos.x + lookFwdX * skyLift,
        activePos.y + 1.65 + Math.max(0, lookFwdY) * skyLift,
        activePos.z + lookFwdZ * skyLift,
      );
      this.camera.lookAt(_camTarget);
    }

    // Dynamic Underwater Fog when Camera Submerges
    const camUnderwater = planet.waterLevel !== undefined && this.waterMesh !== null && this.camera.position.y < waterY;
    if (camUnderwater && !this.wasUnderwaterCam) {
      this.wasUnderwaterCam = true;
      this.scene.fog = new THREE.FogExp2(planet.waterColor ?? 0x0b4f6c, 0.032);
      this.hemiLight.intensity = 0.28;
    } else if (!camUnderwater && this.wasUnderwaterCam) {
      this.wasUnderwaterCam = false;
      this.scene.fog = new THREE.FogExp2(planet.fogColor, planet.fogDensity * 0.62);
      this.hemiLight.intensity = 0.46;
    }

    // Emit surface telemetry + Live Radar Blips (210m range for expanded worlds)
    if (elapsed - this.lastTelemetryEmit > 0.1) {
      this.lastTelemetryEmit = elapsed;
      const scanRange = 9.0 + this.upgrades.scannerRangeLevel * 4.5;
      let prompt: HudPrompt | null = null;

      if (this.vehicleMode === 'foot') {
        for (const npc of this.npcList) {
          if (Math.hypot(npc.x - activePos.x, npc.z - activePos.z) < 5.5) {
            prompt = { text: `Hablar con ${npc.profile.name}`, actionKey: 'E', kind: 'npc', targetId: npc.profile.id };
            break;
          }
        }
      }
      if (!prompt) {
        for (const m of this.monoliths) {
          if (!m.discovered && Math.hypot(m.x - activePos.x, m.z - activePos.z) <= Math.max(10.5, scanRange)) {
            prompt = { text: `Analizar ${m.name}`, actionKey: 'E', kind: 'relic' };
            break;
          }
        }
      }
      if (!prompt) {
        const interact = this.findNearestInteractable(scanRange);
        if (interact) {
          if (interact.kind === 'harvest' && interact.res) {
            prompt = {
              text: `Recolectar ${interact.res.kind === 'titanium' ? 'Titanio' : 'Cristal Solar'}`,
              actionKey: 'E',
              kind: 'harvest',
            };
          } else if (interact.kind === 'scan' && interact.species) {
            const already = this.scannedSpeciesSet.has(interact.species.id);
            prompt = {
              text: already ? `${interact.species.name} (Registrado)` : `Escanear ${interact.species.name}`,
              actionKey: 'E',
              kind: 'scan',
            };
          }
        } else if (this.vehicleMode === 'foot' && activePos.distanceTo(this.roverPos) < 6.5) {
          prompt = { text: 'Conducir Rover Todo-Terreno', actionKey: 'V', kind: 'rover_enter' };
        } else if (activePos.distanceTo(this.landedShip.position) < 11) {
          prompt = { text: 'Despegar en la Nave Espacial', actionKey: 'F', kind: 'takeoff' };
        }
      }

      const radarRange = 210;
      const radarBlips: RadarBlip[] = [];
      const cosR = Math.cos(this.camYaw);
      const sinR = Math.sin(this.camYaw);
      const addBlip = (wx: number, wz: number, kind: RadarBlip['kind']) => {
        const rx = (wx - activePos.x) / radarRange;
        const rz = (wz - activePos.z) / radarRange;
        const dSq = rx * rx + rz * rz;
        if (dSq > 1.0) return;
        const dx = rx * cosR - rz * sinR;
        const dz = rx * sinR + rz * cosR;
        radarBlips.push({ dx, dz, kind });
      };

      addBlip(0, 0, 'ship');
      if (this.vehicleMode === 'foot') addBlip(this.roverPos.x, this.roverPos.z, 'rover');
      this.npcList.forEach((n) => addBlip(n.x, n.z, 'npc'));
      this.hostileList.forEach((h) => {
        if (h.alive) addBlip(h.x, h.z, h.kind === 'pirate_npc' ? 'pirate' : 'drone');
      });
      this.monoliths.forEach((m) => {
        if (!m.discovered) addBlip(m.x, m.z, 'relic');
      });
      this.faunaList.forEach((f) => addBlip(f.x, f.z, 'species'));
      this.structureMeshes.forEach((s) => addBlip(s.position.x, s.position.z, 'structure'));
      for (const [, actor] of this.remoteActors) {
        if (actor.state.mode === 'surface' && actor.state.planetId === this.currentPlanetId) {
          addBlip(actor.curPos.x, actor.curPos.z, 'player');
        }
      }

      const groundY = groundHeightAt(planet, activePos.x, activePos.z);
      this.callbacks.onTelemetry({
        speed: displaySpeed,
        altitude: Math.max(0, Math.round(activePos.y - groundY)),
        shield: Math.round(this.shield),
        dashReady: this.dashCooldown <= 0,
        vehicleMode: this.vehicleMode,
        cameraMode: this.cameraMode,
        isSwimming: this.isSwimming,
        gravity: planet.gravity,
        nearestPlanetId: this.currentPlanetId,
        nearestPlanetDist: 0,
        canLandPlanetId: null,
        prompt,
        buildValid: this.buildValid,
        coords: {
          x: Math.round(activePos.x),
          y: Math.round(activePos.y),
          z: Math.round(activePos.z),
        },
        radarBlips,
      });
    }
  }

  private findNearestInteractable(range: number): {
    kind: 'scan' | 'harvest';
    species?: SpeciesInfo;
    res?: ResourceEntity;
    pos: THREE.Vector3;
    dist: number;
  } | null {
    const playerPos = this.vehicleMode === 'rover' ? this.roverPos : this.astronautPos;
    let best: {
      kind: 'scan' | 'harvest';
      species?: SpeciesInfo;
      res?: ResourceEntity;
      pos: THREE.Vector3;
      dist: number;
    } | null = null;

    for (const r of this.resourceList) {
      if (r.collected) continue;
      const dist = r.mesh.position.distanceTo(playerPos);
      if (dist <= range && (!best || dist < best.dist)) {
        best = { kind: 'harvest', res: r, pos: r.mesh.position, dist };
      }
    }

    for (const f of this.faunaList) {
      const dist = f.mesh.position.distanceTo(playerPos);
      if (dist <= range + 3 && (!best || dist < best.dist)) {
        best = { kind: 'scan', species: f.species, pos: f.mesh.position, dist };
      }
    }

    for (const fl of this.floraList) {
      const dist = fl.mesh.position.distanceTo(playerPos);
      if (dist <= range && (!best || dist < best.dist)) {
        best = { kind: 'scan', species: fl.species, pos: fl.mesh.position, dist };
      }
    }

    return best;
  }

  public dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);

    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('resize', this.onResize);
    const canvas = this.renderer.domElement;
    canvas.removeEventListener('wheel', this.onWheel);
    canvas.removeEventListener('pointerdown', this.onPointerDown);
    window.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('pointerup', this.onPointerUp);
    window.removeEventListener('pointercancel', this.onPointerUp);
    canvas.removeEventListener('webglcontextlost', this.onContextLost);
    canvas.removeEventListener('webglcontextrestored', this.onContextRestored);

    this.clearProjectiles();
    for (const ld of this.lootDrops) {
      ld.mesh.parent?.remove(ld.mesh);
      ld.mesh.geometry.dispose();
      (ld.mesh.material as THREE.Material).dispose();
    }
    this.lootDrops = [];
    this.disposeGroupChildren(this.surfaceRoot);
    this.disposeGroupChildren(this.spaceRoot);
    this.disposeGroupChildren(this.remoteRoot);
    this.shadowTex.dispose();
    this.padTex.dispose();
    this.techTex.dispose();
    this.renderer.dispose();
    if (canvas.parentElement === this.container) {
      this.container.removeChild(canvas);
    }
  }
}
