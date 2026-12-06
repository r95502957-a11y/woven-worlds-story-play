// World Genesis, Adaptive Genesis, NPC Genesis, Dynamic Potential, NPC Psychology, and Antagonist Evolution.
import type {
  AntagonistProfile,
  DynamicPotentialProfile,
  GenesisNpc,
  NpcExperience,
  NpcPsychology,
  PotentialDimension,
  WorldEvolutionEntry,
  WorldProfile,
} from "./types";

export const POTENTIAL_DIMENSIONS: PotentialDimension[] = [
  "physical",
  "intellectual",
  "social",
  "political",
  "strategic",
  "technical",
  "psychological",
  "supernatural",
  "leadership",
];

const clamp = (n: number, min: number, max: number) => Math.max(min, Math.min(max, Math.round(n)));

export function emptyWorldProfile(name = "Untitled World", genre = "Mixed"): WorldProfile {
  return {
    name,
    genre,
    summary: "",
    geography: [],
    civilizations: [],
    species: [],
    governments: [],
    economies: [],
    religions: [],
    technology: "",
    science: "",
    supernatural: "",
    cosmology: "",
    realityRules: [],
    resources: [],
    conflicts: [],
    historicalEvents: [],
    evolutionLog: [],
  };
}

/** Adaptive Genesis: records an organic world transformation only when backed by a plausible in-world cause. */
export function evolveWorld(
  world: WorldProfile,
  change: string,
  cause: string,
  atSeconds: number,
  gradual = true,
): WorldProfile {
  if (!change.trim() || !cause.trim()) return world;
  const entry: WorldEvolutionEntry = {
    id: `evo-${world.evolutionLog.length + 1}`,
    atSeconds,
    change: change.trim(),
    cause: cause.trim(),
    gradual,
  };
  return {
    ...world,
    evolutionLog: [...world.evolutionLog, entry],
  };
}

export function defaultPotentialProfile(baseCurrent = 25, basePotential = 50): DynamicPotentialProfile {
  const out = {} as DynamicPotentialProfile;
  for (const dim of POTENTIAL_DIMENSIONS) {
    out[dim] = { current: clamp(baseCurrent, 0, 100), potential: clamp(basePotential, 0, 100), trend: "steady" };
  }
  return out;
}

export function defaultPsychology(traits: string[] = ["pragmatic"]): NpcPsychology {
  return {
    traits,
    values: [],
    beliefs: [],
    internalConflicts: [],
    insecurities: [],
    moralBoundaries: [],
    emotionalState: "composed",
    trust: 0,
    loyalty: 0,
    resentment: 0,
    jealousy: 0,
    fear: 10,
    ambition: 30,
  };
}

export function createGenesisNpc(
  input: Partial<GenesisNpc> & { id: string; name: string },
): GenesisNpc {
  return {
    id: input.id,
    name: input.name.trim(),
    age: input.age ?? "Unknown",
    role: input.role ?? "Civilian",
    background: input.background ?? "",
    location: input.location ?? "Unknown",
    motivations: input.motivations ?? [],
    goals: input.goals ?? [],
    fears: input.fears ?? [],
    strengths: input.strengths ?? [],
    weaknesses: input.weaknesses ?? [],
    skills: input.skills ?? [],
    abilities: input.abilities ?? [],
    knownFacts: input.knownFacts ?? [],
    resources: input.resources ?? [],
    relationships: input.relationships ?? [],
    circumstances: input.circumstances ?? "Going about daily life",
    ambitions: input.ambitions ?? [],
    ordinary: input.ordinary ?? true,
    psychology: { ...defaultPsychology(), ...(input.psychology ?? {}) },
    potential: input.potential ?? defaultPotentialProfile(input.ordinary === false ? 35 : 20, input.ordinary === false ? 65 : 40),
    experiences: input.experiences ?? [],
    ...(input.antagonist ? { antagonist: input.antagonist } : {}),
  };
}

/**
 * Dynamic Potential Engine:
 * Updates an NPC's experience log and adjusts dynamic potential & current ability
 * based on causal experiences. Ordinary NPCs without driving ambition/opportunity remain ordinary.
 */
