// Genesis Director / Orchestrator: coordinates subsystems, validates canon, resolves conflicts, and builds selective GM context.
import type {
  EmergentStoryline,
  GenesisConsequence,
  GenesisFaction,
  GenesisMystery,
  GenesisNpc,
  GenesisState,
  PowerAbility,
  TimeUnit,
} from "./types";
import { emptyGenesisState, validateGenesisContinuity } from "./continuity";
import { addGenesisMystery, evaluatePossibilities, formatWorldClock, recordConsequence, registerPowerAbility, simulateWorldAdvance } from "./simulation";
import { createGenesisNpc } from "./world-npc";

export type GenesisTurnPatch = {
  advanceMinutes?: number;
  newCanon?: string[];
  newNpcs?: Array<{ name: string; role?: string; location?: string; background?: string; goals?: string[]; ordinary?: boolean }>;
  newFactions?: Array<{ name: string; kind?: string; objectives?: string[] }>;
  newStorylines?: Array<{ title: string; kind?: EmergentStoryline["kind"]; summary: string; involved?: string[]; playerAware?: boolean }>;
  newConsequences?: Array<{ cause: string; effect: string; category?: GenesisConsequence["category"]; affectedEntities?: string[]; delayHours?: number }>;
  newMysteries?: Array<{ title: string; hiddenTruth: string; origin: string; clue?: string }>;
  newAbilities?: Array<{ ownerName: string; name: string; category?: PowerAbility["category"]; source: string; acquisitionCause: string; limitations?: string[] }>;
};

/**
 * Genesis Director:
 * Coordinates incoming patches from the RP turn or simulation, prevents duplicate/unauthorized overwrites,
 * validates continuity, refreshes possibilities, and commits the updated shared world state.
 */
export function orchestrateGenesisUpdate(
  current: GenesisState | undefined,
  patch: GenesisTurnPatch | undefined,
  fallbackName = "Untitled World",
): GenesisState {
  let state = current ?? emptyGenesisState(fallbackName);
  if (!patch) return state;

  // 1. Optional clock advance
  if (typeof patch.advanceMinutes === "number" && patch.advanceMinutes > 0) {
    state = simulateWorldAdvance(state, patch.advanceMinutes, "minutes").state;
  }

  // 2. Append new canon (never overwrites existing canon)
  if (Array.isArray(patch.newCanon) && patch.newCanon.length) {
    const set = new Set(state.canonRecords);
    for (const c of patch.newCanon) if (typeof c === "string" && c.trim()) set.add(c.trim());
    state = { ...state, canonRecords: Array.from(set) };
  }

  // 3. Add newly introduced NPCs without overwriting existing ones
  if (Array.isArray(patch.newNpcs) && patch.newNpcs.length) {
    const existing = new Set(state.npcs.map((n) => n.name.toLowerCase()));
    const added: GenesisNpc[] = [];
    for (const raw of patch.newNpcs) {
      if (!raw.name?.trim() || existing.has(raw.name.trim().toLowerCase())) continue;
      existing.add(raw.name.trim().toLowerCase());
      added.push(
        createGenesisNpc({
          id: `npc-${state.npcs.length + added.length + 1}`,
          name: raw.name.trim(),
          role: raw.role ?? "Civilian",
          location: raw.location ?? "Unknown",
          background: raw.background ?? "",
          goals: raw.goals ?? [],
          ordinary: raw.ordinary ?? true,
        }),
      );
    }
    if (added.length) state = { ...state, npcs: [...state.npcs, ...added] };
  }

  // 4. Add newly introduced factions without overwriting existing ones
  if (Array.isArray(patch.newFactions) && patch.newFactions.length) {
    const existing = new Set(state.factions.map((f) => f.name.toLowerCase()));
    const added: GenesisFaction[] = [];
    for (const raw of patch.newFactions) {
      if (!raw.name?.trim() || existing.has(raw.name.trim().toLowerCase())) continue;
      existing.add(raw.name.trim().toLowerCase());
      added.push({
        id: `fac-${state.factions.length + added.length + 1}`,
        name: raw.name.trim(),
        kind: raw.kind ?? "Organization",
        objectives: raw.objectives ?? [],
        resources: [],
        relationships: [],
        conflicts: [],
        currentActivities: [],
        lastUpdatedSeconds: state.clock.totalSeconds,
      });
    }
    if (added.length) state = { ...state, factions: [...state.factions, ...added] };
  }

  // 5. Emergent storylines
  if (Array.isArray(patch.newStorylines) && patch.newStorylines.length) {
    const existing = new Set(state.storylines.map((s) => s.title.toLowerCase()));
    const added: EmergentStoryline[] = [];
    for (const raw of patch.newStorylines) {
      if (!raw.title?.trim() || existing.has(raw.title.trim().toLowerCase())) continue;
      existing.add(raw.title.trim().toLowerCase());
      added.push({
        id: `st-${state.storylines.length + added.length + 1}`,
        title: raw.title.trim(),
        kind: raw.kind ?? "parallel",
        summary: raw.summary,
        involved: raw.involved ?? [],
        status: "active",
        playerAware: raw.playerAware ?? false,
        nextPossibleBeat: "",
        updatedAtSeconds: state.clock.totalSeconds,
      });
    }
    if (added.length) state = { ...state, storylines: [...state.storylines, ...added] };
  }

  // 6. Consequences
  if (Array.isArray(patch.newConsequences)) {
    let cons = state.consequences;
    for (const raw of patch.newConsequences) {
      cons = recordConsequence(cons, {
        cause: raw.cause,
        effect: raw.effect,
        category: raw.category ?? "immediate",
        affectedEntities: raw.affectedEntities ?? [],
        delaySeconds: (raw.delayHours ?? 0) * 3600,
        nowSeconds: state.clock.totalSeconds,
      });
    }
    state = { ...state, consequences: cons };
  }

  // 7. Mysteries
  if (Array.isArray(patch.newMysteries)) {
    let mys = state.mysteries;
    for (const raw of patch.newMysteries) {
      const entry: GenesisMystery = {
        id: `mys-${mys.length + 1}`,
        title: raw.title,
        hiddenTruth: raw.hiddenTruth,
        origin: raw.origin,
        involvedEntities: [],
        historicalContext: "",
        clues: raw.clue ? [{ id: "c1", text: raw.clue, discovered: false }] : [],
        evidence: [],
        falseInterpretations: [],
        discoveryPaths: [],
        consequences: [],
        status: "hidden",
      };
      mys = addGenesisMystery(mys, entry);
    }
    state = { ...state, mysteries: mys };
  }

  // 8. Power abilities (only when acquisitionCause is present)
  if (Array.isArray(patch.newAbilities)) {
    let abs = state.abilities;
    for (const raw of patch.newAbilities) {
      const owner = state.npcs.find((n) => n.name.toLowerCase() === raw.ownerName.toLowerCase());
      abs = registerPowerAbility(abs, {
        id: `ab-${abs.length + 1}`,
        ownerId: owner ? owner.id : "player",
        ownerName: raw.ownerName,
        name: raw.name,
        category: raw.category ?? "custom",
        source: raw.source,
        activation: "Declared",
        capabilities: [],
        limitations: raw.limitations ?? [],
        costs: [],
        conditions: [],
        range: "Variable",
        weaknesses: [],
        counters: [],
        failureConditions: [],
        discoveryStatus: "demonstrated",
        acquisitionCause: raw.acquisitionCause,
        mastery: 25,
        theoreticalPotential: 75,
      });
    }
    state = { ...state, abilities: abs };
  }

  // 9. Validate continuity & refresh possibilities
  const warnings = validateGenesisContinuity(state);
  const possibilities = evaluatePossibilities(state);
  return {
    ...state,
    warnings,
    possibilities,
    updatedAt: Date.now(),
  };
}

