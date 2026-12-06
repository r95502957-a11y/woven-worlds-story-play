// World Simulation (World Clock), Emergent Story, Power System Evolution, Mystery, Consequence, and Possibility Engines.
import type {
  ConsequenceCategory,
  EmergentStoryline,
  GenesisConsequence,
  GenesisFaction,
  GenesisMystery,
  GenesisNpc,
  GenesisPossibility,
  GenesisState,
  PowerAbility,
  TimeUnit,
  WorldClock,
  WorldSimEvent,
} from "./types";

const UNIT_SECONDS: Record<TimeUnit, number> = {
  seconds: 1,
  minutes: 60,
  hours: 3600,
  days: 86_400,
  months: 86_400 * 30,
  years: 86_400 * 360,
};

export function createWorldClock(year = 1, month = 1, day = 1, hour = 8, minute = 0, second = 0): WorldClock {
  const totalSeconds =
    (year - 1) * UNIT_SECONDS.years +
    (month - 1) * UNIT_SECONDS.months +
    (day - 1) * UNIT_SECONDS.days +
    hour * UNIT_SECONDS.hours +
    minute * UNIT_SECONDS.minutes +
    second;
  return { year, month, day, hour, minute, second, totalSeconds };
}

export function advanceWorldClock(clock: WorldClock, amount: number, unit: TimeUnit): WorldClock {
  const delta = Math.max(0, Math.floor(amount)) * UNIT_SECONDS[unit];
  const total = clock.totalSeconds + delta;
  const year = Math.floor(total / UNIT_SECONDS.years) + 1;
  let rem = total % UNIT_SECONDS.years;
  const month = Math.floor(rem / UNIT_SECONDS.months) + 1;
  rem %= UNIT_SECONDS.months;
  const day = Math.floor(rem / UNIT_SECONDS.days) + 1;
  rem %= UNIT_SECONDS.days;
  const hour = Math.floor(rem / UNIT_SECONDS.hours);
  rem %= UNIT_SECONDS.hours;
  const minute = Math.floor(rem / UNIT_SECONDS.minutes);
  const second = rem % UNIT_SECONDS.minutes;
  return { year, month, day, hour, minute, second, totalSeconds: total };
}

export function formatWorldClock(clock: WorldClock): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `Year ${clock.year}, Month ${clock.month}, Day ${clock.day} · ${pad(clock.hour)}:${pad(clock.minute)}`;
}

export function eventFingerprint(title: string, cause: string): string {
  return `${title.trim().toLowerCase()}|${cause.trim().toLowerCase()}`.replace(/\s+/g, " ");
}

/** Power System Evolution: registers an ability only when backed by a valid acquisition/discovery cause. */
export function registerPowerAbility(
  abilities: PowerAbility[],
  ability: PowerAbility,
): PowerAbility[] {
  if (!ability.name.trim() || !ability.acquisitionCause.trim()) return abilities;
  const exists = abilities.some(
    (a) => a.ownerId === ability.ownerId && a.name.toLowerCase() === ability.name.trim().toLowerCase(),
  );
  if (exists) return abilities;
  return [...abilities, ability];
}

/** Mystery Generation Engine: ensures every mystery has a fixed hidden truth and origin. */
export function addGenesisMystery(
  mysteries: GenesisMystery[],
  mystery: GenesisMystery,
): GenesisMystery[] {
  if (!mystery.title.trim() || !mystery.hiddenTruth.trim() || !mystery.origin.trim()) return mysteries;
  if (mysteries.some((m) => m.title.toLowerCase() === mystery.title.trim().toLowerCase())) return mysteries;
  return [...mysteries, mystery];
}

/** Consequence Engine: records a persistent consequence (immediate or delayed). */
export function recordConsequence(
  consequences: GenesisConsequence[],
  input: {
    cause: string;
    effect: string;
    category: ConsequenceCategory;
    affectedEntities: string[];
    delaySeconds?: number;
    nowSeconds: number;
  },
): GenesisConsequence[] {
  if (!input.cause.trim() || !input.effect.trim()) return consequences;
  const item: GenesisConsequence = {
    id: `cons-${consequences.length + 1}`,
    cause: input.cause.trim(),
    effect: input.effect.trim(),
    category: input.category,
    affectedEntities: input.affectedEntities,
    triggerAtSeconds: input.nowSeconds + Math.max(0, input.delaySeconds ?? 0),
    resolved: false,
    createdAtSeconds: input.nowSeconds,
  };
  return [...consequences, item];
}

