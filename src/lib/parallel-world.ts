// Omniscient Parallel World Engine + Novel-Grade Adaptive Narrative Engine (pure, browser-safe).

export type StorylineKind = "teammate" | "npc" | "faction" | "event";

export type ParallelStoryline = {
  id: string;
  entity: string;
  kind: StorylineKind;
  location: string;
  activity: string;
  immediateObjective: string;
  longTermObjective: string;
  relationships: string[];
  emotionalState: string;
  knowledge: string[];
  secrets: string[];
  conflicts: string[];
  previousActions: string[];
  consequences: string[];
  futureIntentions: string[];
  priority: number; // 1 (low) .. 5 (critical)
  status: "active" | "resolved" | "paused";
  lastCoveredTurn: number;
  lastClockMinutes: number;
};

export type KnowledgeBoundary = {
  playerKnown: string[];
  npcKnown: Record<string, string[]>;
  narratorOnly: string[];
  meanwhileRevealed: string[];
};

export type WorldEvent = {
  id: string;
  timestamp: string;
  clockMinutes: number;
  location: string;
  characters: string[];
  description: string;
  cause: string;
  consequences: string[];
  knowledgeGained: Record<string, string[]>;
  storylinesAffected: string[];
  status: "active" | "resolved" | "ongoing";
};

export type ParallelWorldState = {
  clockMinutes: number;
  lastElapsedMinutes: number;
  storylines: ParallelStoryline[];
  knowledge: KnowledgeBoundary;
  events: WorldEvent[];
  turnCount: number;
};

export type ParallelWorldPatch = {
  elapsedMinutes?: number;
  timestamp?: string;
  storylines?: Partial<ParallelStoryline>[];
  coveredEntities?: string[];
  newEvents?: Array<Partial<Omit<WorldEvent, "id">>>;
  knowledgeUpdates?: {
    playerKnown?: string[];
    npcKnown?: Record<string, string[]>;
    narratorOnly?: string[];
    meanwhileRevealed?: string[];
  };
};

export type SceneDepthProfile = {
  tier: "simple" | "normal" | "complex" | "dramatic" | "climactic";
  minWords: number;
  maxWords: number;
  pacing: "fast" | "balanced" | "slow";
};

export function emptyParallelWorld(): ParallelWorldState {
  return {
    clockMinutes: 0,
    lastElapsedMinutes: 0,
    storylines: [],
    knowledge: { playerKnown: [], npcKnown: {}, narratorOnly: [], meanwhileRevealed: [] },
    events: [],
    turnCount: 0,
  };
}

const norm = (s: string) => s.toLowerCase().replace(/\s+/g, " ").trim();
const uniq = (list: string[], cap = 30) => {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of list) {
    const t = typeof item === "string" ? item.trim() : "";
    const k = norm(t);
    if (!t || seen.has(k)) continue;
    seen.add(k);
    out.push(t);
    if (out.length >= cap) break;
  }
  return out;
};
const strs = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : []);

/** Advances the synchronized world clock and updates every active parallel storyline to the same elapsed time. */
export function advanceParallelClock(state: ParallelWorldState, elapsedMinutes: number): ParallelWorldState {
  const delta = Number.isFinite(elapsedMinutes) && elapsedMinutes > 0 ? Math.round(elapsedMinutes) : 0;
  const nextClock = state.clockMinutes + delta;
  return {
    ...state,
    clockMinutes: nextClock,
    lastElapsedMinutes: delta,
    storylines: state.storylines.map((sl) => (sl.status === "active" ? { ...sl, lastClockMinutes: nextClock } : sl)),
  };
}

/** Selects active parallel storylines using priority + rotating coverage so secondary characters are never permanently ignored. */
export function selectRotatingCoverage(state: ParallelWorldState, maxCount = 3): ParallelStoryline[] {
  const active = state.storylines.filter((s) => s.status === "active");
  const kindWeight: Record<StorylineKind, number> = { teammate: 4, event: 3.5, npc: 3, faction: 2.5 };
  return [...active]
    .sort((a, b) => {
      const stalenessA = Math.max(0, state.turnCount - a.lastCoveredTurn);
      const stalenessB = Math.max(0, state.turnCount - b.lastCoveredTurn);
      const scoreA = a.priority * 2 + kindWeight[a.kind] + stalenessA * 1.5;
      const scoreB = b.priority * 2 + kindWeight[b.kind] + stalenessB * 1.5;
      return scoreB - scoreA;
    })
    .slice(0, Math.max(1, maxCount));
}

