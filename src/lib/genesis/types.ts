// Shared structured types for the Lorebound Genesis Engine (browser-safe).

export type TimeUnit = "seconds" | "minutes" | "hours" | "days" | "months" | "years";

export type WorldClock = {
  year: number;
  month: number; // 1..12
  day: number; // 1..30
  hour: number; // 0..23
  minute: number; // 0..59
  second: number; // 0..59
  totalSeconds: number;
};

export type WorldEvolutionEntry = {
  id: string;
  atSeconds: number;
  change: string;
  cause: string;
  gradual: boolean;
};

export type WorldProfile = {
  name: string;
  genre: string;
  summary: string;
  geography: string[];
  civilizations: string[];
  species: string[];
  governments: string[];
  economies: string[];
  religions: string[];
  technology: string;
  science: string;
  supernatural: string;
  cosmology: string;
  realityRules: string[];
  resources: string[];
  conflicts: string[];
  historicalEvents: string[];
  evolutionLog: WorldEvolutionEntry[];
};

export type PotentialDimension =
  | "physical"
  | "intellectual"
  | "social"
  | "political"
  | "strategic"
  | "technical"
  | "psychological"
  | "supernatural"
  | "leadership";

export type DimensionScore = {
  current: number; // 0..100 current ability
  potential: number; // 0..100 dynamic ceiling/trajectory
  trend: "rising" | "steady" | "stagnant" | "regressing";
};

export type DynamicPotentialProfile = Record<PotentialDimension, DimensionScore>;

export type NpcPsychology = {
  traits: string[];
  values: string[];
  beliefs: string[];
  internalConflicts: string[];
  insecurities: string[];
  moralBoundaries: string[];
  emotionalState: string;
  trust: number; // -100..100
  loyalty: number; // -100..100
  resentment: number; // 0..100
  jealousy: number; // 0..100
  fear: number; // 0..100
  ambition: number; // 0..100
};

export type NpcExperience = {
  id: string;
  atSeconds: number;
  summary: string;
  impact: string;
  dimensions?: PotentialDimension[];
};

export type AntagonistProfile = {
  active: boolean;
  cause: string;
  worldview: string;
  plan: string;
  targetsPlayer: boolean; // false by default — antagonists act independently
  weaknesses: string[];
  timeline: string;
};

export type GenesisNpc = {
  id: string;
  name: string;
  age: string;
  role: string;
  background: string;
  location: string;
  motivations: string[];
  goals: string[];
  fears: string[];
  strengths: string[];
  weaknesses: string[];
  skills: string[];
  abilities: string[];
  knownFacts: string[]; // strict knowledge boundary
  resources: string[];
  relationships: { targetId: string; targetName: string; kind: string; notes: string }[];
  circumstances: string;
  ambitions: string[];
  ordinary: boolean; // ordinary NPCs are allowed to remain ordinary
  psychology: NpcPsychology;
  potential: DynamicPotentialProfile;
  experiences: NpcExperience[];
  antagonist?: AntagonistProfile | undefined;
};

export type GenesisFaction = {
  id: string;
  name: string;
  kind: string;
  objectives: string[];
  resources: string[];
  relationships: { factionName: string; stance: string }[];
  conflicts: string[];
  currentActivities: string[];
  lastUpdatedSeconds: number;
};

export type StorylineKind =
  | "main"
  | "parallel"
  | "hidden"
  | "npc"
  | "political"
  | "mystery"
  | "faction"
  | "personal"
  | "historical";

export type EmergentStoryline = {
  id: string;
  title: string;
  kind: StorylineKind;
  summary: string;
  involved: string[];
  status: "active" | "dormant" | "resolved";
  playerAware: boolean;
  nextPossibleBeat: string;
  updatedAtSeconds: number;
};

export type PowerAbility = {
  id: string;
  ownerId: string;
  ownerName: string;
  name: string;
  category: "magic" | "supernatural" | "martial" | "technology" | "biological" | "spiritual" | "dimensional" | "custom";
  source: string;
  activation: string;
  capabilities: string[];
  limitations: string[];
  costs: string[];
  conditions: string[];
  range: string;
  weaknesses: string[];
  counters: string[];
  failureConditions: string[];
  discoveryStatus: "theoretical" | "learned" | "demonstrated" | "mastered";
  acquisitionCause: string;
  mastery: number; // 0..100
  theoreticalPotential: number; // 0..100
};

export type GenesisMystery = {
  id: string;
  title: string;
  hiddenTruth: string;
  origin: string;
  involvedEntities: string[];
  historicalContext: string;
  clues: { id: string; text: string; discovered: boolean }[];
  evidence: string[];
  falseInterpretations: string[];
  discoveryPaths: string[];
  consequences: string[];
  status: "hidden" | "investigating" | "solved";
};

export type ConsequenceCategory =
  | "immediate"
  | "delayed"
  | "indirect"
  | "social"
  | "political"
  | "economic"
  | "psychological"
  | "environmental"
  | "relationship"
  | "historical";

export type GenesisConsequence = {
  id: string;
  cause: string;
  effect: string;
  category: ConsequenceCategory;
  affectedEntities: string[];
  triggerAtSeconds: number;
  resolved: boolean;
  createdAtSeconds: number;
};

export type GenesisPossibility = {
  id: string;
  title: string;
  description: string;
  drivers: string[];
  likelihood: "low" | "moderate" | "high";
  involved: string[];
};

export type WorldSimEvent = {
  id: string;
  atSeconds: number;
  title: string;
  summary: string;
  cause: string;
  involved: string[];
  fingerprint: string;
};

export type GenesisCheckpoint = {
  id: string;
  createdAtSeconds: number;
  chapter: string;
  completed: boolean;
  activeScene: string;
  npcPositions: { npcId: string; name: string; location: string; circumstances: string }[];
  ongoingEvents: string[];
  unresolvedActions: string[];
};

export type GenesisChapterSummary = {
  chapter: string;
  atSeconds: number;
  characterDevelopment: string[];
  npcDevelopment: string[];
  relationships: string[];
  events: string[];
  factionDevelopments: string[];
  discoveries: string[];
  consequences: string[];
  newCanon: string[];
  unresolvedThreads: string[];
};

export type ContinuityWarning = {
  id: string;
  kind: "canon" | "chronology" | "entity" | "knowledge_leak" | "duplicate" | "contradiction";
  message: string;
  atSeconds: number;
};

export type GenesisState = {
  version: number;
  initialized: boolean;
  clock: WorldClock;
  world: WorldProfile;
  npcs: GenesisNpc[];
  factions: GenesisFaction[];
  storylines: EmergentStoryline[];
  abilities: PowerAbility[];
  mysteries: GenesisMystery[];
  consequences: GenesisConsequence[];
  possibilities: GenesisPossibility[];
  events: WorldSimEvent[];
  canonRecords: string[];
  checkpoints: GenesisCheckpoint[];
  chapterSummaries: GenesisChapterSummary[];
  warnings: ContinuityWarning[];
  auditLog: { atSeconds: number; module: string; action: string }[];
  updatedAt: number;
};