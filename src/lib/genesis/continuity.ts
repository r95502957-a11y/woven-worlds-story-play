// Continuity & Canon Protection Engine + state self-repair.
import type {
  ContinuityWarning,
  GenesisChapterSummary,
  GenesisCheckpoint,
  GenesisState,
} from "./types";
import { createWorldClock } from "./simulation";
import { emptyWorldProfile } from "./world-npc";

export function emptyGenesisState(name = "Untitled World", genre = "Mixed"): GenesisState {
  return {
    version: 1,
    initialized: false,
    clock: createWorldClock(),
    world: emptyWorldProfile(name, genre),
    npcs: [],
    factions: [],
    storylines: [],
    abilities: [],
    mysteries: [],
    consequences: [],
    possibilities: [],
    events: [],
    canonRecords: [],
    checkpoints: [],
    chapterSummaries: [],
    warnings: [],
    auditLog: [],
    updatedAt: Date.now(),
  };
}

/**
 * Validates canon, chronology, entity references, duplicate events, and knowledge boundaries.
 */
export function validateGenesisContinuity(state: GenesisState): ContinuityWarning[] {
  const warnings: ContinuityWarning[] = [];
  const now = state.clock.totalSeconds;

  // 1. Duplicate event prevention check
  const fps = new Set<string>();
  for (const ev of state.events) {
    if (fps.has(ev.fingerprint)) {
      warnings.push({
        id: `warn-dup-${ev.id}`,
        kind: "duplicate",
        message: `Duplicate world event detected: "${ev.title}"`,
        atSeconds: now,
      });
    } else {
      fps.add(ev.fingerprint);
    }
    if (ev.atSeconds > now) {
      warnings.push({
        id: `warn-chrono-${ev.id}`,
        kind: "chronology",
        message: `Event "${ev.title}" is timestamped ahead of the current world clock.`,
        atSeconds: now,
      });
    }
  }

  // 2. Entity reference validation on abilities
  const npcIds = new Set(state.npcs.map((n) => n.id));
  for (const ab of state.abilities) {
    if (ab.ownerId !== "player" && !npcIds.has(ab.ownerId)) {
      warnings.push({
        id: `warn-ent-${ab.id}`,
        kind: "entity",
        message: `Ability "${ab.name}" references unknown owner "${ab.ownerId}".`,
        atSeconds: now,
      });
    }
  }

  // 3. Knowledge-boundary check: hidden mystery truths must not leak into NPC knownFacts while mystery is hidden
  for (const mys of state.mysteries) {
    if (mys.status !== "hidden") continue;
    const truthNeedle = mys.hiddenTruth.trim().toLowerCase().slice(0, 32);
    if (truthNeedle.length < 8) continue;
    for (const npc of state.npcs) {
      if (npc.knownFacts.some((f) => f.toLowerCase().includes(truthNeedle))) {
        warnings.push({
          id: `warn-leak-${mys.id}-${npc.id}`,
          kind: "knowledge_leak",
          message: `${npc.name} holds knowledge of hidden mystery "${mys.title}" without discovery.`,
          atSeconds: now,
        });
      }
    }
  }

  return warnings;
}

/** Mid-chapter interruption: saves an unfinished checkpoint without marking the chapter complete. */
export function createUnfinishedCheckpoint(
  state: GenesisState,
  input: { chapter: string; activeScene: string; unresolvedActions: string[] },
): GenesisState {
  const cp: GenesisCheckpoint = {
    id: `cp-${state.checkpoints.length + 1}`,
    createdAtSeconds: state.clock.totalSeconds,
    chapter: input.chapter,
    completed: false,
    activeScene: input.activeScene,
    npcPositions: state.npcs.map((n) => ({
      npcId: n.id,
      name: n.name,
      location: n.location,
      circumstances: n.circumstances,
    })),
    ongoingEvents: state.storylines.filter((s) => s.status === "active").map((s) => s.title),
    unresolvedActions: input.unresolvedActions,
  };
  return {
    ...state,
    checkpoints: [...state.checkpoints.slice(-19), cp],
    auditLog: [
      ...state.auditLog.slice(-40),
      { atSeconds: state.clock.totalSeconds, module: "Continuity", action: `Saved unfinished checkpoint for ${input.chapter}` },
    ],
    updatedAt: Date.now(),
  };
}

