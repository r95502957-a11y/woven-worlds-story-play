// Server functions for AI-powered Genesis Engine operations via Gemini (src/lib/gemini.server.ts).
import { createServerFn } from "@tanstack/react-start";
import { parseLooseJson } from "@/lib/lore";
import type { GenesisMystery, GenesisNpc, GenesisState, TimeUnit } from "./types";
import { emptyGenesisState, validateGenesisContinuity } from "./continuity";
import { addGenesisMystery, evaluatePossibilities, formatWorldClock, simulateWorldAdvance } from "./simulation";
import { createGenesisNpc } from "./world-npc";

export const generateGenesisWorld = createServerFn({ method: "POST" })
  .inputValidator((d: { title: string; fandom: string; premise: string; canon: string; character: string }) => d)
  .handler(async ({ data }): Promise<GenesisState> => {
    const { geminiText } = await import("@/lib/gemini.server");
    const prompt = `Build a complete, internally consistent fictional world state for the roleplay "${data.title}" (${data.fandom || "Original"}).
Premise: ${data.premise || data.canon || "Open-ended campaign"}
Player character: ${data.character || "Protagonist"}

Return ONLY valid JSON matching this shape:
{
  "world": {
    "name": "string",
    "genre": "string",
    "summary": "2-3 sentences",
    "geography": ["3-5 locations"],
    "civilizations": ["2-4 civilizations/cultures"],
    "species": ["1-3 species/races"],
    "governments": ["1-3 political systems"],
    "economies": ["1-3 economic pillars"],
    "religions": ["1-2 belief systems"],
    "technology": "string",
    "science": "string",
    "supernatural": "string",
    "cosmology": "string",
    "realityRules": ["3-5 firm world rules"],
    "resources": ["2-4 key resources"],
    "conflicts": ["2-3 active world conflicts"],
    "historicalEvents": ["2-4 foundational historical events"]
  },
  "factions": [
    { "name": "string", "kind": "string", "objectives": ["1-2"], "resources": ["1-2"], "conflicts": ["0-1"], "currentActivities": ["1"] }
  ],
  "npcs": [
    { "name": "string", "age": "string", "role": "string", "background": "1 sentence", "location": "string", "motivations": ["1-2"], "goals": ["1-2"], "fears": ["1"], "ordinary": true, "knownFacts": ["1-2"] }
  ],
  "mysteries": [
    { "title": "string", "hiddenTruth": "fixed underlying truth", "origin": "independent past origin", "clue": "first observable clue" }
  ],
  "storylines": [
    { "title": "string", "kind": "parallel", "summary": "1 sentence", "involved": ["name"] }
  ],
  "canonRecords": ["3-5 permanent canon statements"]
}
Include 2-3 factions, 3-4 independent NPCs (at least 1 ordinary civilian), 2 mysteries with real origins, and 2 parallel storylines.`;

    const raw = await geminiText("You are the Genesis World Engine. Return strictly valid JSON.", prompt, true);
    const parsed = parseLooseJson(raw) as Record<string, unknown> | null;
    const base = emptyGenesisState(data.title || "Untitled World", data.fandom || "Original");
    if (!parsed) return { ...base, initialized: true };

    const w = (parsed["world"] && typeof parsed["world"] === "object" ? parsed["world"] : {}) as Record<string, unknown>;
    const strs = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string" && x.trim().length > 0) : []);
    const str = (v: unknown, d = "") => (typeof v === "string" && v.trim() ? v.trim() : d);

    const state: GenesisState = {
      ...base,
      initialized: true,
      world: {
        ...base.world,
        name: str(w["name"], data.title || "Untitled World"),
        genre: str(w["genre"], data.fandom || "Mixed"),
        summary: str(w["summary"]),
        geography: strs(w["geography"]),
        civilizations: strs(w["civilizations"]),
        species: strs(w["species"]),
        governments: strs(w["governments"]),
        economies: strs(w["economies"]),
        religions: strs(w["religions"]),
        technology: str(w["technology"]),
        science: str(w["science"]),
        supernatural: str(w["supernatural"]),
        cosmology: str(w["cosmology"]),
        realityRules: strs(w["realityRules"]),
        resources: strs(w["resources"]),
        conflicts: strs(w["conflicts"]),
        historicalEvents: strs(w["historicalEvents"]),
      },
      factions: (Array.isArray(parsed["factions"]) ? parsed["factions"] : []).slice(0, 6).map((f, i) => {
        const r = f as Record<string, unknown>;
        return {
          id: `fac-${i + 1}`,
          name: str(r["name"], `Faction ${i + 1}`),
          kind: str(r["kind"], "Organization"),
          objectives: strs(r["objectives"]),
          resources: strs(r["resources"]),
          relationships: [],
          conflicts: strs(r["conflicts"]),
          currentActivities: strs(r["currentActivities"]),
          lastUpdatedSeconds: base.clock.totalSeconds,
        };
      }),
      npcs: (Array.isArray(parsed["npcs"]) ? parsed["npcs"] : []).slice(0, 8).map((n, i) => {
        const r = n as Record<string, unknown>;
        return createGenesisNpc({
          id: `npc-${i + 1}`,
          name: str(r["name"], `NPC ${i + 1}`),
          age: str(r["age"], "Adult"),
          role: str(r["role"], "Civilian"),
          background: str(r["background"]),
          location: str(r["location"], "Unknown"),
          motivations: strs(r["motivations"]),
          goals: strs(r["goals"]),
          fears: strs(r["fears"]),
          knownFacts: strs(r["knownFacts"]),
          ordinary: typeof r["ordinary"] === "boolean" ? r["ordinary"] : i === 0,
        });
      }),
      storylines: (Array.isArray(parsed["storylines"]) ? parsed["storylines"] : []).slice(0, 6).map((s, i) => {
        const r = s as Record<string, unknown>;
        return {
          id: `st-${i + 1}`,
          title: str(r["title"], `Storyline ${i + 1}`),
          kind: "parallel" as const,
          summary: str(r["summary"]),
          involved: strs(r["involved"]),
          status: "active" as const,
          playerAware: false,
          nextPossibleBeat: "",
          updatedAtSeconds: base.clock.totalSeconds,
        };
      }),
      canonRecords: strs(parsed["canonRecords"]),
    };

    let mysteries: GenesisMystery[] = [];
    for (const rawM of (Array.isArray(parsed["mysteries"]) ? parsed["mysteries"] : []).slice(0, 4)) {
      const r = rawM as Record<string, unknown>;
      mysteries = addGenesisMystery(mysteries, {
        id: `mys-${mysteries.length + 1}`,
        title: str(r["title"]),
        hiddenTruth: str(r["hiddenTruth"]),
        origin: str(r["origin"]),
        involvedEntities: [],
        historicalContext: "",
        clues: str(r["clue"]) ? [{ id: "c1", text: str(r["clue"]), discovered: false }] : [],
        evidence: [],
        falseInterpretations: [],
        discoveryPaths: [],
        consequences: [],
        status: "hidden",
      });
    }
    state.mysteries = mysteries;
    state.possibilities = evaluatePossibilities(state);
    state.warnings = validateGenesisContinuity(state);
    state.auditLog.push({ atSeconds: state.clock.totalSeconds, module: "WorldGenesis", action: `Generated world "${state.world.name}"` });
    return state;
  });

