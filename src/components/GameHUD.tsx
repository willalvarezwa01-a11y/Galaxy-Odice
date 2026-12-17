import React, { useEffect, useState } from 'react';
import {
  BookOpen,
  Car,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Crosshair,
  Download,
  Eye,
  Gamepad2,
  Globe,
  Hammer,
  Map as MapIcon,
  Maximize2,
  MessageSquare,
  Minimize2,
  Rocket,
  RotateCw,
  ScanSearch,
  Send,
  Shield,
  SlidersHorizontal,
  Smartphone,
  Sparkles,
  Target,
  Users,
  Volume2,
  VolumeX,
  WifiOff,
  Wind,
  Wrench,
  X,
} from 'lucide-react';
import { ALL_SPECIES, MISSIONS, PLANET_MAP, PLANETS, STRUCTURE_BLUEPRINTS, WEAPON_BLUEPRINTS, WEAPON_MAP } from '../game/planetsData';
import { getActiveMission, getObjectiveProgress } from '../game/missions';
import { PlanetScreenMarker } from '../game/SpaceEngine';
import {
  ChatMessage,
  EngineTelemetry,
  HudLayoutConfig,
  HudScalePreset,
  MultiplayerStatus,
  NpcProfile,
  PlanetId,
  PublicRoomInfo,
  RadarBlip,
  RemotePlayerState,
  SaveState,
  StructureType,
  UpgradesState,
  WeaponId,
} from '../game/types';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { TouchControls } from './TouchControls';

const APP_ICON_URL = '/src/assets/images/odisea_app_icon_1797456711860.jpg';
const GAME_LOGO_URL = '/src/assets/images/odisea_game_logo_1797456711205.jpg';

type ActiveModal = 'missions' | 'map' | 'encyclopedia' | 'upgrades' | 'armory' | 'layout' | 'multiplayer' | 'app_apk' | null;

interface ToastMessage {
  id: number;
  title: string;
  subtitle: string;
  tone: 'cyan' | 'amber' | 'emerald';
}

interface GameHUDProps {
  saveState: SaveState;
  telemetry: EngineTelemetry;
  planetMarkers: PlanetScreenMarker[];
  activeBuildType: StructureType | null;
  activeNpc: NpcProfile | null;
  muted: boolean;
  touchEnabled: boolean;
  toasts: ToastMessage[];
  onToggleMute: () => void;
  onToggleTouch: () => void;
  onSelectBuildType: (type: StructureType | null) => void;
  onRotateBuild: () => void;
  onConfirmBuild: () => void;
  onTakeoff: () => void;
  onLand: (planetId: PlanetId) => void;
  onAutopilot: (planetId: PlanetId) => void;
  onWarpToPlanet: (planetId: PlanetId) => void;
  onPrimaryInteract: () => void;
  onFire: () => void;
  onSetFiring: (active: boolean) => void;
  onDash: () => void;
  onCycleWeapon: () => void;
  onCraftWeapon: (id: WeaponId) => void;
  onEquipWeapon: (id: WeaponId) => void;
  onToggleRover: () => void;
  onToggleCameraMode: () => void;
  onCloseNpc: () => void;
  onNpcTrade: (npc: NpcProfile) => void;
  onJoystickMove: (x: number, y: number) => void;
  onBoostOrJump: (active: boolean) => void;
  onPitchChange: (pitch: number) => void;
  onBuyUpgrade: (key: keyof UpgradesState) => void;
  onResetGame: () => void;
  layoutConfig: HudLayoutConfig;
  onUpdateLayout: (patch: Partial<HudLayoutConfig>) => void;
  onResetLayout: () => void;
  mpEnabled: boolean;
  mpStatus: MultiplayerStatus;
  mpRoomCode: string;
  mpPlayerName: string;
  mpCustomServerUrl: string;
  mpResolvedWsUrl: string;
  mpRemotePlayers: RemotePlayerState[];
  mpChatMessages: ChatMessage[];
  mpPublicRooms: PublicRoomInfo[];
  mpError: string | null;
  onMpUpdateConnection: (next: {
    enabled?: boolean;
    name?: string;
    roomCode?: string;
    serverUrl?: string;
  }) => void;
  onMpSendChat: (text: string) => void;
  onMpRefreshRooms: () => void;
}

const BLIP_COLOR: Record<RadarBlip['kind'], string> = {
  ship: '#fbbf24',
  rover: '#38bdf8',
  npc: '#34d399',
  drone: '#f43f5e',
  pirate: '#fb7185',
  species: '#a3e635',
  structure: '#a78bfa',
  relic: '#e879f9',
  player: '#22d3ee',
  crate: '#f59e0b',
  barrel: '#ef4444',
  waypoint: '#fde047',
};

