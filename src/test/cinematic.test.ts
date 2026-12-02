import { describe, expect, it } from "vitest";
import { emptyStory, exportJson, parseExport } from "@/lib/transfer";
import { cinematicFallback, cinematicPrompt, reconcileCinematicVisuals, selectCinematicVisuals } from "@/lib/cinematic";
import { readCandidates, repairVisuals, selectVisuals, visualSettings, type VisualCandidate } from "@/lib/context-visuals";
import { applyPictures, pendingPictures } from "@/lib/real-pictures";
import { rewindTo } from "@/lib/timeline";

const msg = { id: "reply", role: "gm" as const, text: "Stars surround the ship.\n\nYou enter the control room.\n\nNaruto stands before you.\n\nA nuclear explosion blooms over the planet." };
const scene: VisualCandidate = { kind: "place", name: "Space", caption: "Ship above the planet", anchor: "Stars surround the ship.", important: true, scenePrompt: "Wide shot of a ship above a planet in space, stars beyond." };
const room: VisualCandidate = { ...scene, name: "Control room", caption: "Control room interior", anchor: "You enter the control room.", scenePrompt: "Interior of the ship's control room." };
const blast: VisualCandidate = { ...scene, kind: "reference", name: "Nuclear explosion", caption: "Nuclear blast above the planet", anchor: "A nuclear explosion blooms over the planet.", scenePrompt: "A giant nuclear explosion over the planet, viewed from space." };
const story = () => ({ ...emptyStory(), fandom: "Original world", visualSettings: { intensity: "cinematic" as const, generation: true }, messages: [msg] });

describe("cinematic scene rules", () => {
  it("an empty director uses actual visible narration, never unrelated scenery", () => {
    expect(cinematicFallback("A nuclear explosion blooms over the planet.", "Space")[0]?.scenePrompt).toBe("A nuclear explosion blooms over the planet.");
    expect(cinematicFallback("[OOC] This is just a question.", "Space")).toEqual([]);
  });
  it("selects scene pictures for a reply and caps at three", () => {
    const s = story();
    expect(visualSettings(s).intensity).toBe("cinematic");
    expect(selectVisuals(s, msg, [scene, room, blast, { ...scene, name: "Fourth" }])).toHaveLength(3);
  });
  it("space frames preserve the actual space composition", () => {
    const visual = selectCinematicVisuals(story(), msg, [scene])[0];
    expect(visual?.scenePrompt).toBe("Wide shot of a ship above a planet in space, stars beyond.");
    expect(cinematicPrompt(story(), scene)).toContain(scene.scenePrompt);
    expect(visual?.image).toBe("");
  });
  it("room frames never reuse an old space image", () => {
    const old = { ...msg, id: "old", visuals: [{ ...scene, key: "old", image: "https://example.org/space.jpg", status: "ready" as const }] };
    const s = { ...story(), messages: [old, msg] };
    expect(selectCinematicVisuals(s, msg, [room])[0]?.image).toBe("");
    expect(selectCinematicVisuals(s, msg, [room])[0]?.scenePrompt).toBe("Interior of the ship's control room.");
  });
  it("an actual nuclear explosion gets its own blast frame", () => {
    expect(selectCinematicVisuals(story(), msg, [blast])[0]?.name).toBe("Nuclear explosion");
    expect(selectCinematicVisuals(story(), msg, [{ ...blast, anchor: "A hypothetical explosion" }])).toEqual([]);
  });
  it("a present fandom character uses their actual identity", () => {
    const s = { ...story(), cast: [{ id: "naruto", name: "Naruto", look: "orange jacket", portrait: "https://example.org/naruto.jpg", source: "wiki" as const }] };
    const v: VisualCandidate = { ...scene, kind: "character", name: "Naruto", anchor: "Naruto stands before you." };
    expect(selectCinematicVisuals(s, msg, [v])[0]?.image).toBe("https://example.org/naruto.jpg");
    expect(selectCinematicVisuals(s, msg, [{ ...v, variant: "Six Paths Sage Mode" }])[0]?.image).toBe("");
  });
  it("suppresses the same composition but allows fresh action in the same place", () => {
    const first = selectCinematicVisuals(story(), msg, [scene])[0];
    if (!first) throw new Error("Missing scene");
    const s = { ...story(), messages: [{ ...msg, id: "old", visuals: [first] }, msg] };
    expect(selectCinematicVisuals(s, msg, [scene])).toEqual([]);
    expect(selectCinematicVisuals(s, msg, [{ ...scene, scenePrompt: "The ship turns toward the planet, viewed from behind." }])).toHaveLength(1);
  });
  it("rejects the same image repeated under a different character label", () => {
    const s = { ...story(), cast: [{ id: "naruto", name: "Naruto", look: "orange jacket", portrait: "https://example.org/naruto.jpg", source: "wiki" as const }], messages: [{ ...msg, id: "old", visuals: [{ ...scene, key: "another", image: "https://example.org/naruto.jpg" }] }, msg] };
    expect(selectCinematicVisuals(s, msg, [{ ...scene, kind: "character", name: "Naruto", anchor: "Naruto stands before you." }])).toEqual([]);
  });
  it("keeps early finished images only for frames still selected at the end", () => {
    const first = selectCinematicVisuals(story(), msg, [scene]);
    const ready = first.map((v) => ({ ...v, image: "https://example.org/space.jpg", status: "ready" as const }));
    expect(reconcileCinematicVisuals(ready, first)[0]?.image).toBe("https://example.org/space.jpg");
    expect(reconcileCinematicVisuals(ready, selectCinematicVisuals(story(), msg, [blast]))[0]?.image).toBe("");
  });
  it("keeps cinematic pictures out of the slow legacy resolver", () => {
    const s = { ...story(), coverSource: "upload" as const, messages: [{ ...msg, visuals: selectCinematicVisuals(story(), msg, [scene]) }] };
    expect(pendingPictures(s)).toEqual([]);
    expect(applyPictures(s, []).messages[0]?.visuals).toEqual(s.messages[0]?.visuals);
  });
  it("preserves long scene descriptions and frame keys through repair/export", () => {
    const s = { ...story(), messages: [{ ...msg, visuals: selectCinematicVisuals(story(), msg, [scene]) }] };
    const original = s.messages[0]?.visuals ?? [];
    expect(repairVisuals(original)[0]?.key).toBe(original[0]?.key);
    expect(readCandidates(original)[0]?.scenePrompt).toBe(scene.scenePrompt);
    expect(parseExport(exportJson(s))?.messages[0]?.visuals?.[0]?.scenePrompt).toBe(scene.scenePrompt);
  });
  it("rewind removes discarded scene pictures", () => {
    const s = { ...story(), messages: [{ ...msg, visuals: selectCinematicVisuals(story(), msg, [scene]) }] };
    expect(rewindTo(s, 0).messages).toEqual([]);
  });
});