export type GamePhase =
  | 'title'
  | 'playing'
  | 'paused'
  | 'note'
  | 'jumpscare'
  | 'gameover'
  | 'victory';

export type MonsterState = 'hidden' | 'patrol' | 'investigate' | 'chase' | 'search';

export type StoryStage =
  | 'bathroom_intro'
  | 'explore_to_tv'
  | 'ch2_living_light'
  | 'return_for_ep2'
  | 'ch3_radio_phone'
  | 'return_for_ep3'
  | 'ch4_kitchen_stove_key'
  | 'return_for_ep4'
  | 'ch5_clock_and_photos'
  | 'return_for_ep5'
  | 'ch6_collect_fuses'
  | 'return_for_ep6'
  | 'ch7_junction_boxes'
  | 'return_for_ep7'
  | 'ch8_find_tapes'
  | 'return_for_ep8'
  | 'ch9_basement_breaker'
  | 'return_for_ep9'
  | 'ch10_steam_valves'
  | 'return_for_ep10'
  | 'ch11_bedroom_safe'
  | 'return_for_ep11'
  | 'ch12_seal_and_cylinders'
  | 'return_for_ep12'
  | 'ch13_master_key'
  | 'ch14_escape_house';

export interface LoreNote {
  id: string;
  title: string;
  date: string;
  body: string;
  kind: 'note' | 'tape' | 'phone';
}

export interface SubTaskItem {
  label: string;
  done: boolean;
}

export interface SavedCheckpoint {
  stage: StoryStage;
  chapterNumber: number;
  elapsedSeconds: number;
  hasBasementKey: boolean;
  hasMasterKey: boolean;
  hasSilverSeal: boolean;
  livingLightOn: boolean;
  radioOff: boolean;
  phoneChecked: boolean;
  stoveOff: boolean;
  clockChecked: boolean;
  photosCollected: number;
  junctionsReset: number;
  basementPowerOn: boolean;
  fusesCollected: number;
  tapesCollected: number;
  valvesClosed: number;
  cylindersCollected: number;
  sealPlaced: boolean;
  notesFound: number;
}

export interface HudSnapshot {
  phase: GamePhase;
  stage: StoryStage;
  chapterNumber: number;
  totalChapters: number;
  chapterTitle: string;
  objectiveTitle: string;
  objectiveHint: string;
  subTasks: SubTaskItem[];
  cartoonLine: string | null;
  cartoonMood: 'friendly' | 'uneasy' | 'twisted' | 'angry' | null;
  timerSeconds: number | null;
  timerUrgent: boolean;
  hasBasementKey: boolean;
  hasMasterKey: boolean;
  hasSilverSeal: boolean;
  fusesCollected: number;
  tapesCollected: number;
  valvesClosed: number;
  notesFound: number;
  totalNotes: number;
  battery: number;
  batteriesReserve: number;
  flashlightOn: boolean;
  stamina: number;
  isCrouching: boolean;
  isHiding: boolean;
  isSprinting: boolean;
  fearLevel: number;
  isBlackout: boolean;
  scareFlash: number;
  monsterState: MonsterState;
  monsterDistance: number;
  promptText: string | null;
  promptKey: string | null;
  statusMessage: string | null;
  deathReason: string | null;
  activeNote: LoreNote | null;
  elapsedSeconds: number;
  bestTimeSeconds: number | null;
  hasSavedCheckpoint: boolean;
  savedChapterNumber: number | null;
  muted: boolean;
  volume: number;
  sensitivity: number;
  pointerLocked: boolean;
  roomName: string;
  floorLabel: string;
  webglError: string | null;
  fps?: number;
}

export interface AABB {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  minY: number;
  maxY: number;
  tag?: string;
}

export interface FloorZone {
  name: string;
  floorLabel: string;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  y: number;
}

export interface StairZone {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  startZ: number;
  endZ: number;
  startY: number;
  endY: number;
}
