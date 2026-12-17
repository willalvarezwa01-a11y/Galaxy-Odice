import { MISSIONS, PLANET_MAP } from './planetsData';
import { MissionDefinition, MissionObjective, SaveState } from './types';

export function getObjectiveProgress(obj: MissionObjective, state: SaveState): { current: number; target: number; done: boolean } {
  let current = 0;

  switch (obj.type) {
    case 'scan_planet_flora': {
      if (obj.planetId) {
        const planet = PLANET_MAP[obj.planetId];
        current = planet.flora.filter((f) => state.scannedSpecies.includes(f.id)).length;
      }
      break;
    }
    case 'scan_planet_fauna': {
      if (obj.planetId) {
        const planet = PLANET_MAP[obj.planetId];
        current = planet.fauna.filter((f) => state.scannedSpecies.includes(f.id)).length;
      }
      break;
    }
    case 'visit_planet': {
      if (obj.planetId) {
        current = state.visitedPlanets.includes(obj.planetId) ? 1 : 0;
      }
      break;
    }
    case 'enter_space': {
      current = state.mode === 'space' || state.visitedPlanets.length > 1 ? 1 : 0;
      break;
    }
    case 'build_structure': {
      if (obj.structureType) {
        current = state.structures.filter((s) => s.type === obj.structureType).length;
      }
      break;
    }
    case 'build_on_planet': {
      if (obj.planetId && obj.structureType) {
        current = state.structures.filter((s) => s.planetId === obj.planetId && s.type === obj.structureType).length;
      }
      break;
    }
    case 'collect_resources': {
      current = state.collectedNodesCount;
      break;
    }
    case 'scan_total_species': {
      current = state.scannedSpecies.length;
      break;
    }
    case 'defeat_drones': {
      current = state.dronesDefeatedCount;
      break;
    }
    case 'craft_weapon': {
      current = Math.max(0, state.unlockedWeapons.length - 1);
      break;
    }
  }

  const clamped = Math.min(current, obj.targetCount);
  return {
    current: clamped,
    target: obj.targetCount,
    done: clamped >= obj.targetCount,
  };
}

export function isMissionComplete(mission: MissionDefinition, state: SaveState): boolean {
  return mission.objectives.every((obj) => getObjectiveProgress(obj, state).done);
}

export function getActiveMission(state: SaveState): MissionDefinition | null {
  for (const m of MISSIONS) {
    if (!state.completedMissions.includes(m.id)) {
      return m;
    }
  }
  return null;
}
