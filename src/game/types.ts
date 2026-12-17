export type PlanetId =
  | 'mercury'
  | 'venus'
  | 'earth'
  | 'mars'
  | 'jupiter'
  | 'saturn'
  | 'uranus'
  | 'neptune';

export type GameMode = 'surface' | 'space';
export type SurfaceVehicleMode = 'foot' | 'rover';
export type CameraMode = 'third' | 'first';

export type WeaponId =
  | 'plasma_rifle'
  | 'scatter_blaster'
  | 'rail_sniper'
  | 'nova_launcher';

export interface WeaponBlueprint {
  id: WeaponId;
  name: string;
  shortName: string;
  description: string;
  damage: number;
  cooldown: number;
  speed: number;
  pellets: number;
  spread: number;
  knockback: number;
  aoeRadius: number;
  gravityScale: number;
  magSize: number;
  reloadTime: number;
  adsFov: number;
  adsSpreadMult: number;
  critMult: number;
  color: number;
  cost: {
    titanium: number;
    crystals: number;
    bioData: number;
  };
}

export type HostileKind = 'drone' | 'stalker' | 'golem' | 'pirate_npc';

export type SpeciesCategory = 'flora' | 'fauna';

export type FloraArchetype =
  | 'earth_tree'
  | 'earth_flower'
  | 'mercury_crystal'
  | 'mercury_cactus'
  | 'venus_mushroom'
  | 'venus_vine'
  | 'mars_fern'
  | 'mars_bulb'
  | 'jupiter_stormtree'
  | 'jupiter_coral'
  | 'saturn_palm'
  | 'saturn_bloom'
  | 'uranus_cypress'
  | 'uranus_lotus'
  | 'neptune_kelp'
  | 'neptune_anemone';

export type FaunaArchetype =
  | 'earth_deer'
  | 'earth_eagle'
  | 'mercury_beetle'
  | 'mercury_lizard'
  | 'venus_jelly'
  | 'venus_manta'
  | 'mars_tortoise'
  | 'mars_fox'
  | 'jupiter_whale'
  | 'jupiter_drake'
  | 'saturn_gazelle'
  | 'saturn_owl'
  | 'uranus_wolf'
  | 'uranus_butterfly'
  | 'neptune_ray'
  | 'neptune_sentinel';

export interface SpeciesInfo {
  id: string;
  planetId: PlanetId;
  name: string;
  category: SpeciesCategory;
  archetype: FloraArchetype | FaunaArchetype;
  description: string;
  biomeNote: string;
  primaryColor: number;
  accentColor: number;
  isFlying?: boolean;
  scale: number;
}

export interface NpcProfile {
  id: string;
  name: string;
  role: string;
  suitColor: number;
  visorColor: number;
  greeting: string;
  tip: string;
  tradeOffer?: {
    giveLabel: string;
    costBio: number;
    rewardTitanium: number;
    rewardCrystals: number;
  };
}

export interface PlanetConfig {
  id: PlanetId;
  name: string;
  subtitle: string;
  order: number;
  orbitRadius: number;
  orbitSpeed: number;
  initialAngle: number;
  spaceRadius: number;
  hasRings?: boolean;
  ringInner?: number;
  ringOuter?: number;
  ringTilt?: number;
  ringColor?: number;
  spaceColor: number;
  spaceSecondaryColor: number;
  atmosphereColor: number;
  skyColor: number;
  fogColor: number;
  fogDensity: number;
  groundColorA: number;
  groundColorB: number;
  rockColor: number;
  waterLevel?: number;
  waterColor?: number;
  gravity: number;
  terrainAmplitude: number;
  terrainFrequency: number;
  terrainSeed: number;
  description: string;
  temperature: string;
  sunColor: number;
  sunIntensity: number;
  ambientSky: number;
  ambientGround: number;
  flora: [SpeciesInfo, SpeciesInfo];
  fauna: [SpeciesInfo, SpeciesInfo];
}

export type StructureType =
  | 'solar_panel'
  | 'habitat_dome'
  | 'mineral_extractor'
  | 'bio_greenhouse'
  | 'defense_turret'
  | 'comm_relay'
  | 'warp_beacon'
  | 'shield_generator'
  | 'rover_garage'
  | 'fusion_reactor'
  | 'missile_battery'
  | 'med_bay';

export interface StructureBlueprint {
  type: StructureType;
  name: string;
  description: string;
  cost: {
    titanium: number;
    crystals: number;
  };
  passiveBonus: string;
  accentColor: number;
}

