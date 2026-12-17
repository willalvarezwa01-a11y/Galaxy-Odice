/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { GameHUD } from './components/GameHUD';
import { soundEngine } from './game/audio';
import { isMissionComplete } from './game/missions';
import { MISSIONS, PLANET_MAP, STRUCTURE_BLUEPRINTS, WEAPON_MAP } from './game/planetsData';
import { PlanetScreenMarker, SpaceEngine } from './game/SpaceEngine';
import { useMultiplayer } from './hooks/useMultiplayer';
import {
  EngineTelemetry,
  GameMode,
  HudLayoutConfig,
  NpcProfile,
  PlacedStructure,
  PlanetId,
  SaveState,
  SpeciesInfo,
  StructureType,
  UpgradesState,
  WeaponId,
} from './game/types';

const STORAGE_KEY = 'odisea_solar_save_v1';
const LAYOUT_STORAGE_KEY = 'odisea_layout_prefs_v1';

const DEFAULT_LAYOUT: HudLayoutConfig = {
  preset: 'standard',
  radarPosition: 'top_left',
  missionPosition: 'top_left',
  touchHandedness: 'right',
  hudScale: 'normal',
  showReticle: true,
  showControlHints: true,
};

function loadInitialLayout(): HudLayoutConfig {
  try {
    const raw = localStorage.getItem(LAYOUT_STORAGE_KEY);
    if (!raw) return DEFAULT_LAYOUT;
    const parsed = JSON.parse(raw) as Partial<HudLayoutConfig>;
    return {
      ...DEFAULT_LAYOUT,
      ...parsed,
    };
  } catch {
    return DEFAULT_LAYOUT;
  }
}

const DEFAULT_SAVE: SaveState = {
  currentPlanet: 'earth',
  mode: 'surface',
  resources: {
    titanium: 35,
    crystals: 20,
    bioData: 0,
  },
  visitedPlanets: ['earth'],
  scannedSpecies: [],
  structures: [],
  completedMissions: [],
  collectedNodesCount: 0,
  dronesDefeatedCount: 0,
  unlockedWeapons: ['plasma_rifle'],
  equippedWeapon: 'plasma_rifle',
  upgrades: {
    warpDriveLevel: 1,
    scannerRangeLevel: 1,
    jetpackLevel: 1,
    weaponLevel: 1,
  },
};

function loadInitialSave(): SaveState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_SAVE;
    const parsed = JSON.parse(raw) as Partial<SaveState>;
    const unlocked: WeaponId[] =
      Array.isArray(parsed.unlockedWeapons) && parsed.unlockedWeapons.length > 0
        ? parsed.unlockedWeapons
        : ['plasma_rifle'];
    const equipped: WeaponId =
      parsed.equippedWeapon && unlocked.includes(parsed.equippedWeapon)
        ? parsed.equippedWeapon
        : unlocked[0];
    return {
      ...DEFAULT_SAVE,
      ...parsed,
      resources: { ...DEFAULT_SAVE.resources, ...(parsed.resources || {}) },
      upgrades: { ...DEFAULT_SAVE.upgrades, ...(parsed.upgrades || {}) },
      visitedPlanets:
        Array.isArray(parsed.visitedPlanets) && parsed.visitedPlanets.length > 0
          ? parsed.visitedPlanets
          : ['earth'],
      scannedSpecies: Array.isArray(parsed.scannedSpecies) ? parsed.scannedSpecies : [],
      structures: Array.isArray(parsed.structures) ? parsed.structures : [],
      completedMissions: Array.isArray(parsed.completedMissions) ? parsed.completedMissions : [],
      dronesDefeatedCount: typeof parsed.dronesDefeatedCount === 'number' ? parsed.dronesDefeatedCount : 0,
      unlockedWeapons: unlocked,
      equippedWeapon: equipped,
    };
  } catch {
    return DEFAULT_SAVE;
  }
}

interface ToastItem {
  id: number;
  title: string;
  subtitle: string;
  tone: 'cyan' | 'amber' | 'emerald';
}