export function advanceGenesisByTime(state: GenesisState, amount: number, unit: TimeUnit) {
  const res = simulateWorldAdvance(state, amount, unit);
  return {
    ...res,
    state: {
      ...res.state,
      warnings: validateGenesisContinuity(res.state),
    },
  };
}

/**
 * Selective GM context block for the RP engine.
 * Enforces strict player agency, NPC knowledge boundaries, and dynamic potential rules.
 */
export function genesisForGm(state: GenesisState | undefined): string {
  if (!state || !state.initialized) return "";
  const lines: string[] = [
    "=== GENESIS ENGINE (LIVING WORLD SIMULATION — PRIVATE GM CONTEXT) ===",
    `World: ${state.world.name} (${state.world.genre}) | Clock: ${formatWorldClock(state.clock)}`,
  ];
  if (state.world.realityRules.length) {
    lines.push(`Reality rules: ${state.world.realityRules.slice(0, 5).join("; ")}`);
  }
  if (state.npcs.length) {
    lines.push("Independent NPCs (respect each NPC's knownFacts — they NEVER know unacquired information):");
    for (const n of state.npcs.slice(0, 8)) {
      const ant = n.antagonist?.active ? ` | ANTAGONIST (${n.antagonist.cause}; plan: ${n.antagonist.plan})` : "";
      const knows = n.knownFacts.length ? ` | knows: ${n.knownFacts.slice(-3).join("; ")}` : "";
      lines.push(`- ${n.name} (${n.role}, at ${n.location}): ${n.circumstances}${ant}${knows}`);
    }
  }
  if (state.factions.length) {
    lines.push("Active factions:");
    for (const f of state.factions.slice(0, 6)) {
      lines.push(`- ${f.name} (${f.kind}): goals=${f.objectives.slice(0, 2).join(", ") || "none"}; recent=${f.currentActivities.slice(-1)[0] ?? "operating"}`);
    }
  }
  const activeConsequences = state.consequences.filter((c) => !c.resolved).slice(0, 5);
  if (activeConsequences.length) {
    lines.push(`Pending consequences: ${activeConsequences.map((c) => `${c.effect} (from ${c.cause})`).join(" | ")}`);
  }
  const openMysteries = state.mysteries.filter((m) => m.status !== "solved").slice(0, 4);
  if (openMysteries.length) {
    lines.push(`Hidden mysteries (NEVER reveal automatically): ${openMysteries.map((m) => `${m.title} [truth: ${m.hiddenTruth}]`).join(" | ")}`);
  }
  lines.push(
    "GENESIS AGENCY RULE: The player controls ONLY their character's actions, dialogue, thoughts, feelings, decisions, and attempts. Genesis controls ONLY the world, NPCs, factions, and external events. Never decide the player's actions, dialogue, thoughts, or feelings.",
  );
  return lines.join("\n");
}