export const advanceGenesisWorld = createServerFn({ method: "POST" })
  .inputValidator((d: { state: GenesisState; amount: number; unit: TimeUnit }) => d)
  .handler(async ({ data }): Promise<{ state: GenesisState; summary: string }> => {
    const res = simulateWorldAdvance(data.state, data.amount, data.unit);
    const summary = `Advanced ${data.amount} ${data.unit} to ${formatWorldClock(res.state.clock)} (${res.generatedEvents.length} events, ${res.triggeredConsequences.length} consequences).`;
    return {
      state: { ...res.state, warnings: validateGenesisContinuity(res.state) },
      summary,
    };
  });

export const generateGenesisNpc = createServerFn({ method: "POST" })
  .inputValidator((d: { worldName: string; genre: string; existingNames: string[]; prompt?: string }) => d)
  .handler(async ({ data }): Promise<GenesisNpc> => {
    const { geminiText } = await import("@/lib/gemini.server");
    const raw = await geminiText(
      "You are the Genesis NPC Engine. Return strictly valid JSON for one independent NPC.",
      `World: ${data.worldName} (${data.genre}). Existing NPCs: ${data.existingNames.join(", ") || "none"}. ${data.prompt || "Create an independent NPC with their own life."}
Return JSON: { "name": "", "age": "", "role": "", "background": "", "location": "", "motivations": [""], "goals": [""], "fears": [""], "ordinary": true, "knownFacts": [""] }`,
      true,
    );
    const p = (parseLooseJson(raw) ?? {}) as Record<string, unknown>;
    const str = (v: unknown, d = "") => (typeof v === "string" && v.trim() ? v.trim() : d);
    const strs = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : []);
    return createGenesisNpc({
      id: `npc-${Date.now().toString(36)}`,
      name: str(p["name"], "Unnamed Wanderer"),
      age: str(p["age"], "Adult"),
      role: str(p["role"], "Civilian"),
      background: str(p["background"]),
      location: str(p["location"], "Unknown"),
      motivations: strs(p["motivations"]),
      goals: strs(p["goals"]),
      fears: strs(p["fears"]),
      knownFacts: strs(p["knownFacts"]),
      ordinary: typeof p["ordinary"] === "boolean" ? p["ordinary"] : true,
    });
  });