/** Duplicate-event fingerprint: prevents the same offscreen or onscreen event from being recorded/narrated twice. */
function eventKey(e: Pick<WorldEvent, "location" | "description" | "characters">): string {
  const chars = [...e.characters].map(norm).sort().join(",");
  return `${norm(e.location)}|${chars}|${norm(e.description).slice(0, 120)}`;
}

/** Appends a world event with duplicate-event protection and updates character-specific knowledge without leaking secrets. */
export function recordWorldEvent(state: ParallelWorldState, raw: Omit<WorldEvent, "id">): ParallelWorldState {
  const key = eventKey(raw);
  if (state.events.some((e) => eventKey(e) === key)) return state;
  const id = `E${state.events.length + 1}`;
  const event: WorldEvent = { ...raw, id };
  const npcKnown: Record<string, string[]> = { ...state.knowledge.npcKnown };
  for (const [who, items] of Object.entries(raw.knowledgeGained ?? {})) {
    if (!who.trim()) continue;
    npcKnown[who] = uniq([...(npcKnown[who] ?? []), ...items], 24);
  }
  return {
    ...state,
    events: [...state.events.slice(-49), event],
    knowledge: { ...state.knowledge, npcKnown },
  };
}

/** Returns true if a secret has leaked into player-character knowledge. */
export function checkKnowledgeLeak(state: ParallelWorldState, secret: string): boolean {
  const target = norm(secret);
  if (!target) return false;
  return state.knowledge.playerKnown.some((k) => norm(k).includes(target) || target.includes(norm(k)));
}

/** Continuity audit: flags characters appearing in two locations at once or storylines out of sync with the world clock. */
export function validateContinuity(
  state: ParallelWorldState,
  playerLocation: string,
  nearbyCharacters: string[],
): string[] {
  const issues: string[] = [];
  const pLoc = norm(playerLocation);
  const nearbySet = new Set(nearbyCharacters.map(norm).filter(Boolean));
  for (const sl of state.storylines) {
    if (sl.status !== "active") continue;
    const ent = norm(sl.entity);
    const slLoc = norm(sl.location);
    if (nearbySet.has(ent) && slLoc && pLoc && slLoc !== pLoc) {
      issues.push(`${sl.entity} is listed nearby at "${playerLocation}" and also in parallel storyline at "${sl.location}".`);
    }
    if (sl.lastClockMinutes > state.clockMinutes) {
      issues.push(`${sl.entity}'s storyline clock (${sl.lastClockMinutes}m) is ahead of the world clock (${state.clockMinutes}m).`);
    }
  }
  return issues;
}

/** Classifies the current exchange to select adaptive narrative depth and pacing targets. */
export function classifySceneDepth(input: {
  text: string;
  nearbyCount: number;
  inCombat: boolean;
  activeThreads: number;
}): SceneDepthProfile {
  const t = input.text.toLowerCase();
  const words = t.split(/\s+/).filter(Boolean).length;
  const climacticCue = /\b(boss|betray|final|war|siege|ritual|reveal|truth|death|sacrifice|climax|battle)\b/.test(t);
  const dramaticCue = /\b(confront|interrogat|secret|ambush|wound|threat|accus|confess|collapse|escape|investigat)\b/.test(t);
  const complexCue = input.nearbyCount >= 2 || /"[^"]+"/.test(input.text) || words >= 35;
  const routineCue = /\b(walk|wait|sleep|rest|nod|look around|check|enter|leave|sit)\b/.test(t) && words < 12;

  if (input.inCombat || climacticCue) return { tier: "climactic", minWords: 1000, maxWords: 1600, pacing: "slow" };
  if (dramaticCue || input.activeThreads >= 4) return { tier: "dramatic", minWords: 800, maxWords: 1300, pacing: "slow" };
  if (complexCue) return { tier: "complex", minWords: 600, maxWords: 1000, pacing: "slow" };
  if (routineCue && input.nearbyCount <= 1) return { tier: "simple", minWords: 250, maxWords: 450, pacing: "fast" };
  return { tier: "normal", minWords: 450, maxWords: 800, pacing: "balanced" };
}