export function applyNpcExperience(
  npc: GenesisNpc,
  exp: Omit<NpcExperience, "id">,
  deltas: Partial<Record<PotentialDimension, { currentDelta?: number; potentialDelta?: number }>>,
  psychDelta?: Partial<Pick<NpcPsychology, "trust" | "loyalty" | "resentment" | "jealousy" | "fear" | "ambition" | "emotionalState">>,
): GenesisNpc {
  const nextPotential: DynamicPotentialProfile = { ...npc.potential };
  for (const dim of POTENTIAL_DIMENSIONS) {
    const d = deltas[dim];
    if (!d) continue;
    const cur = nextPotential[dim];
    const pDelta = d.potentialDelta ?? 0;
    const cDelta = d.currentDelta ?? 0;
    const potential = clamp(cur.potential + pDelta, 0, 100);
    const current = clamp(cur.current + cDelta, 0, Math.max(cur.current, potential));
    const trend =
      pDelta > 0 || cDelta > 0
        ? "rising"
        : pDelta < 0 || cDelta < 0
          ? "regressing"
          : cur.trend;
    nextPotential[dim] = { current, potential, trend };
  }

  const psych: NpcPsychology = {
    ...npc.psychology,
    trust: clamp(npc.psychology.trust + (psychDelta?.trust ?? 0), -100, 100),
    loyalty: clamp(npc.psychology.loyalty + (psychDelta?.loyalty ?? 0), -100, 100),
    resentment: clamp(npc.psychology.resentment + (psychDelta?.resentment ?? 0), 0, 100),
    jealousy: clamp(npc.psychology.jealousy + (psychDelta?.jealousy ?? 0), 0, 100),
    fear: clamp(npc.psychology.fear + (psychDelta?.fear ?? 0), 0, 100),
    ambition: clamp(npc.psychology.ambition + (psychDelta?.ambition ?? 0), 0, 100),
    emotionalState: psychDelta?.emotionalState ?? npc.psychology.emotionalState,
  };

  const entry: NpcExperience = {
    id: `exp-${npc.experiences.length + 1}`,
    ...exp,
  };

  return {
    ...npc,
    potential: nextPotential,
    psychology: psych,
    experiences: [...npc.experiences, entry],
  };
}

/**
 * Antagonist Evolution Engine:
 * Evaluates whether an NPC independently develops into an antagonist from their own
 * resentment, conflicting ambitions, or causal experiences. Never forces targeting the player.
 */
export function evaluateAntagonistEvolution(
  npc: GenesisNpc,
  cause: string,
  worldview: string,
  plan: string,
  targetsPlayer = false,
): GenesisNpc {
  const hasCausalPressure =
    cause.trim().length > 0 &&
    (npc.psychology.resentment >= 40 || npc.psychology.ambition >= 60 || npc.psychology.fear >= 60 || npc.experiences.length >= 2);
  if (!hasCausalPressure) return npc;
  const antagonist: AntagonistProfile = {
    active: true,
    cause: cause.trim(),
    worldview: worldview.trim() || npc.psychology.beliefs[0] || "Self-preservation and ambition",
    plan: plan.trim() || npc.goals[0] || "Consolidate influence independently",
    targetsPlayer,
    weaknesses: npc.weaknesses.length ? npc.weaknesses : ["Limited information"],
    timeline: "Developing independently",
  };
  return {
    ...npc,
    ordinary: false,
    antagonist,
  };
}

/** Strict Knowledge Boundary check: returns true only if the NPC has plausibly acquired the fact. */
export function npcKnowsFact(npc: GenesisNpc, factNeedle: string): boolean {
  const needle = factNeedle.trim().toLowerCase();
  if (!needle) return false;
  return npc.knownFacts.some((f) => f.toLowerCase().includes(needle));
}

/** Grants a fact to an NPC only through an explicit channel; deduplicates. */
export function grantNpcKnowledge(npc: GenesisNpc, fact: string): GenesisNpc {
  const clean = fact.trim();
  if (!clean || npcKnowsFact(npc, clean)) return npc;
  return { ...npc, knownFacts: [...npc.knownFacts, clean] };
}