export default function App() {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<SpaceEngine | null>(null);

  const [saveState, setSaveState] = useState<SaveState>(loadInitialSave);
  const saveRef = useRef<SaveState>(saveState);
  saveRef.current = saveState;

  const [telemetry, setTelemetry] = useState<EngineTelemetry>(() => ({
    speed: 0,
    altitude: 0,
    shield: 100,
    vehicleMode: 'foot',
    cameraMode: 'third',
    isSwimming: false,
    gravity: PLANET_MAP[saveState.currentPlanet].gravity,
    nearestPlanetId: 'earth',
    nearestPlanetDist: 0,
    canLandPlanetId: null,
    prompt: null,
    buildValid: false,
    coords: { x: 0, y: 0, z: 11 },
    radarBlips: [],
  }));
  const [planetMarkers, setPlanetMarkers] = useState<PlanetScreenMarker[]>([]);
  const [activeBuildType, setActiveBuildType] = useState<StructureType | null>(null);
  const [activeNpc, setActiveNpc] = useState<NpcProfile | null>(null);
  const [muted, setMuted] = useState(false);
  const [touchEnabled, setTouchEnabled] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return (
      window.matchMedia('(pointer: coarse)').matches ||
      'ontouchstart' in window ||
      window.innerWidth < 900
    );
  });
  const [webglLost, setWebglLost] = useState(false);
  const [layoutConfig, setLayoutConfig] = useState<HudLayoutConfig>(loadInitialLayout);
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const toastIdRef = useRef(1);

  const pushToast = useCallback((title: string, subtitle: string, tone: 'cyan' | 'amber' | 'emerald') => {
    const id = toastIdRef.current++;
    setToasts((prev) => [...prev.slice(-2), { id, title, subtitle, tone }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4200);
  }, []);

  const handleRoomStructuresMerge = useCallback(
    (incoming: PlacedStructure[], builderName?: string) => {
      if (!incoming || incoming.length === 0) return;
      let addedCount = 0;
      setSaveState((prev) => {
        const existingIds = new Set(prev.structures.map((s) => s.id));
        const toAdd = incoming.filter((s) => !existingIds.has(s.id));
        if (toAdd.length === 0) return prev;
        addedCount = toAdd.length;
        return {
          ...prev,
          structures: [...prev.structures, ...toAdd],
        };
      });
      if (addedCount > 0 && builderName) {
        pushToast(
          `${builderName} construyó en la galaxia`,
          'Estructura sincronizada en tiempo real con el servidor',
          'cyan',
        );
      }
    },
    [pushToast],
  );

  const multiplayer = useMultiplayer({
    getInitialSnapshot: () =>
      engineRef.current?.getLocalNetworkSnapshot() ?? {
        mode: saveRef.current.mode,
        planetId: saveRef.current.currentPlanet,
        vehicleMode: 'foot',
        weapon: saveRef.current.equippedWeapon,
        x: 0,
        y: 4,
        z: 12,
        yaw: Math.PI,
        pitch: 0,
        speed: 0,
        isMoving: false,
      },
    getStructures: () => saveRef.current.structures,
    onRemotePlayersChange: (players) => {
      engineRef.current?.setRemotePlayers(players);
    },
    onRemoteShot: (shot) => {
      engineRef.current?.spawnRemoteProjectile(shot);
    },
    onRoomStructuresMerge: handleRoomStructuresMerge,
  });

  const sendShotRef = useRef(multiplayer.sendShot);
  sendShotRef.current = multiplayer.sendShot;
  const sendStructureRef = useRef(multiplayer.sendStructure);
  sendStructureRef.current = multiplayer.sendStructure;

  // Stream player movement/pose to multiplayer server at ~15 Hz
  useEffect(() => {
    if (multiplayer.status !== 'connected') return;
    const timer = window.setInterval(() => {
      const snap = engineRef.current?.getLocalNetworkSnapshot();
      if (snap) multiplayer.sendState(snap);
    }, 65);
    return () => clearInterval(timer);
  }, [multiplayer.status, multiplayer.sendState]);

  // Persist save state to localStorage
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(saveState));
    } catch {
      // ignore storage quota issues
    }
    engineRef.current?.syncState(
      saveState.scannedSpecies,
      saveState.structures,
      saveState.upgrades,
      saveState.equippedWeapon,
    );
  }, [saveState]);

  useEffect(() => {
    try {
      localStorage.setItem(LAYOUT_STORAGE_KEY, JSON.stringify(layoutConfig));
    } catch {
      // ignore storage quota issues
    }
  }, [layoutConfig]);

  // Evaluate mission completions whenever saveState changes
  useEffect(() => {
    const newlyCompleted = MISSIONS.filter(
      (m) => !saveState.completedMissions.includes(m.id) && isMissionComplete(m, saveState),
    );
    if (newlyCompleted.length > 0) {
      soundEngine.playMissionComplete();
      setSaveState((prev) => {
        let titanium = prev.resources.titanium;
        let crystals = prev.resources.crystals;
        let bioData = prev.resources.bioData;
        const doneIds = [...prev.completedMissions];
        for (const m of newlyCompleted) {
          if (!doneIds.includes(m.id)) {
            doneIds.push(m.id);
            titanium += m.reward.titanium;
            crystals += m.reward.crystals;
            bioData += m.reward.bioData;
          }
        }
        return {
          ...prev,
          completedMissions: doneIds,
          resources: { titanium, crystals, bioData },
        };
      });
      newlyCompleted.forEach((m) => {
        pushToast(
          `Misión completada: ${m.title}`,
          `+${m.reward.titanium} Titanio · +${m.reward.crystals} Cristales · +${m.reward.bioData} Bio-Datos`,
          'amber',
        );
      });
    }
  }, [saveState, pushToast]);

  // Passive resource income from built colony structures every 10 seconds
  useEffect(() => {
    const timer = window.setInterval(() => {
      setSaveState((prev) => {
        if (prev.structures.length === 0) return prev;
        let addTi = 0;
        let addCr = 0;
        let addBio = 0;
        for (const s of prev.structures) {
          if (s.type === 'solar_panel') addCr += 2;
          if (s.type === 'mineral_extractor') addTi += 3;
          if (s.type === 'bio_greenhouse') addBio += 2;
          if (s.type === 'comm_relay') {
            addCr += 1;
            addBio += 1;
          }
          if (s.type === 'shield_generator') addCr += 1;
          if (s.type === 'rover_garage') {
            addTi += 2;
            addCr += 2;
          }
          if (s.type === 'fusion_reactor') {
            addTi += 3;
            addCr += 5;
          }
          if (s.type === 'med_bay') addBio += 4;
        }
        if (addTi === 0 && addCr === 0 && addBio === 0) return prev;
        return {
          ...prev,
          resources: {
            titanium: prev.resources.titanium + addTi,
            crystals: prev.resources.crystals + addCr,
            bioData: prev.resources.bioData + addBio,
          },
        };
      });
    }, 10000);
    return () => clearInterval(timer);
  }, []);

  // Initialize Three.js SpaceEngine once
  useEffect(() => {
    const mount = canvasMountRef.current;
    if (!mount) return;
    const initial = saveRef.current;

    const engine = new SpaceEngine(
      mount,
      initial.currentPlanet,
      initial.mode,
      initial.structures,
      initial.scannedSpecies,
      initial.upgrades,
      initial.equippedWeapon,
      {
        onTelemetry: (t) => setTelemetry(t),
        onPlanetMarkers: (markers) => setPlanetMarkers(markers),
        onScanSpecies: (species: SpeciesInfo) => {
          const already = saveRef.current.scannedSpecies.includes(species.id);
          if (already) {
            pushToast(`${species.name} ya registrada`, `${PLANET_MAP[species.planetId].name} · +2 Bio-Datos`, 'cyan');
            setSaveState((prev) => ({
              ...prev,
              resources: { ...prev.resources, bioData: prev.resources.bioData + 2 },
            }));
          } else {
            pushToast(
              `Nueva especie descubierta: ${species.name}`,
              `${species.category === 'flora' ? 'Flora' : 'Fauna'} de ${PLANET_MAP[species.planetId].name} · +15 Bio-Datos`,
              'emerald',
            );
            setSaveState((prev) => ({
              ...prev,
              scannedSpecies: [...prev.scannedSpecies, species.id],
              resources: {
                ...prev.resources,
                bioData: prev.resources.bioData + 15,
                crystals: prev.resources.crystals + 5,
              },
            }));
          }
        },
        onCollectResource: (kind, amount) => {
          pushToast(
            kind === 'titanium' ? `+${amount} Titanio recolectado` : `+${amount} Cristales Solares`,
            'Material añadido a tu bodega de construcción',
            'cyan',
          );
          setSaveState((prev) => ({
            ...prev,
            collectedNodesCount: prev.collectedNodesCount + 1,
            resources: {
              ...prev.resources,
              titanium: prev.resources.titanium + (kind === 'titanium' ? amount : 0),
              crystals: prev.resources.crystals + (kind === 'crystals' ? amount : 0),
            },
          }));
        },
        onDroneDefeated: (inSpace, kind) => {
          setSaveState((prev) => ({
            ...prev,
            dronesDefeatedCount: prev.dronesDefeatedCount + 1,
          }));
          const title = inSpace
            ? 'Caza pirata neutralizado'
            : kind === 'pirate_npc'
              ? 'Mercenario pirata derrotado'
              : kind === 'golem'
                ? 'Coloso cristalino abatido'
                : kind === 'stalker'
                  ? 'Acechador alienígena eliminado'
                  : 'Dron centinela destruido';
          pushToast(title, 'Botín físico soltado + bonificación de recursos', 'amber');
        },
        onOpenNpcDialogue: (npc) => {
          setActiveNpc(npc);
        },
        onDiscoverRelic: (relicName) => {
          pushToast(
            `Reliquia analizada: ${relicName}`,
            'Monolito ancestral sincronizado · +12 Cristales · +10 Bio-Datos',
            'emerald',
          );
          setSaveState((prev) => ({
            ...prev,
            resources: {
              ...prev.resources,
              crystals: prev.resources.crystals + 12,
              bioData: prev.resources.bioData + 10,
            },
          }));
        },
        onPlaceStructure: (type, planetId, x, z, rotationY) => {
          const bp = STRUCTURE_BLUEPRINTS.find((b) => b.type === type);
          if (!bp) return false;
          const cur = saveRef.current.resources;
          if (cur.titanium < bp.cost.titanium || cur.crystals < bp.cost.crystals) {
            pushToast(
              'Recursos insuficientes',
              `Necesitas ${bp.cost.titanium} Titanio y ${bp.cost.crystals} Cristales`,
              'amber',
            );
            return false;
          }
          const newStructure = {
            id: `st_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            type,
            planetId,
            x,
            z,
            rotationY,
            builtAt: Date.now(),
          };
          setSaveState((prev) => ({
            ...prev,
            resources: {
              ...prev.resources,
              titanium: prev.resources.titanium - bp.cost.titanium,
              crystals: prev.resources.crystals - bp.cost.crystals,
            },
            structures: [...prev.structures, newStructure],
          }));
          sendStructureRef.current(newStructure);
          setActiveBuildType(null);
          pushToast(`Construido: ${bp.name}`, `Instalado en ${PLANET_MAP[planetId].name}`, 'emerald');
          return true;
        },
        onLocalShot: (shot) => {
          sendShotRef.current(shot);
        },
        onModeChanged: (mode: GameMode, planetId: PlanetId) => {
          setActiveBuildType(null);
          setActiveNpc(null);
          setSaveState((prev) => {
            const visited =
              mode === 'surface' && !prev.visitedPlanets.includes(planetId)
                ? [...prev.visitedPlanets, planetId]
                : prev.visitedPlanets;
            return {
              ...prev,
              mode,
              currentPlanet: planetId,
              visitedPlanets: visited,
            };
          });
          if (mode === 'surface') {
            pushToast(`Aterrizaje en ${PLANET_MAP[planetId].name}`, PLANET_MAP[planetId].subtitle, 'cyan');
          } else {
            pushToast('Órbita abierta alcanzada', 'Pilota libremente por todo el Sistema Solar', 'cyan');
          }
        },
        onWebGLContextError: (lost) => setWebglLost(lost),
      },
    );

    engineRef.current = engine;
    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, [pushToast]);

  const handleSelectBuildType = useCallback((type: StructureType | null) => {
    setActiveBuildType(type);
    engineRef.current?.setBuildMode(type);
  }, []);

  const handleNpcTrade = useCallback(
    (npc: NpcProfile) => {
      const offer = npc.tradeOffer;
      if (!offer) return;
      if (saveRef.current.resources.bioData < offer.costBio) return;
      soundEngine.playMissionComplete();
      setSaveState((prev) => ({
        ...prev,
        resources: {
          titanium: prev.resources.titanium + offer.rewardTitanium,
          crystals: prev.resources.crystals + offer.rewardCrystals,
          bioData: prev.resources.bioData - offer.costBio,
        },
      }));
      pushToast(
        'Intercambio completado',
        `+${offer.rewardTitanium} Titanio y +${offer.rewardCrystals} Cristales`,
        'emerald',
      );
    },
    [pushToast],
  );

  const handleBuyUpgrade = useCallback((key: keyof UpgradesState) => {
    setSaveState((prev) => {
      const lvl = prev.upgrades[key];
      if (lvl >= 3) return prev;
      const costBio =
        key === 'warpDriveLevel'
          ? lvl * 25
          : key === 'weaponLevel'
            ? lvl * 22
            : lvl * 20;
      const costCr =
        key === 'warpDriveLevel' || key === 'weaponLevel'
          ? lvl * 20
          : key === 'scannerRangeLevel'
            ? lvl * 15
            : lvl * 18;
      if (prev.resources.bioData < costBio || prev.resources.crystals < costCr) return prev;
      soundEngine.playMissionComplete();
      return {
        ...prev,
        resources: {
          ...prev.resources,
          bioData: prev.resources.bioData - costBio,
          crystals: prev.resources.crystals - costCr,
        },
        upgrades: {
          ...prev.upgrades,
          [key]: lvl + 1,
        },
      };
    });
  }, []);

  const handleCraftWeapon = useCallback(
    (id: WeaponId) => {
      const wp = WEAPON_MAP[id];
      if (!wp) return;
      const cur = saveRef.current;
      if (cur.unlockedWeapons.includes(id)) return;
      if (
        cur.resources.titanium < wp.cost.titanium ||
        cur.resources.crystals < wp.cost.crystals ||
        cur.resources.bioData < wp.cost.bioData
      ) {
        pushToast(
          'Materiales insuficientes',
          `Necesitas ${wp.cost.titanium} Ti, ${wp.cost.crystals} Cr y ${wp.cost.bioData} Bio`,
          'amber',
        );
        return;
      }
      soundEngine.playCraftWeapon();
      setSaveState((prev) => ({
        ...prev,
        resources: {
          titanium: prev.resources.titanium - wp.cost.titanium,
          crystals: prev.resources.crystals - wp.cost.crystals,
          bioData: prev.resources.bioData - wp.cost.bioData,
        },
        unlockedWeapons: [...prev.unlockedWeapons, id],
        equippedWeapon: id,
      }));
      pushToast(`Arma fabricada: ${wp.name}`, 'Equipada automáticamente en tu traje espacial', 'emerald');
    },
    [pushToast],
  );

  const handleEquipWeapon = useCallback(
    (id: WeaponId) => {
      if (!saveRef.current.unlockedWeapons.includes(id)) return;
      soundEngine.playEnterVehicle();
      setSaveState((prev) => ({
        ...prev,
        equippedWeapon: id,
      }));
      pushToast(`Arma equipada: ${WEAPON_MAP[id].name}`, 'Lista para combate táctico', 'cyan');
    },
    [pushToast],
  );

  const handleCycleWeapon = useCallback(() => {
    const unlocked = saveRef.current.unlockedWeapons;
    if (unlocked.length <= 1) return;
    const idx = unlocked.indexOf(saveRef.current.equippedWeapon);
    const next = unlocked[(idx + 1) % unlocked.length];
    handleEquipWeapon(next);
  }, [handleEquipWeapon]);

  const handleResetGame = useCallback(() => {
    localStorage.removeItem(STORAGE_KEY);
    setSaveState(DEFAULT_SAVE);
    setActiveBuildType(null);
    setActiveNpc(null);
    engineRef.current?.instantWarpToPlanet('earth');
    pushToast('Aventura reiniciada', 'Comienzas de nuevo en la Base Alfa de la Tierra', 'cyan');
  }, [pushToast]);

  const handleUpdateLayout = useCallback((patch: Partial<HudLayoutConfig>) => {
    setLayoutConfig((prev) => ({
      ...prev,
      ...patch,
      preset: patch.preset ?? 'custom',
    }));
  }, []);

  const handleResetLayout = useCallback(() => {
    setLayoutConfig(DEFAULT_LAYOUT);
    pushToast('Layout restablecido', 'Interfaz devuelta al modo Estándar', 'cyan');
  }, [pushToast]);

  return (
    <div className="relative h-dvh w-screen overflow-hidden bg-[#050811]">
      {/* Dedicated WebGL Mount Container */}
      <div ref={canvasMountRef} className="fixed inset-0 h-full w-full" />

      {webglLost && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#050811]/95 p-6 text-center">
          <div className="max-w-md rounded-xl border border-white/15 bg-[#0b1124] p-6">
            <h2 className="font-display text-xl font-bold text-white">Contexto 3D suspendido</h2>
            <p className="mt-2 text-sm text-slate-300">
              Tu navegador liberó temporalmente el contexto WebGL. Recarga la página para reanudar tu aventura espacial.
            </p>
          </div>
        </div>
      )}

      <GameHUD
        saveState={saveState}
        telemetry={telemetry}
        planetMarkers={planetMarkers}
        activeBuildType={activeBuildType}
        activeNpc={activeNpc}
        muted={muted}
        touchEnabled={touchEnabled}
        toasts={toasts}
        onToggleMute={() => {
          const next = !muted;
          setMuted(next);
          soundEngine.setMuted(next);
        }}
        onToggleTouch={() => setTouchEnabled((v) => !v)}
        onSelectBuildType={handleSelectBuildType}
        onRotateBuild={() => engineRef.current?.rotateBuildPreview()}
        onConfirmBuild={() => engineRef.current?.confirmBuildPlacement()}
        onTakeoff={() => engineRef.current?.triggerTakeoff()}
        onLand={(id) => engineRef.current?.triggerLanding(id)}
        onAutopilot={(id) => {
          engineRef.current?.engageAutopilot(id);
          pushToast(`Piloto automático hacia ${PLANET_MAP[id].name}`, 'Despegando y trazando ruta orbital', 'cyan');
        }}
        onWarpToPlanet={(id) => engineRef.current?.instantWarpToPlanet(id)}
        onPrimaryInteract={() => engineRef.current?.triggerPrimaryInteract()}
        onFire={() => engineRef.current?.fireWeapon()}
        onSetFiring={(active) => engineRef.current?.setVirtualFiring(active)}
        onDash={() => engineRef.current?.triggerDash()}
        onCycleWeapon={handleCycleWeapon}
        onCraftWeapon={handleCraftWeapon}
        onEquipWeapon={handleEquipWeapon}
        onToggleRover={() => engineRef.current?.toggleRover()}
        onToggleCameraMode={() => engineRef.current?.toggleCameraMode()}
        onCloseNpc={() => setActiveNpc(null)}
        onNpcTrade={handleNpcTrade}
        onJoystickMove={(x, y) => engineRef.current?.setVirtualJoystick(x, y)}
        onBoostOrJump={(active) => engineRef.current?.setVirtualBoostOrJump(active)}
        onPitchChange={(pitch) => engineRef.current?.setVirtualPitch(pitch)}
        onBuyUpgrade={handleBuyUpgrade}
        onResetGame={handleResetGame}
        layoutConfig={layoutConfig}
        onUpdateLayout={handleUpdateLayout}
        onResetLayout={handleResetLayout}
        mpEnabled={multiplayer.enabled}
        mpStatus={multiplayer.status}
        mpRoomCode={multiplayer.roomCode}
        mpPlayerName={multiplayer.playerName}
        mpCustomServerUrl={multiplayer.customServerUrl}
        mpResolvedWsUrl={multiplayer.resolvedWsUrl}
        mpRemotePlayers={multiplayer.remotePlayers}
        mpChatMessages={multiplayer.chatMessages}
        mpPublicRooms={multiplayer.publicRooms}
        mpError={multiplayer.errorMsg}
        onMpUpdateConnection={multiplayer.updateConnection}
        onMpSendChat={multiplayer.sendChat}
        onMpRefreshRooms={multiplayer.refreshPublicRooms}
      />
    </div>
  );
}
