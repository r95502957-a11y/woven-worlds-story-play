import { describe, expect, it } from "vitest";
import {
  advanceParallelClock,
  checkKnowledgeLeak,
  classifySceneDepth,
  emptyParallelWorld,
  mergeParallelWorld,
  parallelWorldForGm,
  recordWorldEvent,
  repairParallelWorld,
  selectRotatingCoverage,
  validateContinuity,
} from "../lib/parallel-world";
import { NOVEL_NARRATIVE_RULES, OMNISCIENT_MEANWHILE_RULES } from "../lib/prompts";
import { parseBlocks } from "../lib/visuals";
import { rewindTo, withSnap } from "../lib/timeline";
import { emptyHud, type Story } from "../lib/rp";

describe("Omniscient Parallel World Engine + Novel-Grade Narrative Engine", () => {
  it("TEST 1: Split Mission — tracks multiple separated groups independently with rotating Meanwhile coverage", () => {
    let state = emptyParallelWorld();
    state = mergeParallelWorld(
      state,
      {
        elapsedMinutes: 15,
        storylines: [
          { entity: "Team Alpha", kind: "teammate", location: "North Relay Tower", activity: "decrypting logs", immediateObjective: "disable jammer", priority: 5 },
          { entity: "Team Beta", kind: "teammate", location: "Sublevel Dock", activity: "evading patrol", immediateObjective: "secure exit", priority: 4 },
          { entity: "Mira", kind: "npc", location: "Headquarters", activity: "reviewing missing report", immediateObjective: "contact operatives", priority: 3 },
        ],
      },
      1,
    );

    expect(state.storylines).toHaveLength(3);
    const firstBatch = selectRotatingCoverage(state, 2);
    expect(firstBatch.map((s) => s.entity)).toEqual(["Team Alpha", "Team Beta"]);

    // After Team Alpha and Team Beta are covered, Mira rises in rotating coverage.
    state = mergeParallelWorld(state, { coveredEntities: ["Team Alpha", "Team Beta"], storylines: [] }, 4);
    const secondBatch = selectRotatingCoverage(state, 2);
    expect(secondBatch.map((s) => s.entity)).toContain("Mira");
  });

  it("TEST 2: Independent NPCs — off-screen NPCs pursue objectives and accumulate consequences without player interaction", () => {
    let state = emptyParallelWorld();
    state = mergeParallelWorld(
      state,
      {
        elapsedMinutes: 20,
        storylines: [
          {
            entity: "Commander Vane",
            kind: "npc",
            location: "Council Chamber",
            activity: "lobbying the syndicate",
            immediateObjective: "pass lockdown decree",
            longTermObjective: "seize border command",
            previousActions: ["dismissed scout warning"],
            consequences: ["eastern gate sealed"],
            futureIntentions: ["arrest dissident officers"],
          },
        ],
      },
      2,
    );
    const vane = state.storylines.find((s) => s.entity === "Commander Vane");
    expect(vane?.consequences).toContain("eastern gate sealed");
    expect(vane?.futureIntentions).toContain("arrest dissident officers");
  });

  it("TEST 3: Secret Information — NPC secret does not leak into player-character knowledge", () => {
    let state = emptyParallelWorld();
    state = mergeParallelWorld(
      state,
      {
        storylines: [{ entity: "Kael", kind: "npc", location: "Archive", secrets: ["Kael is the double agent for Obsidian"] }],
        knowledgeUpdates: {
          playerKnown: ["The archive door was forced open"],
          npcKnown: { Kael: ["Kael is the double agent for Obsidian"] },
          narratorOnly: ["Kael is the double agent for Obsidian"],
          meanwhileRevealed: ["Kael burned a coded ledger in the archive"],
        },
      },
      1,
    );

    expect(checkKnowledgeLeak(state, "Kael is the double agent for Obsidian")).toBe(false);
    expect(state.knowledge.narratorOnly).toContain("Kael is the double agent for Obsidian");
    expect(state.knowledge.playerKnown).not.toContain("Kael is the double agent for Obsidian");
  });

  it("TEST 4: Time Synchronization — advancing main scene by 10 minutes advances all active parallel storylines by 10 minutes", () => {
    let state = mergeParallelWorld(
      emptyParallelWorld(),
      {
        storylines: [
          { entity: "Team Alpha", kind: "teammate", location: "Tower", status: "active" },
          { entity: "Retired Scout", kind: "npc", location: "Harbor", status: "paused" },
        ],
      },
      1,
    );
    state = advanceParallelClock(state, 10);
    expect(state.clockMinutes).toBe(10);
    expect(state.lastElapsedMinutes).toBe(10);
    expect(state.storylines.find((s) => s.entity === "Team Alpha")?.lastClockMinutes).toBe(10);
    expect(state.storylines.find((s) => s.entity === "Retired Scout")?.lastClockMinutes).toBe(0);
  });

  it("TEST 5: Novel-Grade Narration — adaptive depth & pacing scales across simple, normal, complex, dramatic, and climactic scenes", () => {
    expect(classifySceneDepth({ text: "I nod and walk outside.", nearbyCount: 0, inCombat: false, activeThreads: 1 })).toEqual({
      tier: "simple",
      minWords: 250,
      maxWords: 450,
      pacing: "fast",
    });
    expect(classifySceneDepth({ text: "I ask the merchant about the northern road.", nearbyCount: 1, inCombat: false, activeThreads: 1 }).tier).toBe("normal");
    expect(classifySceneDepth({ text: '"We need to talk about the treaty," I say.', nearbyCount: 3, inCombat: false, activeThreads: 2 }).tier).toBe("complex");
    expect(classifySceneDepth({ text: "I confront him about the secret ambush.", nearbyCount: 2, inCombat: false, activeThreads: 2 }).tier).toBe("dramatic");
    expect(classifySceneDepth({ text: "I draw my blade for the final battle.", nearbyCount: 3, inCombat: true, activeThreads: 3 })).toEqual({
      tier: "climactic",
      minWords: 1000,
      maxWords: 1600,
      pacing: "slow",
    });
  });

  it("TEST 6: Continuity — prevents duplicate events, flags dual-location conflicts, repairs cleanly, and survives rewind snapshots", () => {
    let state = emptyParallelWorld();
    const ev = {
      timestamp: "T+10m",
      clockMinutes: 10,
      location: "Sublevel Dock",
      characters: ["Team Beta"],
      description: "Team Beta tripped the perimeter sensor.",
      cause: "Rushed entry",
      consequences: ["Dock alarm raised"],
      knowledgeGained: { "Dock Guard": ["Intruders at Sublevel Dock"] },
      storylinesAffected: ["Team Beta"],
      status: "active" as const,
    };
    state = recordWorldEvent(state, ev);
    state = recordWorldEvent(state, ev);
    expect(state.events).toHaveLength(1);

    state = mergeParallelWorld(state, { storylines: [{ entity: "Sora", kind: "teammate", location: "Harbor", status: "active" }] }, 2);
    const warnings = validateContinuity(state, "Abandoned Lab", ["Sora"]);
    expect(warnings.length).toBe(1);
    expect(warnings[0]).toContain("Sora");

    expect(repairParallelWorld(state)?.events).toHaveLength(1);

    const base: Story = {
      id: "s1",
      title: "Test",
      fandom: "Original",
      character: "Aria",
      start: "",
      canon: "",
      facts: [],
      chapters: [],
      checkpoint: "",
      hud: emptyHud,
      messages: [{ id: "m1", role: "gm", text: "Opening" }],
      summarizedUpTo: 0,
      updatedAt: 1,
      parallelWorld: state,
    };
    const snapped = withSnap(base, "m1");
    const later = { ...snapped, messages: [...snapped.messages, { id: "m2", role: "user" as const, text: "Next" }], parallelWorld: emptyParallelWorld() };
    const rewound = rewindTo(later, 1);
    expect(rewound.parallelWorld?.events).toHaveLength(1);
  });

  it("TEST 7: Player Agency & Multi-Location Meanwhile Formatting — preserves player agency rules and parses multi-location Meanwhile + World Developments", () => {
    expect(NOVEL_NARRATIVE_RULES).toContain("never invent or dictate the player character's dialogue, thoughts, emotions, intentions, decisions");
    expect(OMNISCIENT_MEANWHILE_RULES).toContain("SIMULTANEOUS TIMELINE");
    const promptBlock = parallelWorldForGm(emptyParallelWorld(), "Aria", "Lab", [], "I inspect the console.", 1);
    expect(promptBlock).toContain("PARALLEL WORLD ENGINE");
    expect(promptBlock).toContain("ADAPTIVE NARRATIVE DEPTH TARGET");

    const parsed = parseBlocks(
      `The main corridor hummed.\n\n[MEANWHILE: Headquarters]\n**Mira:** "Something doesn't add up."\n\n[MEANWHILE: Sublevel Dock]\nFootsteps echoed.\n\n[WORLD DEVELOPMENTS]\nThe eastern gate was sealed.`,
    );
    expect(parsed.filter((b) => b.kind === "meanwhile")).toHaveLength(2);
    expect(parsed.some((b) => b.kind === "worldDevelopments")).toBe(true);
  });
});