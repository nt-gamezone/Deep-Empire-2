export const RES_KEYS = ['gold', 'wood', 'stone', 'steel', 'food', 'oil', 'research'] as const;
export type ResKey = (typeof RES_KEYS)[number];
export type Res = Record<ResKey, number>;
export type Cost = Partial<Res>;
export type Domain = 'land' | 'sea' | 'air';
export type Rule = 'land' | 'coast' | 'forest' | 'hill' | 'road';
export type Stance = 'war' | 'peace' | 'ally';
export type Difficulty = 'easy' | 'normal' | 'hard';

export interface BuildingDef {
  id: string; name: string; category: string; desc: string; cost: Cost; time: number; hp: number;
  rule: Rule; size: number; maxLevel: number; upkeep: number; energy: number; workers: number;
  housing: number; storage: number; produces: Cost; consumes: Cost; requires?: string;
  defense?: { attack: number; range: number };
}
export interface UnitDef {
  id: string; name: string; domain: Domain; building: string; desc: string; hp: number; attack: number;
  defense: number; range: number; speed: number; sight: number; cost: Cost; time: number;
  vs: { land: number; sea: number; air: number; building: number }; upkeep: Cost; requires?: string;
  cargo?: number; fuel?: number; ammo?: number; stealth?: boolean; detector?: boolean; airbase?: boolean;
}
export interface TechDef {
  id: string; name: string; category: string; desc: string; cost: Cost; time: number;
  requires: string[]; mods: Record<string, number>;
}
export interface MissionDef {
  id: string; category: string; title: string; type: string; count: number; reward: Cost; target?: string;
}

export interface Building {
  id: number; type: string; faction: number; island: number; tx: number; tz: number; rot: number;
  level: number; hp: number; progress: number; upgrading: boolean;
  queue: { unit: string; left: number }[]; cooldown: number; hitAt: number;
}
export type OrderKind = 'idle' | 'move' | 'attack' | 'patrol' | 'return';
export interface Order { kind: OrderKind; x: number; z: number; target?: number; ox?: number; oz?: number }
export interface Unit {
  id: number; type: string; faction: number; x: number; z: number; heading: number; hp: number;
  order: Order; resume: Order | null; path: [number, number][]; cooldown: number; fuel: number;
  ammo: number; home: number; cargo: Unit[]; landed: boolean; revealed: number; chase: number;
}
export interface Faction {
  id: number; name: string; color: [number, number, number]; res: Res; pop: number; tech: string[];
  researching: { id: string; left: number } | null; relation: number; stance: Stance; since: number;
  flow: { prod: Res; cons: Res }; energy: { supply: number; demand: number }; housing: number;
  storage: number; shortages: string[]; alive: boolean;
  ai: { think: number; attack: number; target: number };
}
export interface Island {
  id: number; name: string; owner: number; cx: number; cz: number; seed: number;
  discovered: boolean; capture: number; captor: number;
}
export interface GameState {
  seed: number; time: number; difficulty: Difficulty; factions: Faction[]; islands: Island[];
  buildings: Building[]; units: Unit[]; missions: string[]; nextId: number;
  stats: { trained: Record<Domain, number>; kills: number; losses: number };
  result: 'victory' | 'defeat' | null;
}
export type GameEvent =
  | { type: 'notify'; text: string; tone: 'info' | 'good' | 'bad' }
  | { type: 'shot'; x: number; z: number; y: number; tx: number; tz: number; ty: number; heavy: boolean; damage: number; mine: boolean }
  | { type: 'explode'; x: number; z: number; y: number; big: boolean }
  | { type: 'built'; x: number; z: number; y: number; mine: boolean }
  | { type: 'trained'; mine: boolean }
  | { type: 'captured'; island: number }
  | { type: 'result'; result: 'victory' | 'defeat' };