/** Possibility Engine: derives multiple plausible future developments without forcing any outcome. */
export function evaluatePossibilities(state: GenesisState): GenesisPossibility[] {
  const out: GenesisPossibility[] = [];
  for (const faction of state.factions.slice(0, 3)) {
    if (faction.objectives[0]) {
      out.push({
        id: `poss-fac-${faction.id}`,
        title: `${faction.name} advances: ${faction.objectives[0]}`,
        description: `${faction.name} may push its current objective using its available resources.`,
        drivers: [faction.objectives[0], ...(faction.conflicts.slice(0, 1))],
        likelihood: faction.conflicts.length > 0 ? "high" : "moderate",
        involved: [faction.name],
      });
    }
  }
  for (const npc of state.npcs.filter((n) => n.antagonist?.active || n.goals.length > 0).slice(0, 3)) {
    const goal = npc.antagonist?.active ? npc.antagonist.plan : npc.goals[0];
    if (!goal) continue;
    out.push({
      id: `poss-npc-${npc.id}`,
      title: `${npc.name}: ${goal}`,
      description: npc.antagonist?.active
        ? `${npc.name} may act independently on their plan (${npc.antagonist.cause}).`
        : `${npc.name} may pursue their personal goal if circumstances permit.`,
      drivers: [goal, npc.circumstances],
      likelihood: npc.psychology.ambition >= 60 ? "high" : "moderate",
      involved: [npc.name],
    });
  }
  return out;
}

/**
 * Event-driven World Simulation:
 * Advances the World Clock by (amount, unit), triggers due delayed consequences,
 * advances independent faction activities, and generates causal world events without
 * requiring the player's presence or forcing outcomes.
 */
export function simulateWorldAdvance(
  state: GenesisState,
  amount: number,
  unit: TimeUnit,
): { state: GenesisState; generatedEvents: WorldSimEvent[]; triggeredConsequences: GenesisConsequence[] } {
  const nextClock = advanceWorldClock(state.clock, amount, unit);
  const seenFingerprints = new Set(state.events.map((e) => e.fingerprint));
  const generatedEvents: WorldSimEvent[] = [];
  const triggeredConsequences: GenesisConsequence[] = [];

  // 1. Trigger delayed consequences whose time has arrived
  const consequences = state.consequences.map((c) => {
    if (!c.resolved && c.triggerAtSeconds <= nextClock.totalSeconds) {
      const resolved = { ...c, resolved: true };
      triggeredConsequences.push(resolved);
      const fp = eventFingerprint(`Consequence: ${c.effect}`, c.cause);
      if (!seenFingerprints.has(fp)) {
        seenFingerprints.add(fp);
        generatedEvents.push({
          id: `evt-${state.events.length + generatedEvents.length + 1}`,
          atSeconds: nextClock.totalSeconds,
          title: `Consequence: ${c.effect}`,
          summary: `Triggered by ${c.cause}.`,
          cause: c.cause,
          involved: c.affectedEntities,
          fingerprint: fp,
        });
      }
      return resolved;
    }
    return c;
  });

  // 2. Advance independent faction activities when at least 1 day elapses
  const elapsedDays = (nextClock.totalSeconds - state.clock.totalSeconds) / UNIT_SECONDS.days;
  const factions: GenesisFaction[] = state.factions.map((f) => {
    if (elapsedDays < 1 || !f.objectives[0]) return f;
    const activity = `Progressed "${f.objectives[0]}" (${formatWorldClock(nextClock)})`;
    const fp = eventFingerprint(`${f.name} activity`, `${f.objectives[0]}@${nextClock.day}`);
    if (!seenFingerprints.has(fp)) {
      seenFingerprints.add(fp);
      generatedEvents.push({
        id: `evt-${state.events.length + generatedEvents.length + 1}`,
        atSeconds: nextClock.totalSeconds,
        title: `${f.name} advances its agenda`,
        summary: `${f.name} independently pursued "${f.objectives[0]}".`,
        cause: f.objectives[0],
        involved: [f.name],
        fingerprint: fp,
      });
    }
    return {
      ...f,
      currentActivities: [...f.currentActivities.slice(-4), activity],
      lastUpdatedSeconds: nextClock.totalSeconds,
    };
  });

  // 3. Advance independent non-ordinary NPC storylines
  const npcs: GenesisNpc[] = state.npcs.map((n) => {
    if (elapsedDays < 1 || n.ordinary || !n.goals[0]) return n;
    return {
      ...n,
      circumstances: `Working toward: ${n.goals[0]}`,
    };
  });

  const storylines: EmergentStoryline[] = state.storylines.map((st) =>
    st.status === "active" && elapsedDays >= 1
      ? { ...st, updatedAtSeconds: nextClock.totalSeconds }
      : st,
  );

  const nextState: GenesisState = {
    ...state,
    clock: nextClock,
    factions,
    npcs,
    storylines,
    consequences,
    events: [...state.events, ...generatedEvents].slice(-120),
    auditLog: [
      ...state.auditLog.slice(-40),
      {
        atSeconds: nextClock.totalSeconds,
        module: "WorldSimulation",
        action: `Advanced ${amount} ${unit} (${generatedEvents.length} events, ${triggeredConsequences.length} consequences)`,
      },
    ],
    updatedAt: Date.now(),
  };
  nextState.possibilities = evaluatePossibilities(nextState);
  return { state: nextState, generatedEvents, triggeredConsequences };
}