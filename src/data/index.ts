import buildings from './buildings.json';
import units from './units.json';
import research from './research.json';
import missions from './missions.json';
import type { BuildingDef, UnitDef, TechDef, MissionDef } from '../core/types';

const index = <T extends { id: string }>(list: T[]): Record<string, T> =>
  Object.fromEntries(list.map((d) => [d.id, d]));

export const BUILDING_LIST = buildings as unknown as BuildingDef[];
export const UNIT_LIST = units as unknown as UnitDef[];
export const TECH_LIST = research as unknown as TechDef[];
export const MISSION_LIST = missions as unknown as MissionDef[];
export const BUILDINGS = index(BUILDING_LIST);
export const UNITS = index(UNIT_LIST);
export const TECHS = index(TECH_LIST);
