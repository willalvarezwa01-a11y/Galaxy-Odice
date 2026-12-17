import React, { useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Car,
  Check,
  Crosshair,
  Eye,
  Flame,
  Rocket,
  RotateCw,
  ScanSearch,
  Waves,
  Wind,
  Zap,
} from 'lucide-react';
import { EngineTelemetry, GameMode, HudLayoutConfig, PlanetId, StructureType, WeaponId } from '../game/types';
import { PLANET_MAP, WEAPON_MAP } from '../game/planetsData';

interface TouchControlsProps {
  mode: GameMode;
  telemetry: EngineTelemetry;
  activeBuildType: StructureType | null;
  equippedWeapon: WeaponId;
  unlockedWeapons: WeaponId[];
  layoutConfig: HudLayoutConfig;
  onJoystickMove: (x: number, y: number) => void;
  onBoostOrJump: (active: boolean) => void;
  onPitchChange: (pitch: number) => void;
  onPrimaryInteract: () => void;
  onFire: () => void;
  onSetFiring: (active: boolean) => void;
  onDash: () => void;
  onCycleWeapon: () => void;
  onToggleRover: () => void;
  onToggleCameraMode: () => void;
  onRotateBuild: () => void;
  onConfirmBuild: () => void;
  onLand: (planetId: PlanetId) => void;
}

const JOY_RADIUS = 44;