export const GameHUD: React.FC<GameHUDProps> = ({
  saveState,
  telemetry,
  planetMarkers,
  activeBuildType,
  activeNpc,
  muted,
  touchEnabled,
  toasts,
  onToggleMute,
  onToggleTouch,
  onSelectBuildType,
  onRotateBuild,
  onConfirmBuild,
  onTakeoff,
  onLand,
  onAutopilot,
  onWarpToPlanet,
  onPrimaryInteract,
  onFire,
  onSetFiring,
  onDash,
  onCycleWeapon,
  onCraftWeapon,
  onEquipWeapon,
  onToggleRover,
  onToggleCameraMode,
  onCloseNpc,
  onNpcTrade,
  onJoystickMove,
  onBoostOrJump,
  onPitchChange,
  onBuyUpgrade,
  onResetGame,
  layoutConfig,
  onUpdateLayout,
  onResetLayout,
  mpEnabled,
  mpStatus,
  mpRoomCode,
  mpPlayerName,
  mpCustomServerUrl,
  mpResolvedWsUrl,
  mpRemotePlayers,
  mpChatMessages,
  mpPublicRooms,
  mpError,
  onMpUpdateConnection,
  onMpSendChat,
  onMpRefreshRooms,
}) => {
  const [modal, setModal] = useState<ActiveModal>(null);
  const [dockCollapsed, setDockCollapsed] = useState(false);
  const [buildDrawerOpen, setBuildDrawerOpen] = useState(false);
  const [selectedEncyclopediaPlanet, setSelectedEncyclopediaPlanet] = useState<PlanetId>(saveState.currentPlanet);
  const [draftName, setDraftName] = useState(mpPlayerName);
  const [draftRoom, setDraftRoom] = useState(mpRoomCode);
  const [draftServerUrl, setDraftServerUrl] = useState(mpCustomServerUrl);
  const [chatInput, setChatInput] = useState('');
  const [copiedInvite, setCopiedInvite] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const isOnline = useOnlineStatus();

  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const toggleFullscreen = async () => {
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch {
      // ignore on browsers where fullscreen API is restricted
    }
  };

  useEffect(() => {
    setDraftName(mpPlayerName);
  }, [mpPlayerName]);
  useEffect(() => {
    setDraftRoom(mpRoomCode);
  }, [mpRoomCode]);
  useEffect(() => {
    setDraftServerUrl(mpCustomServerUrl);
  }, [mpCustomServerUrl]);

  const currentPlanet = PLANET_MAP[saveState.currentPlanet];
  const activeMission = getActiveMission(saveState);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) {
        if (e.code === 'Escape') {
          target.blur();
          setModal(null);
        }
        return;
      }
      if (e.code === 'Escape') {
        if (activeNpc) {
          onCloseNpc();
        } else if (modal) {
          setModal(null);
        }
        return;
      }
      if (e.code === 'KeyB' && saveState.mode === 'surface' && !modal && !activeNpc) {
        setBuildDrawerOpen((prev) => {
          const next = !prev;
          if (!next) onSelectBuildType(null);
          else if (!activeBuildType) onSelectBuildType('solar_panel');
          return next;
        });
      } else if (e.code === 'KeyH' && !modal && !activeNpc) {
        setDockCollapsed((prev) => !prev);
      } else if (
        (e.code === 'Digit1' || e.code === 'Digit2' || e.code === 'Digit3' || e.code === 'Digit4') &&
        !modal &&
        !activeNpc
      ) {
        const idx = Number(e.code.replace('Digit', '')) - 1;
        const bp = WEAPON_BLUEPRINTS[idx];
        if (bp && saveState.unlockedWeapons.includes(bp.id)) {
          onEquipWeapon(bp.id);
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [saveState.mode, saveState.unlockedWeapons, activeBuildType, onSelectBuildType, onEquipWeapon, modal, activeNpc, onCloseNpc]);

  useEffect(() => {
    if (saveState.mode === 'space') {
      setBuildDrawerOpen(false);
    }
  }, [saveState.mode]);

  const handleToggleBuildDrawer = () => {
    const next = !buildDrawerOpen;
    setBuildDrawerOpen(next);
    if (!next) {
      onSelectBuildType(null);
    } else if (!activeBuildType) {
      onSelectBuildType('solar_panel');
    }
  };

  const renderMiniRadar = () =>
    saveState.mode === 'surface' ? (
      <div
        title="Radar táctico: Amarillo=Nave, Azul=Rover, Verde=NPC, Rojo=Hostil, Morado=Reliquia"
        className={`relative shrink-0 overflow-hidden rounded-full border border-cyan-400/40 bg-[#060b18]/92 ${
          layoutConfig.hudScale === 'compact'
            ? 'h-14 w-14 sm:h-16 sm:w-16'
            : layoutConfig.hudScale === 'large'
              ? 'h-20 w-20 sm:h-24 sm:w-24'
              : 'h-16 w-16 sm:h-20 sm:w-20'
        }`}
      >
        <div className="absolute inset-2 rounded-full border border-cyan-400/15" />
        <div className="absolute top-1/2 left-0 right-0 h-px bg-cyan-400/15" />
        <div className="absolute top-0 bottom-0 left-1/2 w-px bg-cyan-400/15" />
        {telemetry.radarBlips.map((b, idx) => (
          <span
            key={`${b.kind}_${idx}`}
            style={{
              left: `${50 + b.dx * 42}%`,
              top: `${50 + b.dz * 42}%`,
              backgroundColor: BLIP_COLOR[b.kind],
            }}
            className="absolute h-1.5 w-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full"
          />
        ))}
        <span className="absolute top-1/2 left-1/2 h-2 w-2 -translate-x-1/2 -translate-y-1/2 rotate-45 border-t-2 border-l-2 border-white" />
      </div>
    ) : null;

  const renderMissionCards = () =>
    activeMission ? (
      <>
        <button
          type="button"
          onClick={() => setModal('missions')}
          className="flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-xl border border-amber-400/35 bg-[#080d1c]/90 px-3 py-2 text-left text-xs font-semibold text-amber-300 sm:hidden"
        >
          <Target className="h-4 w-4 shrink-0" />
          <span className="max-w-[95px] truncate">{activeMission.title}</span>
        </button>

        <button
          type="button"
          onClick={() => setModal('missions')}
          className={`hidden flex-col gap-1.5 rounded-lg border border-amber-400/25 bg-[#080d1c]/90 text-left transition-colors hover:border-amber-400/60 sm:flex ${
            layoutConfig.hudScale === 'compact'
              ? 'px-3 py-2'
              : layoutConfig.hudScale === 'large'
                ? 'px-5 py-3'
                : 'px-4 py-2.5'
          }`}
        >
          <div className="flex items-center justify-between gap-4">
            <span className="flex items-center gap-1.5 text-xs font-semibold text-amber-300">
              <Target className="h-3.5 w-3.5" />
              Misión activa: {activeMission.title}
            </span>
            <span className="text-[11px] text-slate-400">Ver todas</span>
          </div>
          <div className="flex flex-col gap-1">
            {activeMission.objectives.map((obj) => {
              const prog = getObjectiveProgress(obj, saveState);
              return (
                <div key={obj.id} className="flex items-center justify-between gap-4 text-xs">
                  <span className={prog.done ? 'text-emerald-400 line-through' : 'text-slate-200'}>
                    {obj.label}
                  </span>
                  <span className="font-mono-num text-[11px] text-slate-400">
                    {prog.current}/{prog.target}
                  </span>
                </div>
              );
            })}
          </div>
        </button>
      </>
    ) : null;

  return (
    <div
      className={`pointer-events-none fixed inset-0 z-10 flex flex-col justify-between px-2.5 pt-safe pb-safe ${
        layoutConfig.hudScale === 'compact'
          ? 'sm:p-2.5'
          : layoutConfig.hudScale === 'large'
            ? 'sm:p-5'
            : 'sm:p-4'
      }`}
    >
      {/* Subtle Tactical Aiming Reticle */}
      {!modal && !activeNpc && !activeBuildType && layoutConfig.showReticle && (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed top-1/2 left-1/2 z-0 -translate-x-1/2 -translate-y-1/2"
        >
          <div className="relative h-6 w-6 opacity-55">
            <span className="absolute top-0 left-1/2 h-1.5 w-0.5 -translate-x-1/2 bg-cyan-300" />
            <span className="absolute bottom-0 left-1/2 h-1.5 w-0.5 -translate-x-1/2 bg-cyan-300" />
            <span className="absolute top-1/2 left-0 h-0.5 w-1.5 -translate-y-1/2 bg-cyan-300" />
            <span className="absolute top-1/2 right-0 h-0.5 w-1.5 -translate-y-1/2 bg-cyan-300" />
            <span className="absolute top-1/2 left-1/2 h-1 w-1 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white" />
          </div>
        </div>
      )}

      {/* Space Mode 3D Planet Target Markers */}
      {saveState.mode === 'space' &&
        planetMarkers.map(
          (m) =>
            m.visible && (
              <button
                key={m.id}
                type="button"
                onClick={() => onAutopilot(m.id)}
                style={{
                  transform: `translate(${Math.round(m.x)}px, ${Math.round(m.y)}px) translate(-50%, -100%)`,
                }}
                className="pointer-events-auto absolute top-0 left-0 flex min-h-[36px] items-center gap-1.5 border border-white/25 bg-[#070b18]/90 px-2.5 py-1 text-left transition-colors hover:border-sky-400 hover:bg-[#0d162f]"
              >
                <span
                  className="inline-block h-2.5 w-2.5 shrink-0"
                  style={{ backgroundColor: m.color }}
                />
                <span className="text-xs font-semibold text-white whitespace-nowrap">{m.name}</span>
                <span className="font-mono-num text-[11px] text-slate-300 whitespace-nowrap">
                  {m.dist} ua
                </span>
              </button>
            ),
        )}

      {/* TOP BAR: Responsive Mobile & Desktop Header */}
      <header className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
        {/* Top-Left: Current World, Shield, Radar & Active Mission */}
        <div className="pointer-events-auto flex items-start justify-between gap-2 sm:flex-col sm:items-start">
          <div className="flex items-center gap-2.5">
            {/* Compact Planetary Mini-Radar (Left Slot) */}
            {layoutConfig.radarPosition === 'top_left' && renderMiniRadar()}

            <div className="flex min-w-0 items-center gap-2.5 rounded-xl border border-white/15 bg-[#080d1c]/90 px-3 py-2 sm:rounded-lg sm:px-4 sm:py-2.5">
              <img
                src={APP_ICON_URL}
                alt="Odisea Solar 3D"
                referrerPolicy="no-referrer"
                className="h-9 w-9 shrink-0 rounded-lg border border-cyan-400/35 object-cover"
              />
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <h1 className="font-display truncate text-sm font-bold tracking-tight text-white sm:text-base">
                    {saveState.mode === 'space' ? 'Espacio Abierto' : currentPlanet.name}
                  </h1>
                  <span className="hidden text-xs text-slate-400 sm:inline">·</span>
                  <span className="hidden truncate text-xs text-slate-300 sm:inline">
                    {saveState.mode === 'space'
                      ? telemetry.nearestPlanetId
                        ? `Cerca de ${PLANET_MAP[telemetry.nearestPlanetId].name}`
                        : 'Navegación libre'
                      : telemetry.vehicleMode === 'rover'
                        ? `Rover ${telemetry.speed} km/h`
                        : currentPlanet.subtitle}
                  </span>
                </div>

                <div className="mt-0.5 flex flex-wrap items-center gap-2 font-mono-num text-[11px] text-slate-400 sm:gap-2.5 sm:text-xs">
                  <div className="flex items-center gap-1 text-cyan-300">
                    <Shield className="h-3 w-3" />
                    <div className="h-1.5 w-12 overflow-hidden rounded-full bg-slate-800 sm:w-16">
                      <div
                        className={`h-full transition-all ${
                          telemetry.shield > 40 ? 'bg-cyan-400' : 'bg-rose-500'
                        }`}
                        style={{ width: `${Math.max(0, Math.min(100, telemetry.shield))}%` }}
                      />
                    </div>
                    <span>{telemetry.shield}%</span>
                  </div>
                  <span>·</span>
                  <span>
                    {saveState.mode === 'space'
                      ? `${telemetry.speed} km/h`
                      : telemetry.isSwimming
                        ? 'Nadando'
                        : `${currentPlanet.gravity}g`}
                  </span>
                  {saveState.mode === 'surface' && telemetry.isSwimming && (
                    <>
                      <span>·</span>
                      <span>{currentPlanet.gravity}g</span>
                    </>
                  )}
                  <span className="hidden sm:inline">·</span>
                  <span className="hidden sm:inline">
                    Esp {saveState.scannedSpecies.length}/{ALL_SPECIES.length}
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Active Mission Card (Left Slot) */}
          {layoutConfig.missionPosition === 'top_left' && renderMissionCards()}
        </div>

        {/* Top-Right: Resources + Touch-Friendly Menu Buttons + Optional Right Radar/Mission */}
        <div className="pointer-events-auto flex flex-col items-end gap-2">
          <div className="flex flex-wrap items-center justify-between gap-1.5 sm:justify-end sm:gap-2">
          <div className="flex items-center gap-2.5 rounded-xl border border-white/15 bg-[#080d1c]/90 px-3 py-2 text-xs sm:gap-4 sm:rounded-lg sm:px-3.5">
            <div className="flex items-center gap-1">
              <span className="text-slate-400">Ti</span>
              <span className="font-mono-num font-semibold text-slate-100">{saveState.resources.titanium}</span>
            </div>
            <span className="text-slate-600">/</span>
            <div className="flex items-center gap-1">
              <span className="text-slate-400">Cr</span>
              <span className="font-mono-num font-semibold text-sky-300">{saveState.resources.crystals}</span>
            </div>
            <span className="text-slate-600">/</span>
            <div className="flex items-center gap-1">
              <span className="text-slate-400">Bio</span>
              <span className="font-mono-num font-semibold text-emerald-300">{saveState.resources.bioData}</span>
            </div>
          </div>

          <div className="flex items-center gap-1 rounded-xl border border-white/15 bg-[#080d1c]/90 p-1 sm:rounded-lg">
            <button
              type="button"
              onClick={() => setModal(modal === 'map' ? null : 'map')}
              aria-label="Mapa Solar"
              className="flex min-h-[40px] min-w-[40px] items-center justify-center gap-1.5 rounded-lg px-2 py-1.5 text-xs font-medium text-slate-200 transition-colors hover:bg-white/10 sm:min-h-[34px] sm:px-2.5 whitespace-nowrap"
            >
              <MapIcon className="h-4 w-4 text-sky-400" />
              <span className="hidden md:inline">Mapa Solar</span>
            </button>
            <button
              type="button"
              onClick={() => setModal(modal === 'missions' ? null : 'missions')}
              aria-label="Misiones"
              className="flex min-h-[40px] min-w-[40px] items-center justify-center gap-1.5 rounded-lg px-2 py-1.5 text-xs font-medium text-slate-200 transition-colors hover:bg-white/10 sm:min-h-[34px] sm:px-2.5 whitespace-nowrap"
            >
              <Target className="h-4 w-4 text-amber-400" />
              <span className="hidden md:inline">Misiones</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setSelectedEncyclopediaPlanet(saveState.currentPlanet);
                setModal(modal === 'encyclopedia' ? null : 'encyclopedia');
              }}
              aria-label="Flora y Fauna"
              className="flex min-h-[40px] min-w-[40px] items-center justify-center gap-1.5 rounded-lg px-2 py-1.5 text-xs font-medium text-slate-200 transition-colors hover:bg-white/10 sm:min-h-[34px] sm:px-2.5 whitespace-nowrap"
            >
              <BookOpen className="h-4 w-4 text-emerald-400" />
              <span className="hidden md:inline">Flora y Fauna</span>
            </button>
            <button
              type="button"
              onClick={() => setModal(modal === 'armory' ? null : 'armory')}
              aria-label="Armería"
              className="flex min-h-[40px] min-w-[40px] items-center justify-center gap-1.5 rounded-lg px-2 py-1.5 text-xs font-medium text-slate-200 transition-colors hover:bg-white/10 sm:min-h-[34px] sm:px-2.5 whitespace-nowrap"
            >
              <Crosshair className="h-4 w-4 text-rose-400" />
              <span className="hidden md:inline">Armería</span>
            </button>
            <button
              type="button"
              onClick={() => setModal(modal === 'upgrades' ? null : 'upgrades')}
              aria-label="Mejoras"
              className="flex min-h-[40px] min-w-[40px] items-center justify-center gap-1.5 rounded-lg px-2 py-1.5 text-xs font-medium text-slate-200 transition-colors hover:bg-white/10 sm:min-h-[34px] sm:px-2.5 whitespace-nowrap"
            >
              <Wrench className="h-4 w-4 text-violet-400" />
              <span className="hidden md:inline">Mejoras</span>
            </button>
            <button
              type="button"
              onClick={() => {
                onMpRefreshRooms();
                setModal(modal === 'multiplayer' ? null : 'multiplayer');
              }}
              title="Multijugador Online y Chat Galáctico"
              aria-label="Multijugador Online"
              className={`flex min-h-[40px] min-w-[40px] items-center justify-center gap-1.5 rounded-lg px-2 py-1.5 text-xs font-medium transition-colors sm:min-h-[34px] sm:px-2.5 whitespace-nowrap ${
                modal === 'multiplayer'
                  ? 'bg-emerald-500/25 text-emerald-200'
                  : mpStatus === 'connected'
                    ? 'bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/25'
                    : 'text-slate-200 hover:bg-white/10'
              }`}
            >
              <Users className="h-4 w-4 text-emerald-400" />
              <span className="hidden md:inline">Online</span>
              <span className="font-mono-num rounded bg-black/40 px-1.5 py-0.5 text-[10px]">
                {mpStatus === 'connected' ? 1 + mpRemotePlayers.length : 'Off'}
              </span>
            </button>
            <button
              type="button"
              onClick={() => setModal(modal === 'layout' ? null : 'layout')}
              title="Personalizar Layout y Controles"
              aria-label="Personalizar Layout"
              className={`flex min-h-[40px] min-w-[40px] items-center justify-center gap-1.5 rounded-lg px-2 py-1.5 text-xs font-medium transition-colors sm:min-h-[34px] sm:px-2.5 whitespace-nowrap ${
                modal === 'layout' ? 'bg-cyan-500/25 text-cyan-200' : 'text-slate-200 hover:bg-white/10'
              }`}
            >
              <SlidersHorizontal className="h-4 w-4 text-cyan-400" />
              <span className="hidden md:inline">Layout</span>
            </button>
            <button
              type="button"
              onClick={() => setModal(modal === 'app_apk' ? null : 'app_apk')}
              title="Logo, App Instalable y APK Android"
              aria-label="APK y App"
              className={`flex min-h-[40px] min-w-[40px] items-center justify-center gap-1.5 rounded-lg px-2 py-1.5 text-xs font-medium transition-colors sm:min-h-[34px] sm:px-2.5 whitespace-nowrap ${
                isInstallable
                  ? 'bg-emerald-500/20 text-emerald-300 hover:bg-emerald-500/30'
                  : 'text-slate-200 hover:bg-white/10'
              }`}
            >
              <Smartphone className="h-4 w-4 text-cyan-300" />
              <span className="hidden md:inline">APK</span>
            </button>
            <button
              type="button"
              onClick={onToggleTouch}
              title={touchEnabled ? 'Ocultar controles táctiles' : 'Mostrar controles táctiles'}
              aria-label="Controles táctiles"
              className={`flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg px-2 transition-colors sm:min-h-[34px] ${
                touchEnabled ? 'bg-sky-500/25 text-sky-300' : 'text-slate-300 hover:bg-white/10'
              }`}
            >
              <Gamepad2 className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={toggleFullscreen}
              title={isFullscreen ? 'Salir de pantalla completa' : 'Pantalla completa'}
              aria-label="Pantalla completa"
              className={`flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg px-2 transition-colors sm:min-h-[34px] ${
                isFullscreen ? 'bg-cyan-500/25 text-cyan-200' : 'text-slate-300 hover:bg-white/10'
              }`}
            >
              {isFullscreen ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
            </button>
            <button
              type="button"
              onClick={onToggleMute}
              title={muted ? 'Activar sonido' : 'Silenciar'}
              aria-label="Sonido"
              className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg px-2 text-slate-300 transition-colors hover:bg-white/10 sm:min-h-[34px]"
            >
              {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
            </button>
          </div>
          </div>

          {(layoutConfig.radarPosition === 'top_right' || layoutConfig.missionPosition === 'top_right') && (
            <div className="flex items-start justify-end gap-2">
              {layoutConfig.missionPosition === 'top_right' && renderMissionCards()}
              {layoutConfig.radarPosition === 'top_right' && renderMiniRadar()}
            </div>
          )}
        </div>
      </header>

      {/* OFFLINE STATUS BANNER */}
      {!isOnline && (
        <div className="pointer-events-none fixed top-16 left-1/2 z-30 flex -translate-x-1/2 items-center gap-2 rounded-lg border border-amber-400/40 bg-[#080d1c]/95 px-3 py-1.5 text-xs font-medium text-amber-200">
          <WifiOff className="h-3.5 w-3.5 text-amber-400" />
          <span>Modo sin conexión activo · Recursos en caché</span>
        </div>
      )}

      {/* TOAST NOTIFICATIONS (top-center) */}
      {toasts.length > 0 && (
        <div className="pointer-events-none fixed top-28 left-1/2 z-30 flex w-[90vw] max-w-sm -translate-x-1/2 flex-col items-center gap-1.5 sm:top-20">
          {toasts.map((t) => (
            <div
              key={t.id}
              className={`w-full rounded-xl border bg-[#080d1c]/95 px-4 py-2 text-center ${
                t.tone === 'emerald'
                  ? 'border-emerald-400/50 text-emerald-200'
                  : t.tone === 'amber'
                    ? 'border-amber-400/50 text-amber-200'
                    : 'border-sky-400/50 text-sky-200'
              }`}
            >
              <div className="text-xs font-bold">{t.title}</div>
              <div className="text-[11px] text-slate-300">{t.subtitle}</div>
            </div>
          ))}
        </div>
      )}

      {/* VIRTUAL TOUCH JOYSTICK & THUMB CONTROLS */}
      {touchEnabled && !modal && !activeNpc && (
        <TouchControls
          mode={saveState.mode}
          telemetry={telemetry}
          activeBuildType={activeBuildType}
          equippedWeapon={saveState.equippedWeapon}
          unlockedWeapons={saveState.unlockedWeapons}
          layoutConfig={layoutConfig}
          onJoystickMove={onJoystickMove}
          onBoostOrJump={onBoostOrJump}
          onPitchChange={onPitchChange}
          onPrimaryInteract={onPrimaryInteract}
          onFire={onFire}
          onSetFiring={onSetFiring}
          onDash={onDash}
          onCycleWeapon={onCycleWeapon}
          onToggleRover={onToggleRover}
          onToggleCameraMode={onToggleCameraMode}
          onRotateBuild={onRotateBuild}
          onConfirmBuild={onConfirmBuild}
          onLand={onLand}
        />
      )}

      {/* CENTER-BOTTOM CONTEXTUAL PROMPT + COLLAPSIBLE CONTROL DOCK */}
      <div className="flex flex-col items-center gap-2">
        {/* Contextual Interactive Prompt */}
        {telemetry.prompt && !activeBuildType && !activeNpc && (
          <button
            type="button"
            onClick={() => {
              if (telemetry.prompt?.kind === 'land' && telemetry.prompt.targetId) {
                onLand(telemetry.prompt.targetId as PlanetId);
              } else if (telemetry.prompt?.kind === 'takeoff') {
                onTakeoff();
              } else if (telemetry.prompt?.kind === 'rover_enter') {
                onToggleRover();
              } else {
                onPrimaryInteract();
              }
            }}
            className="pointer-events-auto flex min-h-[44px] items-center gap-2 rounded-xl border border-sky-400/50 bg-[#080d1c]/92 px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-sky-950/90 sm:text-sm"
          >
            <span className="rounded bg-sky-500 px-2 py-0.5 font-mono-num text-xs font-bold text-slate-950">
              {telemetry.prompt.actionKey}
            </span>
            <span>{telemetry.prompt.text}</span>
          </button>
        )}

        {/* Build Mode Confirmation Strip */}
        {saveState.mode === 'surface' && activeBuildType && (
          <div className="pointer-events-auto flex max-w-[95vw] flex-wrap items-center justify-center gap-2 rounded-xl border border-cyan-400/40 bg-[#080d1c]/95 px-3 py-2 text-xs">
            <span className="font-semibold text-cyan-300">
              {STRUCTURE_BLUEPRINTS.find((b) => b.type === activeBuildType)?.name}
            </span>
            <span className={telemetry.buildValid ? 'text-emerald-400' : 'text-rose-400'}>
              {telemetry.buildValid ? 'Zona válida' : 'Zona bloqueada'}
            </span>
            <button
              type="button"
              onClick={onRotateBuild}
              className="flex min-h-[36px] items-center gap-1 rounded-lg bg-white/10 px-2.5 py-1 text-slate-200 hover:bg-white/20"
            >
              <RotateCw className="h-3.5 w-3.5" />
              Rotar
            </button>
            <button
              type="button"
              onClick={onConfirmBuild}
              disabled={!telemetry.buildValid}
              className="flex min-h-[36px] items-center gap-1 rounded-lg bg-cyan-500 px-3 py-1 font-semibold text-slate-950 disabled:opacity-40"
            >
              <Check className="h-3.5 w-3.5" />
              Construir
            </button>
            <button
              type="button"
              onClick={() => {
                onSelectBuildType(null);
                setBuildDrawerOpen(false);
              }}
              className="min-h-[36px] rounded-lg bg-white/10 px-2.5 py-1 text-slate-300 hover:bg-white/20"
            >
              Cancelar
            </button>
          </div>
        )}

        {/* Collapse / Expand Toggle */}
        <button
          type="button"
          onClick={() => setDockCollapsed((v) => !v)}
          className="pointer-events-auto flex items-center gap-1.5 rounded-t-lg border border-b-0 border-white/15 bg-[#080d1c]/90 px-3 py-1 text-[11px] font-medium text-slate-300 hover:text-white"
        >
          {dockCollapsed ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
          {dockCollapsed ? 'Mostrar barra' : 'Ocultar barra'}
        </button>

        {/* Unified Bottom Dock */}
        {!dockCollapsed && (
          <div className="pointer-events-auto flex w-full max-w-[min(1040px,96vw)] flex-col gap-2 rounded-xl border border-white/15 bg-[#080d1c]/92 p-2 sm:rounded-lg sm:p-2.5">
            {/* Build Blueprints Palette (12 structures) */}
            {saveState.mode === 'surface' && buildDrawerOpen && (
              <div className="flex max-h-48 gap-2 overflow-x-auto overflow-y-auto border-b border-white/10 pb-2 sm:grid sm:max-h-56 sm:grid-cols-4 lg:grid-cols-6">
                {STRUCTURE_BLUEPRINTS.map((bp) => {
                  const selected = activeBuildType === bp.type;
                  const affordable =
                    saveState.resources.titanium >= bp.cost.titanium &&
                    saveState.resources.crystals >= bp.cost.crystals;
                  return (
                    <button
                      key={bp.type}
                      type="button"
                      onClick={() => onSelectBuildType(selected ? null : bp.type)}
                      className={`flex min-w-[140px] shrink-0 flex-col items-start gap-1 rounded-lg border p-2.5 text-left transition-colors sm:min-w-0 ${
                        selected
                          ? 'border-cyan-400 bg-cyan-500/15'
                          : 'border-white/10 bg-white/5 hover:bg-white/10'
                      }`}
                    >
                      <span className="text-xs font-semibold text-white">{bp.name}</span>
                      <span className="text-[11px] text-slate-400">{bp.passiveBonus}</span>
                      <span
                        className={`font-mono-num text-[11px] ${
                          affordable ? 'text-sky-300' : 'text-rose-400'
                        }`}
                      >
                        {bp.cost.titanium} Ti · {bp.cost.crystals} Cr
                      </span>
                    </button>
                  );
                })}
              </div>
            )}

            {/* Main Action Row */}
            <div className="flex items-center justify-between gap-2 overflow-x-auto">
              {saveState.mode === 'surface' ? (
                <>
                  <div className="flex items-center gap-1.5 sm:gap-2">
                    <button
                      type="button"
                      onClick={onPrimaryInteract}
                      className="flex min-h-[42px] items-center gap-1.5 rounded-lg bg-sky-500 px-3 py-2 text-xs font-semibold text-slate-950 transition-colors hover:bg-sky-400 whitespace-nowrap"
                    >
                      <ScanSearch className="h-3.5 w-3.5" />
                      Escanear
                    </button>
                    <button
                      type="button"
                      onPointerDown={() => onSetFiring(true)}
                      onPointerUp={() => onSetFiring(false)}
                      onPointerLeave={() => onSetFiring(false)}
                      onPointerCancel={() => onSetFiring(false)}
                      className="flex min-h-[42px] items-center gap-1.5 rounded-lg bg-rose-500 px-3 py-2 text-xs font-semibold text-white transition-colors hover:bg-rose-400 whitespace-nowrap"
                    >
                      <Crosshair className="h-3.5 w-3.5" />
                      Disparar
                    </button>
                    <button
                      type="button"
                      onClick={onDash}
                      disabled={telemetry.dashReady === false}
                      title="Esquiva táctica con invulnerabilidad breve (K / Shift)"
                      className={`flex min-h-[42px] items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                        telemetry.dashReady === false
                          ? 'border-white/10 bg-white/5 text-slate-500'
                          : 'border-cyan-400/45 bg-cyan-500/15 text-cyan-200 hover:bg-cyan-500/25'
                      }`}
                    >
                      <Wind className="h-3.5 w-3.5" />
                      Esquivar
                    </button>
                    <button
                      type="button"
                      onClick={onToggleCameraMode}
                      className={`flex min-h-[42px] items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                        telemetry.cameraMode === 'first'
                          ? 'bg-cyan-400 text-slate-950'
                          : 'border border-white/15 bg-white/5 text-slate-100 hover:bg-white/10'
                      }`}
                    >
                      <Eye className="h-3.5 w-3.5" />
                      {telemetry.cameraMode === 'first' ? '1ª Persona' : '3ª Persona'}
                    </button>
                    <button
                      type="button"
                      onClick={onToggleRover}
                      className={`flex min-h-[42px] items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                        telemetry.vehicleMode === 'rover'
                          ? 'bg-amber-400 text-slate-950'
                          : 'border border-white/15 bg-white/5 text-slate-100 hover:bg-white/10'
                      }`}
                    >
                      <Car className="h-3.5 w-3.5" />
                      {telemetry.vehicleMode === 'rover' ? 'Bajar Rover' : 'Rover'}
                    </button>
                    <button
                      type="button"
                      onClick={handleToggleBuildDrawer}
                      className={`flex min-h-[42px] items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                        buildDrawerOpen
                          ? 'bg-cyan-400 text-slate-950'
                          : 'border border-white/15 bg-white/5 text-slate-100 hover:bg-white/10'
                      }`}
                    >
                      <Hammer className="h-3.5 w-3.5" />
                      Construir
                    </button>
                    <button
                      type="button"
                      onClick={() => setModal('armory')}
                      className="flex min-h-[42px] items-center gap-1.5 rounded-lg border border-rose-400/35 bg-rose-500/15 px-3 py-2 text-xs font-semibold text-rose-200 transition-colors hover:bg-rose-500/25 whitespace-nowrap"
                    >
                      <Crosshair className="h-3.5 w-3.5" />
                      {WEAPON_MAP[saveState.equippedWeapon].shortName}
                    </button>
                    <button
                      type="button"
                      onClick={onTakeoff}
                      className="flex min-h-[42px] items-center gap-1.5 rounded-lg border border-amber-400/40 bg-amber-500/15 px-3 py-2 text-xs font-semibold text-amber-200 transition-colors hover:bg-amber-500/25 whitespace-nowrap"
                    >
                      <Rocket className="h-3.5 w-3.5" />
                      Despegar
                    </button>
                  </div>

                  {!touchEnabled && layoutConfig.showControlHints && (
                    <div className="hidden text-[11px] text-slate-400 xl:block">
                      WASD mover · Espacio jetpack/nadar · K esquivar · C cámara · J disparar · V rover · E escanear
                    </div>
                  )}
                </>
              ) : (
                <>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setModal('map')}
                      className="flex min-h-[42px] items-center gap-1.5 rounded-lg bg-sky-500 px-3 py-2 text-xs font-semibold text-slate-950 transition-colors hover:bg-sky-400 whitespace-nowrap"
                    >
                      <MapIcon className="h-3.5 w-3.5" />
                      Elegir Planeta
                    </button>
                    <button
                      type="button"
                      onPointerDown={() => onSetFiring(true)}
                      onPointerUp={() => onSetFiring(false)}
                      onPointerLeave={() => onSetFiring(false)}
                      onPointerCancel={() => onSetFiring(false)}
                      className="flex min-h-[42px] items-center gap-1.5 rounded-lg bg-rose-500 px-3 py-2 text-xs font-semibold text-white transition-colors hover:bg-rose-400 whitespace-nowrap"
                    >
                      <Crosshair className="h-3.5 w-3.5" />
                      Disparar
                    </button>
                    {telemetry.canLandPlanetId && (
                      <button
                        type="button"
                        onClick={() => onLand(telemetry.canLandPlanetId!)}
                        className="flex min-h-[42px] items-center gap-1.5 rounded-lg bg-emerald-500 px-3 py-2 text-xs font-semibold text-slate-950 transition-colors hover:bg-emerald-400 whitespace-nowrap"
                      >
                        <Rocket className="h-3.5 w-3.5" />
                        Aterrizar en {PLANET_MAP[telemetry.canLandPlanetId].name}
                      </button>
                    )}
                  </div>

                  {!touchEnabled && layoutConfig.showControlHints && (
                    <div className="hidden text-[11px] text-slate-400 lg:block">
                      W/S acelerar · A/D girar · Espacio Turbo · J disparar · Toca un planeta para piloto automático
                    </div>
                  )}
                </>
              )}
            </div>
          </div>
        )}
      </div>

      {/* ============================================================ */}
      {/* NPC DIALOGUE MODAL (Colonists & Trade)                        */}
      {/* ============================================================ */}
      {activeNpc && (
        <div className="pointer-events-auto fixed inset-0 z-40 flex items-end justify-center bg-black/70 p-0 sm:items-center sm:p-4">
          <div className="flex w-full max-w-lg flex-col gap-4 rounded-t-3xl border border-emerald-400/35 bg-[#090f20] p-5 pb-safe sm:rounded-xl sm:p-6">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div
                  className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-white/25"
                  style={{
                    backgroundColor: `#${activeNpc.suitColor.toString(16).padStart(6, '0')}33`,
                  }}
                >
                  <MessageSquare className="h-5 w-5 text-emerald-300" />
                </div>
                <div>
                  <h2 className="font-display text-base font-bold text-white sm:text-lg">
                    {activeNpc.name}
                  </h2>
                  <p className="text-xs font-medium text-emerald-300">{activeNpc.role}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={onCloseNpc}
                className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg text-slate-400 hover:bg-white/10 hover:text-white"
                aria-label="Cerrar diálogo"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <p className="rounded-xl border border-white/10 bg-white/5 p-3.5 text-sm leading-relaxed text-slate-100">
              “{activeNpc.greeting}”
            </p>
            <p className="text-xs text-slate-300">
              <span className="font-semibold text-sky-300">Consejo táctico:</span> {activeNpc.tip}
            </p>

            {activeNpc.tradeOffer && (
              <div className="flex flex-col gap-2 rounded-xl border border-emerald-400/30 bg-emerald-950/20 p-3.5">
                <span className="text-xs font-semibold text-emerald-200">
                  Intercambio Científico Disponible
                </span>
                <button
                  type="button"
                  disabled={saveState.resources.bioData < activeNpc.tradeOffer.costBio}
                  onClick={() => onNpcTrade(activeNpc)}
                  className="min-h-[44px] rounded-xl bg-emerald-500 px-4 py-2 text-xs font-bold text-slate-950 transition-colors hover:bg-emerald-400 disabled:bg-white/10 disabled:text-slate-500"
                >
                  {activeNpc.tradeOffer.giveLabel}
                </button>
              </div>
            )}

            <button
              type="button"
              onClick={onCloseNpc}
              className="min-h-[44px] w-full rounded-xl border border-white/15 bg-white/5 px-4 py-2 text-xs font-semibold text-slate-200 hover:bg-white/10"
            >
              Continuar Exploración
            </button>
          </div>
        </div>
      )}

      {/* ============================================================ */}
      {/* MODALS: Responsive Mobile Bottom Sheet -> Desktop Centered   */}
      {/* ============================================================ */}
      {modal && (
        <div className="pointer-events-auto fixed inset-0 z-40 flex items-end justify-center bg-black/75 p-0 sm:items-center sm:p-4">
          <div className="flex max-h-[88dvh] w-full max-w-4xl flex-col overflow-hidden rounded-t-3xl border border-white/15 bg-[#090f20] pb-safe sm:max-h-[85vh] sm:rounded-xl sm:pb-0">
            {/* Mobile Drag Handle */}
            <div className="mx-auto mt-2.5 h-1.5 w-10 rounded-full bg-slate-600 sm:hidden" />

            {/* Modal Header */}
            <div className="flex items-center justify-between border-b border-white/10 px-5 py-3.5 sm:px-6 sm:py-4">
              <h2 className="font-display text-base font-bold text-white sm:text-lg">
                {modal === 'map' && 'Mapa del Sistema Solar'}
                {modal === 'missions' && 'Misiones de Exploración'}
                {modal === 'encyclopedia' && 'Flora y Fauna Galáctica'}
                {modal === 'armory' && 'Armería y Fabricación de Armas'}
                {modal === 'upgrades' && 'Mejoras de Nave, Traje y Arma'}
                {modal === 'multiplayer' && 'Multijugador Online y Servidor GitHub'}
                {modal === 'layout' && 'Personalizar Layout y Controles'}
                {modal === 'app_apk' && 'Odisea Solar 3D — App Móvil y APK Android'}
              </h2>
              <button
                type="button"
                onClick={() => setModal(null)}
                className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg text-slate-400 hover:bg-white/10 hover:text-white"
                aria-label="Cerrar"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Modal Body */}
            <div className="overflow-y-auto p-4 sm:p-6">
              {modal === 'map' && (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {PLANETS.map((p) => {
                    const visited = saveState.visitedPlanets.includes(p.id);
                    const hasBeacon = saveState.structures.some(
                      (s) => s.planetId === p.id && s.type === 'warp_beacon',
                    );
                    const speciesCount = [...p.flora, ...p.fauna].filter((sp) =>
                      saveState.scannedSpecies.includes(sp.id),
                    ).length;
                    const builtCount = saveState.structures.filter((s) => s.planetId === p.id).length;

                    return (
                      <div
                        key={p.id}
                        className="flex flex-col justify-between gap-3 rounded-2xl border border-white/10 bg-white/5 p-4 sm:rounded-lg"
                      >
                        <div>
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2.5">
                              <span
                                className="inline-block h-3.5 w-3.5 rounded-full"
                                style={{
                                  backgroundColor: `#${p.spaceColor.toString(16).padStart(6, '0')}`,
                                }}
                              />
                              <h3 className="font-display text-base font-bold text-white">
                                {p.order}. {p.name}
                              </h3>
                            </div>
                            <span className="text-xs text-slate-400">
                              {visited ? 'Explorado' : 'Sin visitar'}
                            </span>
                          </div>
                          <p className="mt-1 text-xs text-slate-300">{p.description}</p>
                          <div className="mt-2 flex flex-wrap gap-3 font-mono-num text-[11px] text-slate-400">
                            <span>{p.temperature}</span>
                            <span>·</span>
                            <span>Especies {speciesCount}/4</span>
                            <span>·</span>
                            <span>Bases {builtCount}</span>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              setModal(null);
                              onAutopilot(p.id);
                            }}
                            className="min-h-[44px] flex-1 rounded-xl bg-sky-500 px-3 py-2 text-xs font-semibold text-slate-950 hover:bg-sky-400 sm:rounded-md"
                          >
                            Volar en Nave
                          </button>
                          {(hasBeacon || visited) && (
                            <button
                              type="button"
                              onClick={() => {
                                setModal(null);
                                onWarpToPlanet(p.id);
                              }}
                              className="min-h-[44px] rounded-xl border border-violet-400/40 bg-violet-500/20 px-3 py-2 text-xs font-semibold text-violet-200 hover:bg-violet-500/30 sm:rounded-md"
                            >
                              Salto Directo
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {modal === 'missions' && (
                <div className="flex flex-col gap-3">
                  {MISSIONS.map((m) => {
                    const completed = saveState.completedMissions.includes(m.id);
                    const isCurrent = activeMission?.id === m.id;
                    return (
                      <div
                        key={m.id}
                        className={`rounded-2xl border p-4 sm:rounded-lg ${
                          completed
                            ? 'border-emerald-400/30 bg-emerald-950/20'
                            : isCurrent
                              ? 'border-amber-400/50 bg-amber-950/15'
                              : 'border-white/10 bg-white/5'
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <h3 className="font-display text-base font-bold text-white">
                            {m.order}. {m.title}
                          </h3>
                          <span
                            className={`text-xs font-semibold ${
                              completed
                                ? 'text-emerald-400'
                                : isCurrent
                                  ? 'text-amber-300'
                                  : 'text-slate-400'
                            }`}
                          >
                            {completed ? 'Completada' : isCurrent ? 'En curso' : 'Pendiente'}
                          </span>
                        </div>
                        <p className="mt-1 text-xs text-slate-300">{m.description}</p>
                        <div className="mt-3 flex flex-col gap-1.5">
                          {m.objectives.map((obj) => {
                            const prog = getObjectiveProgress(obj, saveState);
                            return (
                              <div key={obj.id} className="flex items-center justify-between text-xs">
                                <span className={prog.done ? 'text-emerald-300' : 'text-slate-200'}>
                                  {prog.done ? '✓ ' : '○ '}
                                  {obj.label}
                                </span>
                                <span className="font-mono-num text-slate-400">
                                  {prog.current}/{prog.target}
                                </span>
                              </div>
                            );
                          })}
                        </div>
                        <div className="mt-3 font-mono-num text-[11px] text-slate-400">
                          Recompensa: +{m.reward.titanium} Ti · +{m.reward.crystals} Cr · +{m.reward.bioData} Bio
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {modal === 'encyclopedia' && (
                <div className="flex flex-col gap-4">
                  {/* Planet Selector Tabs */}
                  <div className="flex gap-1.5 overflow-x-auto pb-1 sm:flex-wrap">
                    {PLANETS.map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => setSelectedEncyclopediaPlanet(p.id)}
                        className={`min-h-[40px] shrink-0 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                          selectedEncyclopediaPlanet === p.id
                            ? 'bg-emerald-500 text-slate-950'
                            : 'bg-white/5 text-slate-300 hover:bg-white/10'
                        }`}
                      >
                        {p.name}
                      </button>
                    ))}
                  </div>

                  {/* Species Grid */}
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    {[
                      ...PLANET_MAP[selectedEncyclopediaPlanet].flora,
                      ...PLANET_MAP[selectedEncyclopediaPlanet].fauna,
                    ].map((sp) => {
                      const discovered = saveState.scannedSpecies.includes(sp.id);
                      return (
                        <div
                          key={sp.id}
                          className={`rounded-2xl border p-4 sm:rounded-lg ${
                            discovered
                              ? 'border-emerald-400/35 bg-emerald-950/15'
                              : 'border-white/10 bg-white/5'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-semibold text-sky-300">
                              {sp.category === 'flora' ? 'Flora' : 'Fauna'}
                            </span>
                            <span
                              className={`text-xs ${
                                discovered ? 'text-emerald-400' : 'text-slate-500'
                              }`}
                            >
                              {discovered ? 'Escaneada' : 'Sin descubrir'}
                            </span>
                          </div>
                          <h4 className="mt-1 font-display text-base font-bold text-white">
                            {discovered ? sp.name : 'Especie Desconocida'}
                          </h4>
                          <p className="mt-1 text-xs text-slate-300">
                            {discovered
                              ? sp.description
                              : `Aterriza en ${PLANET_MAP[selectedEncyclopediaPlanet].name} y acércate con el botón Escanear para registrar esta especie.`}
                          </p>
                          <div className="mt-2 text-[11px] text-slate-400">
                            Hábitat: {sp.biomeNote}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {modal === 'armory' && (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {WEAPON_BLUEPRINTS.map((wp, idx) => {
                    const unlocked = saveState.unlockedWeapons.includes(wp.id);
                    const equipped = saveState.equippedWeapon === wp.id;
                    const affordable =
                      saveState.resources.titanium >= wp.cost.titanium &&
                      saveState.resources.crystals >= wp.cost.crystals &&
                      saveState.resources.bioData >= wp.cost.bioData;
                    const accentHex = `#${wp.color.toString(16).padStart(6, '0')}`;

                    return (
                      <div
                        key={wp.id}
                        className={`flex flex-col justify-between gap-3 rounded-2xl border p-4 sm:rounded-lg ${
                          equipped
                            ? 'border-rose-400/60 bg-rose-950/20'
                            : unlocked
                              ? 'border-white/15 bg-white/5'
                              : 'border-white/10 bg-white/5'
                        }`}
                      >
                        <div>
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2">
                              <span
                                className="inline-block h-3 w-3 rounded-full"
                                style={{ backgroundColor: accentHex }}
                              />
                              <span className="font-mono-num text-[11px] text-slate-400">
                                Tecla {idx + 1}
                              </span>
                            </div>
                            <span
                              className={`text-xs font-semibold ${
                                equipped
                                  ? 'text-rose-300'
                                  : unlocked
                                    ? 'text-emerald-400'
                                    : 'text-slate-400'
                              }`}
                            >
                              {equipped ? 'Equipada' : unlocked ? 'Fabricada' : 'Por fabricar'}
                            </span>
                          </div>
                          <h3 className="mt-1.5 font-display text-base font-bold text-white">
                            {wp.name}
                          </h3>
                          <p className="mt-1 text-xs text-slate-300">{wp.description}</p>

                          <div className="mt-3 grid grid-cols-3 gap-2 rounded-lg bg-black/30 p-2 font-mono-num text-[11px]">
                            <div>
                              <span className="block text-slate-400">Daño</span>
                              <span className="font-bold text-white">
                                {wp.pellets > 1 ? `${wp.damage}×${wp.pellets}` : wp.damage}
                              </span>
                            </div>
                            <div>
                              <span className="block text-slate-400">Empuje</span>
                              <span className="font-bold text-sky-300">{wp.knockback} N</span>
                            </div>
                            <div>
                              <span className="block text-slate-400">Física</span>
                              <span className="font-bold text-amber-300">
                                {wp.aoeRadius > 0
                                  ? `Área ${wp.aoeRadius}m`
                                  : wp.pellets > 1
                                    ? 'Abanico'
                                    : 'Riel/Recta'}
                              </span>
                            </div>
                          </div>
                        </div>

                        {unlocked ? (
                          <button
                            type="button"
                            disabled={equipped}
                            onClick={() => onEquipWeapon(wp.id)}
                            className={`min-h-[44px] rounded-xl px-3 py-2 text-xs font-semibold transition-colors sm:rounded-md ${
                              equipped
                                ? 'bg-rose-500/25 text-rose-200'
                                : 'bg-sky-500 text-slate-950 hover:bg-sky-400'
                            }`}
                          >
                            {equipped ? 'Equipada Actualmente' : 'Equipar Arma'}
                          </button>
                        ) : (
                          <button
                            type="button"
                            disabled={!affordable}
                            onClick={() => onCraftWeapon(wp.id)}
                            className="min-h-[44px] rounded-xl bg-amber-500 px-3 py-2 text-xs font-bold text-slate-950 transition-colors hover:bg-amber-400 disabled:bg-white/10 disabled:text-slate-500 sm:rounded-md"
                          >
                            Fabricar ({wp.cost.titanium} Ti · {wp.cost.crystals} Cr · {wp.cost.bioData} Bio)
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}

              {modal === 'upgrades' && (
                <div className="flex flex-col gap-4">
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    {(
                      [
                        {
                          key: 'warpDriveLevel' as keyof UpgradesState,
                          title: 'Motor Hiperespacial',
                          desc: 'Aumenta +45% la velocidad máxima y turbo de tu nave en el Sistema Solar.',
                          costBio: saveState.upgrades.warpDriveLevel * 25,
                          costCr: saveState.upgrades.warpDriveLevel * 20,
                        },
                        {
                          key: 'scannerRangeLevel' as keyof UpgradesState,
                          title: 'Escáner Bio-Galáctico',
                          desc: 'Amplía el alcance para escanear flora, fauna y minerales a mayor distancia.',
                          costBio: saveState.upgrades.scannerRangeLevel * 20,
                          costCr: saveState.upgrades.scannerRangeLevel * 15,
                        },
                        {
                          key: 'jetpackLevel' as keyof UpgradesState,
                          title: 'Jetpack Gravitatorio',
                          desc: 'Potencia el salto y el vuelo estacionario en planetas de alta gravedad.',
                          costBio: saveState.upgrades.jetpackLevel * 20,
                          costCr: saveState.upgrades.jetpackLevel * 18,
                        },
                        {
                          key: 'weaponLevel' as keyof UpgradesState,
                          title: 'Cañón de Plasma',
                          desc: 'Incrementa el daño y la cadencia de disparo del rifle, el Rover y los cañones de la nave.',
                          costBio: saveState.upgrades.weaponLevel * 22,
                          costCr: saveState.upgrades.weaponLevel * 20,
                        },
                      ] as const
                    ).map((up) => {
                      const lvl = saveState.upgrades[up.key];
                      const maxed = lvl >= 3;
                      const affordable =
                        saveState.resources.bioData >= up.costBio &&
                        saveState.resources.crystals >= up.costCr;
                      return (
                        <div
                          key={up.key}
                          className="flex flex-col justify-between gap-3 rounded-2xl border border-white/10 bg-white/5 p-4 sm:rounded-lg"
                        >
                          <div>
                            <div className="flex items-center justify-between">
                              <Sparkles className="h-4 w-4 text-violet-400" />
                              <span className="font-mono-num text-xs font-semibold text-violet-300">
                                Nivel {lvl}/3
                              </span>
                            </div>
                            <h3 className="mt-2 font-display text-base font-bold text-white">
                              {up.title}
                            </h3>
                            <p className="mt-1 text-xs text-slate-300">{up.desc}</p>
                          </div>
                          <button
                            type="button"
                            disabled={maxed || !affordable}
                            onClick={() => onBuyUpgrade(up.key)}
                            className="min-h-[44px] rounded-xl bg-violet-500 px-3 py-2 text-xs font-semibold text-white transition-colors hover:bg-violet-400 disabled:bg-white/10 disabled:text-slate-500 sm:rounded-md"
                          >
                            {maxed
                              ? 'Nivel Máximo'
                              : `Mejorar (${up.costBio} Bio · ${up.costCr} Cr)`}
                          </button>
                        </div>
                      );
                    })}
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-4">
                    <span className="text-xs text-slate-400">
                      Progreso guardado automáticamente en tu dispositivo.
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setModal(null);
                        onResetGame();
                      }}
                      className="min-h-[44px] rounded-xl border border-rose-500/40 bg-rose-500/15 px-3.5 py-2 text-xs font-semibold text-rose-200 hover:bg-rose-500/25 sm:rounded-md"
                    >
                      Reiniciar Aventura
                    </button>
                  </div>
                </div>
              )}

              {modal === 'layout' && (
                <div className="flex flex-col gap-5">
                  {/* Presets */}
                  <div className="flex flex-col gap-2">
                    <span className="text-xs font-semibold text-slate-300">Preajustes rápidos</span>
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateLayout({
                            preset: 'standard',
                            radarPosition: 'top_left',
                            missionPosition: 'top_left',
                            touchHandedness: 'right',
                            hudScale: 'normal',
                            showReticle: true,
                            showControlHints: true,
                          })
                        }
                        className={`min-h-[44px] rounded-xl border px-3 py-2 text-left transition-colors ${
                          layoutConfig.preset === 'standard'
                            ? 'border-cyan-400 bg-cyan-500/20 text-white'
                            : 'border-white/10 bg-white/5 text-slate-300 hover:bg-white/10'
                        }`}
                      >
                        <div className="text-xs font-bold">Estándar</div>
                        <div className="text-[11px] text-slate-400">Radar izq · Controles diestros</div>
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateLayout({
                            preset: 'left_handed',
                            radarPosition: 'top_right',
                            missionPosition: 'top_right',
                            touchHandedness: 'left',
                            hudScale: 'large',
                            showReticle: true,
                            showControlHints: false,
                          })
                        }
                        className={`min-h-[44px] rounded-xl border px-3 py-2 text-left transition-colors ${
                          layoutConfig.preset === 'left_handed'
                            ? 'border-cyan-400 bg-cyan-500/20 text-white'
                            : 'border-white/10 bg-white/5 text-slate-300 hover:bg-white/10'
                        }`}
                      >
                        <div className="text-xs font-bold">Zurdo (Móvil)</div>
                        <div className="text-[11px] text-slate-400">Joystick der · Botones grandes</div>
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateLayout({
                            preset: 'minimal',
                            radarPosition: 'hidden',
                            missionPosition: 'hidden',
                            touchHandedness: 'right',
                            hudScale: 'compact',
                            showReticle: false,
                            showControlHints: false,
                          })
                        }
                        className={`min-h-[44px] rounded-xl border px-3 py-2 text-left transition-colors ${
                          layoutConfig.preset === 'minimal'
                            ? 'border-cyan-400 bg-cyan-500/20 text-white'
                            : 'border-white/10 bg-white/5 text-slate-300 hover:bg-white/10'
                        }`}
                      >
                        <div className="text-xs font-bold">Inmersivo / Cine</div>
                        <div className="text-[11px] text-slate-400">Sin distracciones para explorar</div>
                      </button>
                    </div>
                  </div>

                  {/* Fine Controls */}
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div className="flex flex-col gap-2 rounded-xl border border-white/10 bg-white/5 p-3.5">
                      <span className="text-xs font-semibold text-white">Posición del Radar Táctico</span>
                      <div className="grid grid-cols-3 gap-1.5">
                        {(
                          [
                            ['top_left', 'Izquierda'],
                            ['top_right', 'Derecha'],
                            ['hidden', 'Oculto'],
                          ] as const
                        ).map(([val, label]) => (
                          <button
                            key={val}
                            type="button"
                            onClick={() => onUpdateLayout({ radarPosition: val })}
                            className={`min-h-[38px] rounded-lg text-xs font-semibold transition-colors ${
                              layoutConfig.radarPosition === val
                                ? 'bg-cyan-500 text-slate-950'
                                : 'bg-white/5 text-slate-300 hover:bg-white/10'
                            }`}
                          >
                            {label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="flex flex-col gap-2 rounded-xl border border-white/10 bg-white/5 p-3.5">
                      <span className="text-xs font-semibold text-white">Tarjeta de Misión Activa</span>
                      <div className="grid grid-cols-3 gap-1.5">
                        {(
                          [
                            ['top_left', 'Izquierda'],
                            ['top_right', 'Derecha'],
                            ['hidden', 'Oculta'],
                          ] as const
                        ).map(([val, label]) => (
                          <button
                            key={val}
                            type="button"
                            onClick={() => onUpdateLayout({ missionPosition: val })}
                            className={`min-h-[38px] rounded-lg text-xs font-semibold transition-colors ${
                              layoutConfig.missionPosition === val
                                ? 'bg-amber-400 text-slate-950'
                                : 'bg-white/5 text-slate-300 hover:bg-white/10'
                            }`}
                          >
                            {label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="flex flex-col gap-2 rounded-xl border border-white/10 bg-white/5 p-3.5">
                      <span className="text-xs font-semibold text-white">Controles Táctiles (Móvil)</span>
                      <div className="grid grid-cols-2 gap-1.5">
                        <button
                          type="button"
                          onClick={() => onUpdateLayout({ touchHandedness: 'right' })}
                          className={`min-h-[38px] rounded-lg px-2 text-xs font-semibold transition-colors ${
                            layoutConfig.touchHandedness === 'right'
                              ? 'bg-sky-500 text-slate-950'
                              : 'bg-white/5 text-slate-300 hover:bg-white/10'
                          }`}
                        >
                          Diestro (Joy Izq)
                        </button>
                        <button
                          type="button"
                          onClick={() => onUpdateLayout({ touchHandedness: 'left' })}
                          className={`min-h-[38px] rounded-lg px-2 text-xs font-semibold transition-colors ${
                            layoutConfig.touchHandedness === 'left'
                              ? 'bg-sky-500 text-slate-950'
                              : 'bg-white/5 text-slate-300 hover:bg-white/10'
                          }`}
                        >
                          Zurdo (Joy Der)
                        </button>
                      </div>
                    </div>

                    <div className="flex flex-col gap-2 rounded-xl border border-white/10 bg-white/5 p-3.5">
                      <span className="text-xs font-semibold text-white">Tamaño de HUD y Botones</span>
                      <div className="grid grid-cols-3 gap-1.5">
                        {(
                          [
                            ['compact', 'Compacto'],
                            ['normal', 'Normal'],
                            ['large', 'Grande'],
                          ] as [HudScalePreset, string][]
                        ).map(([val, label]) => (
                          <button
                            key={val}
                            type="button"
                            onClick={() => onUpdateLayout({ hudScale: val })}
                            className={`min-h-[38px] rounded-lg text-xs font-semibold transition-colors ${
                              layoutConfig.hudScale === val
                                ? 'bg-emerald-500 text-slate-950'
                                : 'bg-white/5 text-slate-300 hover:bg-white/10'
                            }`}
                          >
                            {label}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>

                  {/* Toggles + Reset */}
                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/10 bg-white/5 p-3.5">
                    <div className="flex flex-wrap gap-3">
                      <button
                        type="button"
                        onClick={() => onUpdateLayout({ showReticle: !layoutConfig.showReticle })}
                        className={`min-h-[40px] rounded-lg border px-3 text-xs font-semibold transition-colors ${
                          layoutConfig.showReticle
                            ? 'border-cyan-400/50 bg-cyan-500/20 text-cyan-200'
                            : 'border-white/10 bg-white/5 text-slate-400'
                        }`}
                      >
                        {layoutConfig.showReticle ? '✓ Retícula visible' : 'Retícula oculta'}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateLayout({ showControlHints: !layoutConfig.showControlHints })
                        }
                        className={`min-h-[40px] rounded-lg border px-3 text-xs font-semibold transition-colors ${
                          layoutConfig.showControlHints
                            ? 'border-cyan-400/50 bg-cyan-500/20 text-cyan-200'
                            : 'border-white/10 bg-white/5 text-slate-400'
                        }`}
                      >
                        {layoutConfig.showControlHints ? '✓ Atajos visibles' : 'Atajos ocultos'}
                      </button>
                    </div>

                    <button
                      type="button"
                      onClick={onResetLayout}
                      className="min-h-[40px] rounded-lg border border-white/15 bg-white/5 px-3.5 text-xs font-semibold text-slate-200 hover:bg-white/10"
                    >
                      Restablecer Layout
                    </button>
                  </div>
                </div>
              )}

              {modal === 'multiplayer' && (
                <div className="flex flex-col gap-4">
                  {/* Connection Header */}
                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/10 bg-white/5 p-3.5">
                    <div className="flex items-center gap-2.5">
                      <Globe
                        className={`h-5 w-5 ${
                          mpStatus === 'connected'
                            ? 'text-emerald-400'
                            : mpStatus === 'connecting'
                              ? 'text-amber-400'
                              : 'text-rose-400'
                        }`}
                      />
                      <div>
                        <div className="text-sm font-bold text-white">
                          {mpStatus === 'connected'
                            ? `Conectado a ${mpRoomCode}`
                            : mpStatus === 'connecting'
                              ? 'Conectando con el servidor...'
                              : mpEnabled
                                ? 'Reconectando...'
                                : 'Modo Offline (Solo)'}
                        </div>
                        <div className="font-mono-num text-[11px] text-slate-400">
                          {mpError || mpResolvedWsUrl || 'Servidor WebSocket listo'}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          const shareUrl = `${window.location.origin}/?sala=${encodeURIComponent(mpRoomCode)}`;
                          navigator.clipboard?.writeText(shareUrl).then(() => {
                            setCopiedInvite(true);
                            window.setTimeout(() => setCopiedInvite(false), 2200);
                          });
                        }}
                        className="flex min-h-[40px] items-center gap-1.5 rounded-lg border border-sky-400/40 bg-sky-500/15 px-3 text-xs font-semibold text-sky-200 hover:bg-sky-500/25"
                      >
                        <Copy className="h-3.5 w-3.5" />
                        {copiedInvite ? 'Enlace copiado' : 'Invitar Amigos'}
                      </button>
                      <button
                        type="button"
                        onClick={() => onMpUpdateConnection({ enabled: !mpEnabled })}
                        className={`min-h-[40px] rounded-lg px-3.5 text-xs font-bold transition-colors ${
                          mpEnabled
                            ? 'border border-rose-400/40 bg-rose-500/20 text-rose-200 hover:bg-rose-500/30'
                            : 'bg-emerald-500 text-slate-950 hover:bg-emerald-400'
                        }`}
                      >
                        {mpEnabled ? 'Desconectar' : 'Conectar Online'}
                      </button>
                    </div>
                  </div>

                  {/* Pilot & Room Form */}
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      onMpUpdateConnection({
                        enabled: true,
                        name: draftName,
                        roomCode: draftRoom,
                        serverUrl: draftServerUrl,
                      });
                    }}
                    className="grid grid-cols-1 gap-3 rounded-xl border border-white/10 bg-white/5 p-3.5 sm:grid-cols-4"
                  >
                    <label className="flex flex-col gap-1 text-xs text-slate-300">
                      <span>Tu Piloto</span>
                      <input
                        type="text"
                        maxLength={20}
                        value={draftName}
                        onChange={(e) => setDraftName(e.target.value)}
                        className="min-h-[40px] rounded-lg border border-white/15 bg-[#050811] px-3 text-xs text-white outline-none focus:border-cyan-400"
                        placeholder="Piloto"
                      />
                    </label>
                    <label className="flex flex-col gap-1 text-xs text-slate-300">
                      <span>Sala Galáctica</span>
                      <input
                        type="text"
                        maxLength={16}
                        value={draftRoom}
                        onChange={(e) => setDraftRoom(e.target.value.toUpperCase())}
                        className="font-mono-num min-h-[40px] rounded-lg border border-white/15 bg-[#050811] px-3 text-xs text-white outline-none focus:border-cyan-400"
                        placeholder="GALAXIA-1"
                      />
                    </label>
                    <label className="flex flex-col gap-1 text-xs text-slate-300">
                      <span>Servidor (opcional APK)</span>
                      <input
                        type="text"
                        value={draftServerUrl}
                        onChange={(e) => setDraftServerUrl(e.target.value)}
                        className="min-h-[40px] rounded-lg border border-white/15 bg-[#050811] px-3 text-xs text-white outline-none focus:border-cyan-400"
                        placeholder="wss://tu-app.onrender.com/ws"
                      />
                    </label>
                    <div className="flex items-end">
                      <button
                        type="submit"
                        className="min-h-[40px] w-full rounded-lg bg-cyan-500 px-3 text-xs font-bold text-slate-950 hover:bg-cyan-400"
                      >
                        Aplicar y Entrar
                      </button>
                    </div>
                  </form>

                  {/* Roster + Chat Grid */}
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    {/* Players & Rooms */}
                    <div className="flex flex-col gap-3 rounded-xl border border-white/10 bg-white/5 p-3.5">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-white">
                          Exploradores en {mpRoomCode} ({mpStatus === 'connected' ? 1 + mpRemotePlayers.length : 0})
                        </span>
                        <button
                          type="button"
                          onClick={onMpRefreshRooms}
                          className="text-[11px] font-semibold text-cyan-300 hover:text-cyan-200"
                        >
                          Actualizar salas
                        </button>
                      </div>

                      <div className="flex max-h-40 flex-col gap-1.5 overflow-y-auto">
                        <div className="flex items-center justify-between rounded-lg border border-cyan-400/30 bg-cyan-500/10 px-2.5 py-1.5 text-xs">
                          <span className="font-semibold text-white">{mpPlayerName} (Tú)</span>
                          <span className="font-mono-num text-[11px] text-cyan-200">
                            {saveState.mode === 'space' ? 'Espacio' : PLANET_MAP[saveState.currentPlanet].name}
                          </span>
                        </div>
                        {mpRemotePlayers.length === 0 ? (
                          <p className="py-2 text-xs text-slate-400">
                            Aún no hay otros jugadores en esta sala. Comparte el enlace o usa la misma sala en otro dispositivo.
                          </p>
                        ) : (
                          mpRemotePlayers.map((rp) => (
                            <div
                              key={rp.id}
                              className="flex items-center justify-between rounded-lg border border-white/10 bg-[#050811]/70 px-2.5 py-1.5 text-xs"
                            >
                              <div className="flex items-center gap-2">
                                <span
                                  className="inline-block h-2.5 w-2.5 rounded-full"
                                  style={{ backgroundColor: rp.color }}
                                />
                                <span className="font-semibold text-slate-100">{rp.name}</span>
                              </div>
                              <span className="font-mono-num text-[11px] text-slate-300">
                                {rp.mode === 'space'
                                  ? 'Nave en Espacio'
                                  : `${PLANET_MAP[rp.planetId]?.name ?? rp.planetId} · ${rp.vehicleMode === 'rover' ? 'Rover' : 'Pie'}`}
                              </span>
                            </div>
                          ))
                        )}
                      </div>

                      {mpPublicRooms.length > 0 && (
                        <div className="border-t border-white/10 pt-2.5">
                          <span className="text-[11px] font-semibold text-slate-400">Salas activas:</span>
                          <div className="mt-1.5 flex flex-wrap gap-1.5">
                            {mpPublicRooms.map((r) => (
                              <button
                                key={r.code}
                                type="button"
                                onClick={() => {
                                  setDraftRoom(r.code);
                                  onMpUpdateConnection({ enabled: true, roomCode: r.code });
                                }}
                                className={`rounded-lg border px-2.5 py-1 font-mono-num text-[11px] transition-colors ${
                                  r.code === mpRoomCode
                                    ? 'border-emerald-400/50 bg-emerald-500/20 text-emerald-200'
                                    : 'border-white/10 bg-white/5 text-slate-300 hover:bg-white/10'
                                }`}
                              >
                                {r.code} ({r.playersCount})
                              </button>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>

                    {/* Live Galactic Chat */}
                    <div className="flex flex-col justify-between gap-2 rounded-xl border border-white/10 bg-white/5 p-3.5">
                      <span className="text-xs font-bold text-white">Chat Galáctico en Tiempo Real</span>
                      <div className="flex h-40 flex-col gap-1.5 overflow-y-auto rounded-lg bg-[#050811]/80 p-2.5">
                        {mpChatMessages.length === 0 ? (
                          <span className="text-xs text-slate-500">
                            Los mensajes del equipo y avisos de llegada aparecerán aquí.
                          </span>
                        ) : (
                          mpChatMessages.map((m) => (
                            <div key={m.id} className="text-xs leading-snug">
                              {m.system ? (
                                <span className="text-slate-400 italic">★ {m.text}</span>
                              ) : (
                                <>
                                  <span className="font-bold" style={{ color: m.color }}>
                                    {m.playerName}:{' '}
                                  </span>
                                  <span className="text-slate-100">{m.text}</span>
                                </>
                              )}
                            </div>
                          ))
                        )}
                      </div>
                      <form
                        onSubmit={(e) => {
                          e.preventDefault();
                          if (!chatInput.trim()) return;
                          onMpSendChat(chatInput);
                          setChatInput('');
                        }}
                        className="flex gap-2"
                      >
                        <input
                          type="text"
                          maxLength={160}
                          value={chatInput}
                          onChange={(e) => setChatInput(e.target.value)}
                          disabled={mpStatus !== 'connected'}
                          placeholder={mpStatus === 'connected' ? 'Escribe a tu escuadrón...' : 'Conéctate para chatear'}
                          className="min-h-[40px] flex-1 rounded-lg border border-white/15 bg-[#050811] px-3 text-xs text-white outline-none focus:border-cyan-400 disabled:opacity-50"
                        />
                        <button
                          type="submit"
                          disabled={mpStatus !== 'connected' || !chatInput.trim()}
                          aria-label="Enviar mensaje"
                          className="flex min-h-[40px] min-w-[44px] items-center justify-center rounded-lg bg-emerald-500 px-3 text-slate-950 hover:bg-emerald-400 disabled:opacity-40"
                        >
                          <Send className="h-4 w-4" />
                        </button>
                      </form>
                    </div>
                  </div>

                  {/* GitHub Cloud Hosting Info */}
                  <div className="rounded-xl border border-cyan-400/25 bg-cyan-950/15 p-3.5 text-xs text-slate-300">
                    <div className="font-bold text-cyan-200">
                      Listo para GitHub y Servidor Online 24/7
                    </div>
                    <p className="mt-1">
                      El repositorio incluye <code className="text-white">server.ts</code> (Express + WebSockets),{' '}
                      <code className="text-white">render.yaml</code> y <code className="text-white">Dockerfile</code>.
                      Al subirlo a GitHub y enlazarlo con Render o Railway tendrás tu servidor público gratis para jugar desde navegador y APK.
                    </p>
                  </div>
                </div>
              )}

              {modal === 'app_apk' && (
                <div className="flex flex-col gap-5">
                  {/* Brand Logo Banner + App Icon Preview */}
                  <div className="relative overflow-hidden rounded-2xl border border-white/15 bg-[#050811]">
                    <img
                      src={GAME_LOGO_URL}
                      alt="Logo Odisea Solar 3D"
                      referrerPolicy="no-referrer"
                      className="h-44 w-full object-cover opacity-85 sm:h-52"
                    />
                    <div className="flex flex-col gap-3 bg-gradient-to-t from-[#050811] via-[#050811]/95 to-transparent p-4 sm:flex-row sm:items-center sm:justify-between">
                      <div className="flex items-center gap-3.5">
                        <img
                          src={APP_ICON_URL}
                          alt="Icono oficial de Odisea Solar 3D"
                          referrerPolicy="no-referrer"
                          className="h-16 w-16 shrink-0 rounded-2xl border border-cyan-400/50 object-cover"
                        />
                        <div>
                          <h3 className="font-display text-lg font-bold text-white">
                            Odisea Solar 3D
                          </h3>
                          <p className="font-mono-num text-xs text-cyan-300">
                            com.odiseasolar.game · Capacitor Android Nativo Listo
                          </p>
                        </div>
                      </div>

                      {isInstalled ? (
                        <span className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-400/40 bg-emerald-500/15 px-3 py-2 text-xs font-semibold text-emerald-300">
                          <Check className="h-4 w-4" />
                          App instalada
                        </span>
                      ) : isInstallable ? (
                        <button
                          type="button"
                          onClick={install}
                          className="flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-emerald-500 px-4 py-2 text-xs font-bold text-slate-950 hover:bg-emerald-400"
                        >
                          <Download className="h-4 w-4" />
                          Instalar en este dispositivo
                        </button>
                      ) : null}
                    </div>
                  </div>

                  {isIOS && !isInstalled && (
                    <div className="rounded-xl border border-sky-400/35 bg-sky-950/20 p-4 text-xs text-slate-200">
                      <p className="font-semibold text-sky-300">Instalar en iPhone / iPad:</p>
                      <p className="mt-1">
                        1. Toca el botón <strong>Compartir</strong> en Safari.<br />
                        2. Desliza y selecciona <strong>Añadir a pantalla de inicio</strong>.
                      </p>
                    </div>
                  )}

                  {/* APK Readiness Checklist */}
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div className="rounded-xl border border-white/10 bg-white/5 p-4">
                      <h4 className="font-display text-sm font-bold text-white">
                        APK Pantalla Full Listo
                      </h4>
                      <ul className="mt-2 flex flex-col gap-1.5 text-xs text-slate-300">
                        <li>✓ Modo inmersivo Edge-to-Edge sin barra de estado ni navegación</li>
                        <li>✓ Carpeta /android sincronizada + soporte de notch y pantalla activa</li>
                        <li>✓ Iconos mdpi..xxxhdpi + Adaptativo v26 + Splash Screen nativo</li>
                        <li>✓ Workflow automático en .github/workflows/build-apk.yml</li>
                      </ul>
                    </div>

                    <div className="rounded-xl border border-white/10 bg-white/5 p-4">
                      <h4 className="font-display text-sm font-bold text-white">
                        Descargar o Compilar Archivo .APK
                      </h4>
                      <p className="mt-1.5 text-xs text-slate-300">
                        1. Sube a <strong>GitHub</strong> y entra en la pestaña <strong>Actions → Build Android APK</strong> para descargar el archivo <code className="text-cyan-300">OdiseaSolar3D-debug-apk</code> sin instalar nada.
                      </p>
                      <pre className="mt-2 overflow-x-auto rounded-lg bg-[#04070f] p-2.5 font-mono-num text-[11px] leading-relaxed text-cyan-300">
{`# O compilar en tu PC con Android Studio / SDK:
npm run apk:sync
cd android && ./gradlew assembleDebug`}
                      </pre>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
