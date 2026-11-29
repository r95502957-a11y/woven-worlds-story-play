import { describe, it, expect } from "vitest";
import { mergeFamiliarity, repairFamiliarity, familiarityForGm } from "@/lib/familiarity";
import { withSnap, rewindTo } from "@/lib/timeline";
import type { Story } from "@/lib/rp";

function baseStory(): Story {
  return {
    id: "s1",
    title: "Test",
    fandom: "Sci-Fi",
    character: "Alex",
    start: "Lab",
    canon: "",
    messages: [
      { id: "m1", role: "user", text: "I activate my power suit." },
      { id: "m2", role: "gm", text: "Everyone stares at the suit." },
    ],
    facts: [],
    chapters: [],
    checkpoint: "",
    hud: { location: "Lab", time: "Day 1", chapter: "Chapter 1", condition: "Healthy", nearby: ["Kai", "Mira"], threads: [] },
    summarizedUpTo: 0,
    updatedAt: 1,
  };
}

describe("familiarity ledger", () => {
  it("accumulates witnesses and timesShown without losing firstSeenTurn or prior entries", () => {
    const t1 = mergeFamiliarity(undefined, [{ subject: "Power Suit", summary: "armored flight & plasma", witnesses: ["Kai", "Mira"], reaction: "stunned" }], 1);
    expect(t1).toHaveLength(1);
    expect(t1[0]?.firstSeenTurn).toBe(1);
    expect(t1[0]?.timesShown).toBe(1);

    const t2 = mergeFamiliarity(t1, [{ subject: "Power Suit", witnesses: ["Mira", "Devon"], reaction: "Kai nodded knowingly; Devon was surprised" }], 5);
    expect(t2).toHaveLength(1);
    expect(t2[0]?.firstSeenTurn).toBe(1);
    expect(t2[0]?.lastSeenTurn).toBe(5);
    expect(t2[0]?.timesShown).toBe(2);
    expect(t2[0]?.witnesses).toEqual(["Kai", "Mira", "Devon"]);
  });

  it("marks prior witnesses as familiar in the GM prompt block and forbids first-time shock", () => {
    const entries = mergeFamiliarity(undefined, [{ subject: "Power Suit", summary: "armored flight", witnesses: ["Kai", "Mira"], reaction: "awed" }], 1);
    const block = familiarityForGm(entries, ["Kai"], "I deploy my Power Suit again");
    expect(block).toContain("ALREADY WITNESSED");
    expect(block).toContain("Power Suit");
    expect(block).toContain("Kai, Mira");
    expect(block).toContain("NEVER shock");
  });

  it("preserves and restores familiarity across timeline rewind snapshots", () => {
    let s = baseStory();
    s = { ...s, familiarity: mergeFamiliarity(s.familiarity, [{ subject: "Power Suit", witnesses: ["Kai"] }], 1) };
    s = withSnap(s, "m2");
    s = {
      ...s,
      messages: [...s.messages, { id: "m3", role: "user", text: "Again" }, { id: "m4", role: "gm", text: "Devon sees it" }],
      familiarity: mergeFamiliarity(s.familiarity, [{ subject: "Power Suit", witnesses: ["Devon"] }], 2),
    };
    expect(s.familiarity?.[0]?.witnesses).toEqual(["Kai", "Devon"]);
    const rewound = rewindTo(s, 2);
    expect(rewound.familiarity?.[0]?.witnesses).toEqual(["Kai"]);
  });

  it("repairs malformed saved familiarity arrays safely", () => {
    expect(repairFamiliarity("bad")).toBeUndefined();
    const repaired = repairFamiliarity([{ subject: "Power Suit", witnesses: ["Kai", "kai"] }, { nope: true }]);
    expect(repaired).toHaveLength(1);
    expect(repaired?.[0]?.witnesses).toEqual(["Kai"]);
  });
});