/** Merges a continuity-engine parallelWorld patch into persistent story state without losing existing storylines. */
export function mergeParallelWorld(
  prev: ParallelWorldState | undefined,
  patch: ParallelWorldPatch | undefined,
  turn: number,
): ParallelWorldState {
  let state = prev ? { ...prev, turnCount: Math.max(prev.turnCount, turn) } : { ...emptyParallelWorld(), turnCount: turn };
  if (!patch) return state;
  if (typeof patch.elapsedMinutes === "number" && patch.elapsedMinutes > 0) {
    state = advanceParallelClock(state, patch.elapsedMinutes);
  }
  const covered = new Set((patch.coveredEntities ?? []).map(norm));
  const byEntity = new Map(state.storylines.map((s) => [norm(s.entity), s]));
  for (const [key, existing] of byEntity) {
    if (covered.has(key)) byEntity.set(key, { ...existing, lastCoveredTurn: turn });
  }
  for (const raw of patch.storylines ?? []) {
    const entity = typeof raw.entity === "string" ? raw.entity.trim() : "";
    if (!entity) continue;
    const key = norm(entity);
    const existing = byEntity.get(key);
    const merged: ParallelStoryline = {
      id: existing?.id ?? `SL${byEntity.size + 1}`,
      entity,
      kind: raw.kind ?? existing?.kind ?? "npc",
      location: raw.location?.trim() || existing?.location || "Unknown",
      activity: raw.activity?.trim() || existing?.activity || "",
      immediateObjective: raw.immediateObjective?.trim() || existing?.immediateObjective || "",
      longTermObjective: raw.longTermObjective?.trim() || existing?.longTermObjective || "",
      relationships: uniq([...(existing?.relationships ?? []), ...(raw.relationships ?? [])], 12),
      emotionalState: raw.emotionalState?.trim() || existing?.emotionalState || "composed",
      knowledge: uniq([...(existing?.knowledge ?? []), ...(raw.knowledge ?? [])], 16),
      secrets: uniq([...(existing?.secrets ?? []), ...(raw.secrets ?? [])], 12),
      conflicts: uniq([...(existing?.conflicts ?? []), ...(raw.conflicts ?? [])], 12),
      previousActions: uniq([...(existing?.previousActions ?? []), ...(raw.previousActions ?? [])], 16),
      consequences: uniq([...(existing?.consequences ?? []), ...(raw.consequences ?? [])], 16),
      futureIntentions: uniq([...(existing?.futureIntentions ?? []), ...(raw.futureIntentions ?? [])], 12),
      priority: typeof raw.priority === "number" ? Math.max(1, Math.min(5, Math.round(raw.priority))) : (existing?.priority ?? 3),
      status: raw.status ?? existing?.status ?? "active",
      lastCoveredTurn: covered.has(key) ? turn : (existing?.lastCoveredTurn ?? 0),
      lastClockMinutes: state.clockMinutes,
    };
    byEntity.set(key, merged);
  }
  state = { ...state, storylines: [...byEntity.values()].slice(0, 32) };
  if (patch.knowledgeUpdates) {
    const ku = patch.knowledgeUpdates;
    const npcKnown: Record<string, string[]> = { ...state.knowledge.npcKnown };
    for (const [who, items] of Object.entries(ku.npcKnown ?? {})) {
      if (!who.trim()) continue;
      npcKnown[who] = uniq([...(npcKnown[who] ?? []), ...strs(items)], 24);
    }
    state = {
      ...state,
      knowledge: {
        playerKnown: uniq([...state.knowledge.playerKnown, ...strs(ku.playerKnown)], 40),
        npcKnown,
        narratorOnly: uniq([...state.knowledge.narratorOnly, ...strs(ku.narratorOnly)], 40),
        meanwhileRevealed: uniq([...state.knowledge.meanwhileRevealed, ...strs(ku.meanwhileRevealed)], 30),
      },
    };
  }
  for (const ev of patch.newEvents ?? []) {
    if (!ev.description?.trim()) continue;
    state = recordWorldEvent(state, {
      timestamp: ev.timestamp?.trim() || patch.timestamp?.trim() || `T+${state.clockMinutes}m`,
      clockMinutes: state.clockMinutes,
      location: ev.location?.trim() || "Unknown",
      characters: strs(ev.characters),
      description: ev.description.trim(),
      cause: ev.cause?.trim() || "",
      consequences: strs(ev.consequences),
      knowledgeGained: ev.knowledgeGained ?? {},
      storylinesAffected: strs(ev.storylinesAffected),
      status: ev.status ?? "active",
    });
  }
  return state;
}