/** Recovers NPC positions and scene metadata from a saved checkpoint. */
export function recoverFromCheckpoint(state: GenesisState, checkpointId: string): { state: GenesisState; checkpoint: GenesisCheckpoint | null } {
  const cp = state.checkpoints.find((c) => c.id === checkpointId) ?? null;
  if (!cp) return { state, checkpoint: null };
  const posMap = new Map(cp.npcPositions.map((p) => [p.npcId, p]));
  const npcs = state.npcs.map((n) => {
    const p = posMap.get(n.id);
    return p ? { ...n, location: p.location, circumstances: p.circumstances } : n;
  });
  return {
    checkpoint: cp,
    state: {
      ...state,
      npcs,
      updatedAt: Date.now(),
    },
  };
}

/** Records a chronological chapter summary preserving continuity across chapters. */
export function recordGenesisChapterSummary(
  state: GenesisState,
  summary: Omit<GenesisChapterSummary, "atSeconds">,
): GenesisState {
  const entry: GenesisChapterSummary = {
    ...summary,
    atSeconds: state.clock.totalSeconds,
  };
  const nextCanon = Array.from(new Set([...state.canonRecords, ...summary.newCanon]));
  return {
    ...state,
    chapterSummaries: [...state.chapterSummaries, entry],
    canonRecords: nextCanon,
    auditLog: [
      ...state.auditLog.slice(-40),
      { atSeconds: state.clock.totalSeconds, module: "Continuity", action: `Recorded chapter summary for ${summary.chapter}` },
    ],
    updatedAt: Date.now(),
  };
}

/** Self-repair for persisted GenesisState in localStorage. */
export function repairGenesisState(raw: unknown): GenesisState | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const r = raw as Record<string, unknown>;
  const base = emptyGenesisState();
  const clock = r["clock"] && typeof r["clock"] === "object" ? { ...base.clock, ...(r["clock"] as object) } : base.clock;
  const world = r["world"] && typeof r["world"] === "object" ? { ...base.world, ...(r["world"] as object) } : base.world;
  return {
    ...base,
    version: typeof r["version"] === "number" ? r["version"] : 1,
    initialized: Boolean(r["initialized"]),
    clock,
    world,
    npcs: Array.isArray(r["npcs"]) ? (r["npcs"] as GenesisState["npcs"]) : [],
    factions: Array.isArray(r["factions"]) ? (r["factions"] as GenesisState["factions"]) : [],
    storylines: Array.isArray(r["storylines"]) ? (r["storylines"] as GenesisState["storylines"]) : [],
    abilities: Array.isArray(r["abilities"]) ? (r["abilities"] as GenesisState["abilities"]) : [],
    mysteries: Array.isArray(r["mysteries"]) ? (r["mysteries"] as GenesisState["mysteries"]) : [],
    consequences: Array.isArray(r["consequences"]) ? (r["consequences"] as GenesisState["consequences"]) : [],
    possibilities: Array.isArray(r["possibilities"]) ? (r["possibilities"] as GenesisState["possibilities"]) : [],
    events: Array.isArray(r["events"]) ? (r["events"] as GenesisState["events"]) : [],
    canonRecords: Array.isArray(r["canonRecords"]) ? (r["canonRecords"] as string[]).filter((x) => typeof x === "string") : [],
    checkpoints: Array.isArray(r["checkpoints"]) ? (r["checkpoints"] as GenesisState["checkpoints"]) : [],
    chapterSummaries: Array.isArray(r["chapterSummaries"]) ? (r["chapterSummaries"] as GenesisState["chapterSummaries"]) : [],
    warnings: Array.isArray(r["warnings"]) ? (r["warnings"] as GenesisState["warnings"]) : [],
    auditLog: Array.isArray(r["auditLog"]) ? (r["auditLog"] as GenesisState["auditLog"]) : [],
    updatedAt: typeof r["updatedAt"] === "number" ? r["updatedAt"] : Date.now(),
  };
}