export const TouchControls: React.FC<TouchControlsProps> = ({
  mode,
  telemetry,
  activeBuildType,
  equippedWeapon,
  unlockedWeapons,
  layoutConfig,
  onJoystickMove,
  onBoostOrJump,
  onPitchChange,
  onPrimaryInteract,
  onFire,
  onSetFiring,
  onDash,
  onCycleWeapon,
  onToggleRover,
  onToggleCameraMode,
  onRotateBuild,
  onConfirmBuild,
  onLand,
}) => {
  const padRef = useRef<HTMLDivElement | null>(null);
  const joyPointerId = useRef<number | null>(null);
  const [knobOffset, setKnobOffset] = useState({ x: 0, y: 0 });
  const [isPressed, setIsPressed] = useState(false);

  const updateStick = (clientX: number, clientY: number) => {
    const el = padRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    let dx = clientX - cx;
    let dy = clientY - cy;
    const dist = Math.hypot(dx, dy);
    if (dist > JOY_RADIUS) {
      dx = (dx / dist) * JOY_RADIUS;
      dy = (dy / dist) * JOY_RADIUS;
    }
    setKnobOffset({ x: dx, y: dy });
    onJoystickMove(dx / JOY_RADIUS, -dy / JOY_RADIUS);
  };

  const resetStick = () => {
    joyPointerId.current = null;
    setIsPressed(false);
    setKnobOffset({ x: 0, y: 0 });
    onJoystickMove(0, 0);
  };

  const interactLabel =
    telemetry.prompt?.kind === 'npc'
      ? 'Hablar'
      : telemetry.prompt?.kind === 'harvest'
        ? 'Minar'
        : telemetry.prompt?.kind === 'takeoff'
          ? 'Nave'
          : telemetry.prompt?.kind === 'rover_enter'
            ? 'Rover'
            : telemetry.prompt?.kind === 'relic'
              ? 'Reliquia'
              : 'Escanear';

  const showRoverToggle =
    telemetry.vehicleMode === 'rover' || telemetry.prompt?.kind === 'rover_enter';

  const isLeftHanded = layoutConfig.touchHandedness === 'left';
  const joyScaleClass =
    layoutConfig.hudScale === 'compact'
      ? `scale-90 ${isLeftHanded ? 'origin-bottom-right' : 'origin-bottom-left'}`
      : layoutConfig.hudScale === 'large'
        ? `scale-110 ${isLeftHanded ? 'origin-bottom-right' : 'origin-bottom-left'}`
        : 'scale-100';
  const actionScaleClass =
    layoutConfig.hudScale === 'compact'
      ? `scale-90 ${isLeftHanded ? 'origin-bottom-left' : 'origin-bottom-right'}`
      : layoutConfig.hudScale === 'large'
        ? `scale-110 ${isLeftHanded ? 'origin-bottom-left' : 'origin-bottom-right'}`
        : 'scale-100';

  return (
    <div
      className={`pointer-events-none fixed inset-x-0 bottom-20 z-20 flex items-end justify-between px-4 sm:bottom-24 sm:px-6 ${
        isLeftHanded ? 'flex-row-reverse' : ''
      }`}
    >
      {/* ANALOG VIRTUAL JOYSTICK */}
      <div
        ref={padRef}
        onPointerDown={(e) => {
          e.stopPropagation();
          if (joyPointerId.current !== null) return;
          joyPointerId.current = e.pointerId;
          e.currentTarget.setPointerCapture(e.pointerId);
          setIsPressed(true);
          updateStick(e.clientX, e.clientY);
        }}
        onPointerMove={(e) => {
          if (e.pointerId !== joyPointerId.current) return;
          e.stopPropagation();
          updateStick(e.clientX, e.clientY);
        }}
        onPointerUp={(e) => {
          if (e.pointerId !== joyPointerId.current) return;
          e.stopPropagation();
          resetStick();
        }}
        onPointerCancel={(e) => {
          if (e.pointerId !== joyPointerId.current) return;
          resetStick();
        }}
        className={`pointer-events-auto touch-none-zone relative flex h-28 w-28 items-center justify-center rounded-full border border-white/25 bg-[#080d1c]/75 transition-transform ${joyScaleClass}`}
      >
        <div className="pointer-events-none absolute inset-3 rounded-full border border-white/10" />
        <div
          style={{
            transform: `translate(${knobOffset.x}px, ${knobOffset.y}px)`,
          }}
          className={`pointer-events-none flex h-12 w-12 items-center justify-center rounded-full border transition-colors ${
            isPressed
              ? 'border-sky-300 bg-sky-500/80 text-slate-950'
              : 'border-white/30 bg-slate-800/90 text-slate-200'
          }`}
        >
          <span className="h-2.5 w-2.5 rounded-full bg-current" />
        </div>
      </div>

      {/* CONTEXTUAL ACTION BUTTONS */}
      <div
        className={`pointer-events-auto touch-none-zone flex flex-col gap-2.5 transition-transform ${
          isLeftHanded ? 'items-start' : 'items-end'
        } ${actionScaleClass}`}
      >
        {mode === 'surface' ? (
          <>
            {activeBuildType ? (
              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onPointerDown={(e) => e.stopPropagation()}
                  onClick={onRotateBuild}
                  className="flex h-12 w-12 items-center justify-center rounded-full border border-white/25 bg-[#080d1c]/85 text-slate-100 active:scale-95"
                  aria-label="Rotar estructura"
                >
                  <RotateCw className="h-5 w-5" />
                </button>
                <button
                  type="button"
                  onPointerDown={(e) => e.stopPropagation()}
                  onClick={onConfirmBuild}
                  disabled={!telemetry.buildValid}
                  className="flex h-14 w-14 items-center justify-center rounded-full border border-cyan-300 bg-cyan-500 text-slate-950 disabled:opacity-40 active:scale-95"
                  aria-label="Confirmar construcción"
                >
                  <Check className="h-6 w-6" />
                </button>
              </div>
            ) : (
              <div className={`flex flex-col gap-2 ${isLeftHanded ? 'items-start' : 'items-end'}`}>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onPointerDown={(e) => e.stopPropagation()}
                    onClick={onToggleCameraMode}
                    className={`flex h-11 items-center gap-1.5 rounded-full border px-3.5 text-xs font-bold active:scale-95 ${
                      telemetry.cameraMode === 'first'
                        ? 'border-cyan-300 bg-cyan-500 text-slate-950'
                        : 'border-white/25 bg-[#080d1c]/90 text-slate-100'
                    }`}
                    aria-label="Cambiar cámara primera o tercera persona"
                  >
                    <Eye className="h-3.5 w-3.5" />
                    <span>{telemetry.cameraMode === 'first' ? '1ª P' : '3ª P'}</span>
                  </button>
                  {unlockedWeapons.length > 1 && (
                    <button
                      type="button"
                      onPointerDown={(e) => e.stopPropagation()}
                      onClick={onCycleWeapon}
                      className="flex h-11 items-center gap-1.5 rounded-full border border-rose-400/50 bg-[#080d1c]/90 px-3.5 text-xs font-bold text-rose-200 active:scale-95"
                    >
                      <Crosshair className="h-3.5 w-3.5" />
                      <span>{WEAPON_MAP[equippedWeapon].shortName}</span>
                    </button>
                  )}
                  {showRoverToggle && (
                    <button
                      type="button"
                      onPointerDown={(e) => e.stopPropagation()}
                      onClick={onToggleRover}
                      className={`flex h-11 items-center gap-1.5 rounded-full border px-3.5 text-xs font-bold active:scale-95 ${
                        telemetry.vehicleMode === 'rover'
                          ? 'border-amber-300 bg-amber-500 text-slate-950'
                          : 'border-sky-300/70 bg-[#080d1c]/90 text-sky-200'
                      }`}
                    >
                      <Car className="h-4 w-4" />
                      <span>{telemetry.vehicleMode === 'rover' ? 'Bajar' : 'Rover'}</span>
                    </button>
                  )}
                </div>

                <div className="flex items-end gap-2">
                  <button
                    type="button"
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      onDash();
                    }}
                    disabled={telemetry.dashReady === false}
                    className={`flex h-12 w-12 flex-col items-center justify-center rounded-full border text-[9px] font-bold active:scale-95 ${
                      telemetry.dashReady === false
                        ? 'border-white/15 bg-[#080d1c]/70 text-slate-500'
                        : 'border-cyan-300/70 bg-cyan-500/85 text-slate-950'
                    }`}
                    aria-label="Esquivar"
                  >
                    <Wind className="h-4 w-4" />
                    <span>Esquivar</span>
                  </button>

                  <button
                    type="button"
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      e.currentTarget.setPointerCapture(e.pointerId);
                      onFire();
                      onSetFiring(true);
                    }}
                    onPointerUp={(e) => {
                      e.stopPropagation();
                      onSetFiring(false);
                    }}
                    onPointerCancel={() => onSetFiring(false)}
                    className="flex h-13 w-13 flex-col items-center justify-center rounded-full border border-rose-400/70 bg-rose-500/90 text-[10px] font-bold text-white active:scale-95"
                    aria-label="Disparar arma"
                  >
                    <Crosshair className="h-5 w-5" />
                    <span>Disparar</span>
                  </button>

                  <button
                    type="button"
                    onPointerDown={(e) => e.stopPropagation()}
                    onClick={onPrimaryInteract}
                    className={`flex h-13 w-13 flex-col items-center justify-center rounded-full border text-[10px] font-semibold active:scale-95 ${
                      telemetry.prompt
                        ? 'border-emerald-300 bg-emerald-500 text-slate-950'
                        : 'border-white/25 bg-[#080d1c]/85 text-slate-100'
                    }`}
                  >
                    <ScanSearch className="h-5 w-5" />
                    <span>{interactLabel}</span>
                  </button>

                  <button
                    type="button"
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      e.currentTarget.setPointerCapture(e.pointerId);
                      onBoostOrJump(true);
                    }}
                    onPointerUp={(e) => {
                      e.stopPropagation();
                      onBoostOrJump(false);
                    }}
                    onPointerCancel={() => onBoostOrJump(false)}
                    className={`flex h-14 w-14 flex-col items-center justify-center rounded-full border text-[10px] font-bold text-slate-950 active:scale-95 ${
                      telemetry.vehicleMode === 'rover'
                        ? 'border-amber-300/80 bg-amber-400'
                        : telemetry.isSwimming
                          ? 'border-teal-300/80 bg-teal-400'
                          : 'border-sky-300/60 bg-sky-500/90'
                    }`}
                  >
                    {telemetry.vehicleMode === 'rover' ? (
                      <>
                        <Flame className="h-5 w-5" />
                        <span>Nitro</span>
                      </>
                    ) : telemetry.isSwimming ? (
                      <>
                        <Waves className="h-5 w-5" />
                        <span>Subir</span>
                      </>
                    ) : (
                      <>
                        <Zap className="h-5 w-5" />
                        <span>Jetpack</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            )}
          </>
        ) : (
          <div className={`flex flex-col gap-2 ${isLeftHanded ? 'items-start' : 'items-end'}`}>
            {telemetry.canLandPlanetId && (
              <button
                type="button"
                onPointerDown={(e) => e.stopPropagation()}
                onClick={() => onLand(telemetry.canLandPlanetId!)}
                className="flex h-12 items-center gap-1.5 rounded-full border border-emerald-300 bg-emerald-500 px-4 text-xs font-bold text-slate-950 active:scale-95"
              >
                <Rocket className="h-4 w-4" />
                <span>Aterrizar {PLANET_MAP[telemetry.canLandPlanetId].name}</span>
              </button>
            )}

            <div className="flex items-end gap-2.5">
              <button
                type="button"
                onPointerDown={(e) => {
                  e.stopPropagation();
                  e.currentTarget.setPointerCapture(e.pointerId);
                  onFire();
                  onSetFiring(true);
                }}
                onPointerUp={(e) => {
                  e.stopPropagation();
                  onSetFiring(false);
                }}
                onPointerCancel={() => onSetFiring(false)}
                className="flex h-13 w-13 flex-col items-center justify-center rounded-full border border-rose-400/70 bg-rose-500/90 text-[10px] font-bold text-white active:scale-95"
                aria-label="Disparar cañones"
              >
                <Crosshair className="h-5 w-5" />
                <span>Disparar</span>
              </button>

              <div className="flex flex-col gap-2">
                <button
                  type="button"
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    e.currentTarget.setPointerCapture(e.pointerId);
                    onPitchChange(1);
                  }}
                  onPointerUp={(e) => {
                    e.stopPropagation();
                    onPitchChange(0);
                  }}
                  onPointerCancel={() => onPitchChange(0)}
                  className="flex h-11 w-11 items-center justify-center rounded-full border border-white/25 bg-[#080d1c]/85 text-slate-100 active:scale-95"
                  aria-label="Subir nave"
                >
                  <ArrowUp className="h-5 w-5" />
                </button>
                <button
                  type="button"
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    e.currentTarget.setPointerCapture(e.pointerId);
                    onPitchChange(-1);
                  }}
                  onPointerUp={(e) => {
                    e.stopPropagation();
                    onPitchChange(0);
                  }}
                  onPointerCancel={() => onPitchChange(0)}
                  className="flex h-11 w-11 items-center justify-center rounded-full border border-white/25 bg-[#080d1c]/85 text-slate-100 active:scale-95"
                  aria-label="Bajar nave"
                >
                  <ArrowDown className="h-5 w-5" />
                </button>
              </div>

              <button
                type="button"
                onPointerDown={(e) => {
                  e.stopPropagation();
                  e.currentTarget.setPointerCapture(e.pointerId);
                  onBoostOrJump(true);
                }}
                onPointerUp={(e) => {
                  e.stopPropagation();
                  onBoostOrJump(false);
                }}
                onPointerCancel={() => onBoostOrJump(false)}
                className="flex h-14 w-14 flex-col items-center justify-center rounded-full border border-amber-300/70 bg-amber-500 text-[10px] font-bold text-slate-950 active:scale-95"
              >
                <Flame className="h-5 w-5" />
                <span>Turbo</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
