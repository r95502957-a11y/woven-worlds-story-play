import { describe, expect, it } from "vitest";
import {
  applyNpcExperience, createGenesisNpc, evaluateAntagonistEvolution, evolveWorld, grantNpcKnowledge, npcKnowsFact,
  addGenesisMystery, advanceWorldClock, createWorldClock, recordConsequence, registerPowerAbility, simulateWorldAdvance,
  createUnfinishedCheckpoint, emptyGenesisState, recordGenesisChapterSummary, recoverFromCheckpoint, repairGenesisState, validateGenesisContinuity,
  genesisForGm, orchestrateGenesisUpdate, type GenesisState,
} from "@/lib/genesis";
import { repairStory } from "@/lib/repair";
import { rewindTo, withSnap } from "@/lib/timeline";
import { emptyHud, type Story } from "@/lib/rp";

function world(): GenesisState {
  const g = emptyGenesisState("Aster", "Fantasy");
  return {
    ...g,
    initialized: true,
    npcs: [
      createGenesisNpc({ id: "n1", name: "Mira", role: "Baker", ordinary: true }),
      createGenesisNpc({ id: "n2", name: "Corvin", role: "Guard captain", ordinary: false, goals: ["Seize the harbor"], weaknesses: ["Pride"] }),
    ],
    factions: [{ id: "f1", name: "Salt Guild", kind: "Guild", objectives: ["Control trade"], resources: [], relationships: [], conflicts: ["Tariff war"], currentActivities: [], lastUpdatedSeconds: 0 }],
  };
}

