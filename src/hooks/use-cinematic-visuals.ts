import { useCallback, useEffect, useRef, type RefObject } from "react";
import { useServerFn } from "@tanstack/react-start";
import { analyzeCinematicReply, resolveCinematicPicture } from "@/lib/cinematic.functions";
import { cinematicPrompt, reconcileCinematicVisuals, selectCinematicVisuals } from "@/lib/cinematic";
import { visualSettings } from "@/lib/context-visuals";
import { findCast, shrinkImage } from "@/lib/visuals";
import type { Story } from "@/lib/rp";

/** Early scene analysis and independently resolving pictures never block narration or continuity. */
export function useCinematicVisuals(story: Story | null | undefined, current: RefObject<Story | null>, commit: (s: Story) => void, busy: boolean, onNote: (message: string) => void) {
  const analyze = useServerFn(analyzeCinematicReply);
  const resolve = useServerFn(resolveCinematicPicture);
  const stages = useRef(new Set<string>());
  const versions = useRef(new Map<string, number>());
  const resolving = useRef(new Set<string>());

  useEffect(() => {
    if (!story || visualSettings(story).intensity !== "cinematic") return;
    const msg = [...story.messages].reverse().find((m) => m.role === "gm");
    if (!msg || msg.ooc || !msg.text.trim()) return;
    const end = msg.text.lastIndexOf("\n\n");
    if (busy && end < 160) return;
    const stage = `${story.id}:${msg.id}:${busy ? "early" : "final"}`;
    if (stages.current.has(stage)) return;
    // Existing saved replies are not re-billed/re-analyzed simply by opening a story.
    if (!busy && msg.visuals?.some((v) => v.cinematic) && !stages.current.has(`${story.id}:${msg.id}:early`)) return;
    stages.current.add(stage);
    const version = (versions.current.get(msg.id) ?? 0) + 1;
    versions.current.set(msg.id, version);
    void analyze({ data: {
      text: (busy ? msg.text.slice(0, end) : msg.text).slice(-60000), fandom: story.fandom.slice(0, 300), location: story.hud.location.slice(0, 500),
      cast: (story.cast ?? []).slice(0, 100).map((c) => `${c.name}: ${c.look}`.slice(0, 500)),
      recent: story.messages.filter((m) => m.id !== msg.id).slice(-12).flatMap((m) => (m.visuals ?? []).map((v) => v.caption.slice(0, 500))).slice(-20),
    } }).then((result) => {
      const cur = current.current;
      const target = cur?.messages.find((m) => m.id === msg.id);
      if (!cur || cur.id !== story.id || !target || visualSettings(cur).intensity !== "cinematic" || versions.current.get(msg.id) !== version) return;
      if (result.error) { onNote(result.error); return; }
      const visuals = reconcileCinematicVisuals(target.visuals ?? [], selectCinematicVisuals(cur, target, result.visuals));
      commit({ ...cur, messages: cur.messages.map((m) => m.id === msg.id ? { ...m, visuals } : m) });
    }).catch(() => onNote("Scene pictures couldn't be checked; your story is saved."));
  }, [story, busy, analyze, current, commit, onNote]);

  useEffect(() => {
    if (!story || visualSettings(story).intensity !== "cinematic") return;
    // Newest scenes first; do not wait for cover/cast/old reply lookup batches.
    for (const msg of [...story.messages].reverse()) for (const visual of msg.visuals ?? []) {
      if (!visual.cinematic || visual.status !== "pending" || visual.image) continue;
      const job = `${story.id}:${msg.id}:${visual.key}`;
      if (resolving.current.has(job)) continue;
      resolving.current.add(job);
      const before = story.messages.slice(0, story.messages.findIndex((m) => m.id === msg.id));
      void resolve({ data: {
        fandom: story.fandom.slice(0, 300), ...(story.wiki ? { wiki: story.wiki } : {}), kind: visual.kind, name: visual.name,
        ...(visual.variant ? { variant: visual.variant } : {}), prompt: cinematicPrompt(story, visual).slice(0, 6000), generation: visualSettings(story).generation,
        originalCharacter: visual.kind === "character" && (findCast(story.cast, visual.name)?.canon === false || /^original\b/i.test(story.fandom)),
        excluded: before.filter((m) => m.role === "gm").slice(-6).flatMap((m) => (m.visuals ?? []).map((v) => v.image)).filter((u) => u.startsWith("https://") && u.length <= 2000).slice(-20),
      } }).then(async (result) => {
        let image = result.image;
        if (image.startsWith("data:image/")) {
          const blob = await (await fetch(image)).blob();
          image = await shrinkImage(new File([blob], "scene", { type: blob.type }), 960);
        }
        const cur = current.current;
        if (!cur || cur.id !== story.id || visualSettings(cur).intensity !== "cinematic") return;
        const target = cur.messages.find((m) => m.id === msg.id);
        if (!target?.visuals?.some((v) => v.key === visual.key)) return; // rewind/final replacement discarded this job
        const repeated = before.slice(-12).some((m) => m.visuals?.some((v) => v.image && v.image === image)) || target.visuals.some((v) => v.key !== visual.key && v.image && v.image === image);
        if (repeated) image = "";
        commit({ ...cur, messages: cur.messages.map((m) => m.id === msg.id ? { ...m, visuals: (m.visuals ?? []).map((v) => v.key === visual.key ? { ...v, image, status: image ? "ready" : "unavailable", ...(result.source && image ? { source: result.source } : {}), ...(result.error ? { error: result.error } : repeated ? { error: "Repeated picture skipped." } : {}) } : v) } : m) });
      }).catch(() => {
        const cur = current.current;
        if (!cur || cur.id !== story.id) return;
        commit({ ...cur, messages: cur.messages.map((m) => m.id === msg.id ? { ...m, visuals: (m.visuals ?? []).map((v) => v.key === visual.key ? { ...v, status: "unavailable", error: "Picture couldn't load. Retry pictures." } : v) } : m) });
      }).finally(() => resolving.current.delete(job));
    }
  }, [story, resolve, current, commit]);

  return useCallback((key: string) => {
    const cur = current.current;
    if (!cur) return;
    commit({ ...cur, messages: cur.messages.map((m) => ({ ...m, visuals: (m.visuals ?? []).map((v) => v.key === key ? { ...v, image: "", status: "pending", error: "" } : v) })) });
  }, [current, commit]);
}