/** Repairs a saved parallelWorld object on load; returns undefined if absent or invalid. */
export function repairParallelWorld(raw: unknown): ParallelWorldState | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const r = raw as Record<string, unknown>;
  const base = emptyParallelWorld();
  const k = (r["knowledge"] && typeof r["knowledge"] === "object" ? r["knowledge"] : {}) as Record<string, unknown>;
  return {
    clockMinutes: typeof r["clockMinutes"] === "number" && Number.isFinite(r["clockMinutes"]) ? Math.max(0, r["clockMinutes"]) : 0,
    lastElapsedMinutes: typeof r["lastElapsedMinutes"] === "number" ? Math.max(0, r["lastElapsedMinutes"]) : 0,
    turnCount: typeof r["turnCount"] === "number" ? Math.max(0, r["turnCount"]) : 0,
    storylines: Array.isArray(r["storylines"]) ? (r["storylines"].filter((x) => x && typeof x === "object" && typeof (x as ParallelStoryline).entity === "string") as ParallelStoryline[]) : [],
    events: Array.isArray(r["events"]) ? (r["events"].filter((x) => x && typeof x === "object" && typeof (x as WorldEvent).description === "string") as WorldEvent[]) : [],
    knowledge: {
      playerKnown: strs(k["playerKnown"]),
      npcKnown: k["npcKnown"] && typeof k["npcKnown"] === "object" && !Array.isArray(k["npcKnown"]) ? (k["npcKnown"] as Record<string, string[]>) : base.knowledge.npcKnown,
      narratorOnly: strs(k["narratorOnly"]),
      meanwhileRevealed: strs(k["meanwhileRevealed"]),
    },
  };
}

/** Builds the compact, relevant parallel-world & adaptive-narrative context block for the GM prompt. */
export function parallelWorldForGm(
  state: ParallelWorldState | undefined,
  player: string,
  playerLocation: string,
  nearby: string[],
  latestUserText: string,
  activeThreads: number,
): string {
  const depth = classifySceneDepth({
    text: latestUserText,
    nearbyCount: nearby.length,
    inCombat: /\b(attack|strike|dodge|cast|shoot|slash|block|parry|fight)\b/i.test(latestUserText),
    activeThreads,
  });
  const pw = state ?? emptyParallelWorld();
  const due = selectRotatingCoverage(pw, 3);
  const warnings = validateContinuity(pw, playerLocation, nearby);
  const lines = due.map(
    (s) =>
      `- [${s.kind}] ${s.entity} @ ${s.location} (last covered turn ${s.lastCoveredTurn}): doing=${s.activity || "ongoing"}; now=${s.immediateObjective || "—"}; goal=${s.longTermObjective || "—"}; mood=${s.emotionalState}; conflicts=${s.conflicts.slice(-2).join("; ") || "none"}; consequences=${s.consequences.slice(-2).join("; ") || "none"}`,
  );
  const recentEvents = pw.events.slice(-6).map((e) => `- [${e.id} ${e.timestamp} @ ${e.location}] ${e.description} → ${e.consequences.join("; ") || "ongoing"}`);
  const secrets = pw.knowledge.narratorOnly.slice(-8).map((x) => `- ${x}`);
  return `=== PARALLEL WORLD ENGINE (clock: T+${pw.clockMinutes}m, last step: +${pw.lastElapsedMinutes}m) ===
Priority parallel storylines due for rotating coverage (outside ${player}'s scene):
${lines.join("\n") || "(track separated teammates, key NPCs and factions as they act independently)"}

Recent world event ledger (do NOT re-narrate these as new events):
${recentEvents.join("\n") || "(none recorded yet)"}

Knowledge boundaries — ${player} does NOT know these narrator-only/NPC secrets:
${secrets.join("\n") || "(keep NPC secrets strictly separate from player-character knowledge)"}
${warnings.length ? `\nContinuity alerts to resolve:\n${warnings.map((w) => `- ${w}`).join("\n")}` : ""}

=== ADAPTIVE NARRATIVE DEPTH TARGET ===
Scene tier: ${depth.tier} | Pacing: ${depth.pacing} | Flexible target: ${depth.minWords}–${depth.maxWords} words (never pad with filler; prioritize depth, dialogue, physicality and consequences).`;
}