export interface PlacedStructure {
  id: string;
  type: StructureType;
  planetId: PlanetId;
  x: number;
  z: number;
  rotationY: number;
  builtAt: number;
}

export type MissionRequirementType =
  | 'scan_planet_flora'
  | 'scan_planet_fauna'
  | 'visit_planet'
  | 'build_structure'
  | 'build_on_planet'
  | 'collect_resources'
  | 'scan_total_species'
  | 'enter_space'
  | 'defeat_drones'
  | 'craft_weapon';

export interface MissionObjective {
  id: string;
  label: string;
  type: MissionRequirementType;
  planetId?: PlanetId;
  structureType?: StructureType;
  targetCount: number;
}

export interface MissionDefinition {
  id: string;
  order: number;
  title: string;
  description: string;
  planetId: PlanetId;
  objectives: MissionObjective[];
  reward: {
    titanium: number;
    crystals: number;
    bioData: number;
  };
}

export interface ResourcesState {
  titanium: number;
  crystals: number;
  bioData: number;
}

export interface UpgradesState {
  warpDriveLevel: number; // 1..3
  scannerRangeLevel: number; // 1..3
  jetpackLevel: number; // 1..3
  weaponLevel: number; // 1..3
}

export interface SaveState {
  currentPlanet: PlanetId;
  mode: GameMode;
  resources: ResourcesState;
  visitedPlanets: PlanetId[];
  scannedSpecies: string[];
  structures: PlacedStructure[];
  completedMissions: string[];
  collectedNodesCount: number;
  dronesDefeatedCount: number;
  unlockedWeapons: WeaponId[];
  equippedWeapon: WeaponId;
  upgrades: UpgradesState;
}

export interface HudPrompt {
  text: string;
  actionKey: string;
  kind: 'land' | 'takeoff' | 'scan' | 'harvest' | 'npc' | 'rover_enter' | 'relic' | 'crate' | 'info';
  targetId?: string;
}

export interface RadarBlip {
  dx: number; // normalized -1..1 relative to player facing
  dz: number; // normalized -1..1
  kind: 'ship' | 'rover' | 'npc' | 'drone' | 'pirate' | 'species' | 'structure' | 'relic' | 'player' | 'crate' | 'barrel' | 'waypoint';
}

export interface MapMarkerItem {
  x: number;
  z: number;
  kind: 'player' | 'ship' | 'rover' | 'npc' | 'hostile' | 'relic' | 'structure' | 'crate' | 'barrel';
  label?: string;
}

export type HudScalePreset = 'compact' | 'normal' | 'large';

export interface HudLayoutConfig {
  preset: 'standard' | 'left_handed' | 'minimal' | 'custom';
  radarPosition: 'top_left' | 'top_right' | 'hidden';
  missionPosition: 'top_left' | 'top_right' | 'hidden';
  touchHandedness: 'right' | 'left';
  hudScale: HudScalePreset;
  showReticle: boolean;
  showControlHints: boolean;
}

export interface EngineTelemetry {
  speed: number;
  altitude: number;
  shield: number;
  dashReady?: boolean;
  vehicleMode: SurfaceVehicleMode;
  cameraMode: CameraMode;
  isSwimming: boolean;
  gravity: number;
  nearestPlanetId: PlanetId | null;
  nearestPlanetDist: number;
  canLandPlanetId: PlanetId | null;
  prompt: HudPrompt | null;
  buildValid: boolean;
  coords: { x: number; y: number; z: number };
  radarBlips: RadarBlip[];
  ammo?: number;
  maxAmmo?: number;
  isReloading?: boolean;
  reloadProgress?: number;
  isAiming?: boolean;
  hitmarkerTone?: 'none' | 'normal' | 'crit' | 'kill';
  killStreak?: number;
  waypoint?: { x: number; z: number } | null;
  isDowned?: boolean;
  worldRadius?: number;
  mapMarkers?: MapMarkerItem[];
}

export type MultiplayerStatus = 'disconnected' | 'connecting' | 'connected' | 'error';

export interface RemotePlayerState {
  id: string;
  name: string;
  color: string;
  mode: GameMode;
  planetId: PlanetId;
  vehicleMode: SurfaceVehicleMode;
  weapon: WeaponId;
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
  speed: number;
  isMoving: boolean;
  updatedAt: number;
}

export interface ChatMessage {
  id: string;
  playerId: string;
  playerName: string;
  color: string;
  text: string;
  timestamp: number;
  system?: boolean;
}

export interface PublicRoomInfo {
  code: string;
  playersCount: number;
  structuresCount: number;
}