describe("Genesis Engine", () => {
  it("records world evolution only with a cause", () => {
    const w = world().world;
    expect(evolveWorld(w, "Magic returns", "", 0).evolutionLog).toHaveLength(0);
    expect(evolveWorld(w, "Magic returns", "Comet shard fell", 0).evolutionLog[0]?.cause).toBe("Comet shard fell");
  });

  it("changes dynamic potential from experience, and ordinary NPCs stay ordinary", () => {
    const g = world();
    const trained = applyNpcExperience(g.npcs[1]!, { atSeconds: 0, summary: "Drilled recruits", impact: "Better leader" }, { leadership: { currentDelta: 5, potentialDelta: 5 } });
    expect(trained.potential.leadership.current).toBe(40);
    expect(trained.potential.leadership.trend).toBe("rising");
    const mira = simulateWorldAdvance(g, 7, "days").state.npcs[0]!;
    expect(mira.ordinary).toBe(true);
    expect(evaluateAntagonistEvolution(g.npcs[0]!, "Bad day", "", "").antagonist).toBeUndefined();
  });

  it("lets an NPC become an antagonist from their own resentment, not aimed at the player", () => {
    const hurt = applyNpcExperience(world().npcs[1]!, { atSeconds: 0, summary: "Passed over", impact: "Bitter" }, {}, { resentment: 50 });
    const ant = evaluateAntagonistEvolution(hurt, "Passed over for promotion", "Strength rules", "");
    expect(ant.antagonist).toMatchObject({ active: true, targetsPlayer: false, plan: "Seize the harbor" });
  });

  it("advances seven days with independent faction activity and triggers due consequences once", () => {
    let g = world();
    g = { ...g, consequences: recordConsequence([], { cause: "Fire", effect: "Bread shortage", category: "economic", affectedEntities: ["Mira"], delaySeconds: 86400, nowSeconds: 0 }) };
    const r = simulateWorldAdvance(g, 7, "days");
    expect(r.state.clock.day).toBe(8);
    expect(r.state.factions[0]!.currentActivities).toHaveLength(1);
    expect(r.triggeredConsequences).toHaveLength(1);
    expect(simulateWorldAdvance(r.state, 1, "hours").triggeredConsequences).toHaveLength(0);
    expect(advanceWorldClock(createWorldClock(), 90, "minutes").hour).toBe(9);
  });

  it("keeps a mystery's truth fixed and requires a cause for abilities", () => {
    const m = { id: "m1", title: "Black blade", hiddenTruth: "King's sword", origin: "Old war", involvedEntities: [], historicalContext: "", clues: [], evidence: [], falseInterpretations: [], discoveryPaths: [], consequences: [], status: "hidden" as const };
    const once = addGenesisMystery([], m);
    expect(addGenesisMystery(once, { ...m, hiddenTruth: "Fake" })[0]!.hiddenTruth).toBe("King's sword");
    const ab = { id: "a", ownerId: "n2", ownerName: "Corvin", name: "Flame", category: "magic" as const, source: "", activation: "", capabilities: [], limitations: [], costs: [], conditions: [], range: "", weaknesses: [], counters: [], failureConditions: [], discoveryStatus: "learned" as const, acquisitionCause: "", mastery: 0, theoreticalPotential: 0 };
    expect(registerPowerAbility([], ab)).toHaveLength(0);
    expect(registerPowerAbility([], { ...ab, acquisitionCause: "Trained at temple" })).toHaveLength(1);
  });

  it("blocks NPC knowledge they never acquired and flags leaks", () => {
    const g = world();
    expect(npcKnowsFact(g.npcs[0]!, "secret tunnel")).toBe(false);
    expect(npcKnowsFact(grantNpcKnowledge(g.npcs[0]!, "There is a secret tunnel"), "secret tunnel")).toBe(true);
    const leaky = { ...g, mysteries: [{ id: "m", title: "T", hiddenTruth: "The queen is a dragon", origin: "o", involvedEntities: [], historicalContext: "", clues: [], evidence: [], falseInterpretations: [], discoveryPaths: [], consequences: [], status: "hidden" as const }], npcs: [grantNpcKnowledge(g.npcs[0]!, "The queen is a dragon")] };
    expect(validateGenesisContinuity(leaky).some((w) => w.kind === "knowledge_leak")).toBe(true);
  });

  it("saves and recovers an unfinished checkpoint, and chapter summaries keep canon", () => {
    let g = createUnfinishedCheckpoint(world(), { chapter: "Chapter 2", activeScene: "Docks", unresolvedActions: [] });
    expect(g.checkpoints[0]!.completed).toBe(false);
    const moved = { ...g, npcs: g.npcs.map((n) => ({ ...n, location: "Elsewhere" })) };
    expect(recoverFromCheckpoint(moved, g.checkpoints[0]!.id).state.npcs[0]!.location).toBe("Unknown");
    g = recordGenesisChapterSummary(g, { chapter: "Chapter 1", characterDevelopment: [], npcDevelopment: [], relationships: [], events: ["Fire"], factionDevelopments: [], discoveries: [], consequences: [], newCanon: ["The docks burned"], unresolvedThreads: [] });
    g = recordGenesisChapterSummary(g, { chapter: "Chapter 2", characterDevelopment: [], npcDevelopment: [], relationships: [], events: [], factionDevelopments: [], discoveries: [], consequences: [], newCanon: [], unresolvedThreads: [] });
    expect(g.canonRecords).toContain("The docks burned");
  });

  it("director never overwrites existing NPCs and the GM block protects player agency", () => {
    const g = orchestrateGenesisUpdate(world(), { newNpcs: [{ name: "Mira", role: "Queen" }, { name: "Tov" }] });
    expect(g.npcs.find((n) => n.name === "Mira")!.role).toBe("Baker");
    expect(g.npcs).toHaveLength(3);
    expect(genesisForGm(g)).toContain("Never decide the player's actions");
  });

  it("survives repair and rewind without breaking existing story memory", () => {
    expect(repairGenesisState({ npcs: "bad" })!.npcs).toEqual([]);
    const s: Story = { id: "s", title: "t", fandom: "", character: "", start: "", canon: "", facts: [], chapters: [], checkpoint: "", hud: emptyHud, messages: [{ id: "a", role: "gm", text: "hi" }], summarizedUpTo: 0, updatedAt: 0, genesis: world() };
    expect(repairStory(s)!.genesis!.npcs).toHaveLength(2);
    const snapped = withSnap(s, "a");
    const later = { ...snapped, messages: [...snapped.messages, { id: "b", role: "gm" as const, text: "x" }], genesis: simulateWorldAdvance(world(), 3, "days").state };
    expect(rewindTo(later, 1).genesis!.clock.day).toBe(1);
  });
});