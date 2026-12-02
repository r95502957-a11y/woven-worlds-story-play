// Pure policy for per-reply scene pictures; legacy visual selection stays unchanged.
import type { Msg, Story } from "./rp";
import type { ReplyVisual, VisualCandidate } from "./context-visuals";
import { findCast, normName, parseBlocks, seedFrom } from "./visuals";

/** An empty/malformed director result still illustrates the actual prose, never random filler. */
export function cinematicFallback(text: string, location: string): VisualCandidate[] {
  const paragraph = parseBlocks(text).find((b) => b.kind === "narration");
  if (!paragraph || paragraph.kind !== "narration") return [];
  return [{ kind: "place", name: location.trim().slice(0, 150) || "Current scene", caption: "Current scene", anchor: paragraph.text.slice(0, 100), important: true, scenePrompt: paragraph.text.slice(0, 1600) }];
}

export function cinematicKey(v: VisualCandidate) {
  return `cinematic:${v.kind}:${normName(v.name)}:${normName(v.variant ?? "")}:${seedFrom(v.scenePrompt || v.caption)}`;
}

export function selectCinematicVisuals(story: Story, msg: Msg, candidates: VisualCandidate[]): ReplyVisual[] {
  const index = story.messages.findIndex((m) => m.id === msg.id);
  const earlier = story.messages.slice(0, index < 0 ? story.messages.length : index).filter((m) => m.role === "gm");
  const recent = earlier.slice(-6).flatMap((m) => m.visuals ?? []);
  const selected: ReplyVisual[] = [];
  const keys = new Set<string>();
  for (const v of candidates) {
    if (!msg.text.includes(v.anchor)) continue;
    const key = cinematicKey(v);
    if (keys.has(key) || recent.some((old) => old.key === key)) continue;
    if (selected.some((old) => old.kind === v.kind && normName(old.name) === normName(v.name))) continue;
    const member = v.kind === "character" && !v.variant ? findCast(story.cast, v.name) : undefined;
    const portrait = member?.portrait;
    const image = portrait && !portrait.startsWith("https://image.pollinations.ai/") && !recent.some((old) => old.image === portrait) ? portrait : "";
    if (image && selected.some((old) => old.image === image)) continue;
    // Do not substitute a familiar base portrait for a different transformation/outfit.
    if (member && portrait && recent.some((old) => old.image === portrait)) continue;
    keys.add(key);
    selected.push({ ...v, key, cinematic: true, image, status: image ? "ready" : "pending", ...(image && member?.source ? { source: member.source } : {}) });
    if (selected.length === 3) break;
  }
  return selected;
}

/** Keep finished early pictures only when the final scene still asks for exactly that frame. */
export function reconcileCinematicVisuals(previous: ReplyVisual[], next: ReplyVisual[]): ReplyVisual[] {
  return next.map((v) => {
    const old = previous.find((p) => p.key === v.key);
    return old ? { ...old, ...v, image: old.image || v.image, status: old.status ?? v.status ?? "pending", ...(old.source ? { source: old.source } : {}) } : v;
  });
}

export function cinematicPrompt(story: Story, v: VisualCandidate) {
  return `Create one polished, wide 16:9 story illustration, no text or collage. Art style: ${story.style || story.fandom + " faithful illustration"}. World: ${story.fandom}. Depict ONLY this visible moment: ${v.scenePrompt || v.caption}. Subject: ${v.name}. Exact form/state: ${v.variant || "as described in this scene"}. Narrative anchor: ${v.anchor}. Preserve stated location, scale, lighting, action, outfits and canon identity. No unrelated people, random scenery or unseen events. Established appearances: ${(story.cast ?? []).filter((c) => (v.scenePrompt || v.caption).toLowerCase().includes(c.name.toLowerCase())).map((c) => `${c.name}: ${c.look}`).join("; ")}`;
}