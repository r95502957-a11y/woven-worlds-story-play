import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { parseLooseJson } from './lore';
import { PLANNER_RULES, repairStoryPlan } from './story-planner';

export const prepareStoryPlan = createServerFn({ method: 'POST' })
  .inputValidator((d: unknown) => z.object({ context: z.string().max(60000), transcript: z.string().max(30000), chapter: z.number().int().min(1), turn: z.number().int().min(0) }).parse(d))
  .handler(async ({ data }) => {
    try {
      const { geminiText } = await import('./gemini.server');
      const result = await geminiText(`${PLANNER_RULES}\nYou are a novel architect. Return valid JSON only.`,
        `${data.context}\nRecent actual story:\n${data.transcript}\nCreate the FUTURE roadmap starting at chapter ${data.chapter}. Cover the entire intended novel/endgame with 5-10 escalating arcs; detail every chapter in the next two arcs (3-6 chapters each), and outline the later arcs. Respect requested pace/length; no fixed total length when an ongoing saga is requested. For canon worlds anchor arcs to the actual source timeline, preserving unaffected events. Original worlds use established world rules. Do not invent past events or new secret truths that contradict the vault. Include alternate routes that allow refusal or a different allegiance, not compulsory outcomes. Do not prescribe player actions.
Return {"premise":"","endgame":"conditional resolution","themes":[""],"arcs":[{"id":"A1","title":"","fromChapter":${data.chapter},"toChapter":${data.chapter + 3},"goal":"","conflict":"","turningPoint":"","resolution":"conditional","alternatives":[""],"chapters":[{"id":"A1C${data.chapter}","number":${data.chapter},"title":"","purpose":"","beats":["conditional world/NPC developments"],"setup":["canon or existing vault seed references / subtle foreshadowing"],"payoff":["earned only, respect vault earliest chapter"],"bridges":["alternative causal opportunities if player declines"]}]}]}`, true);
      const parsed = parseLooseJson(result);
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return { plan: null, error: 'The story plan was incomplete. Try again.' };
      let plan = repairStoryPlan({ ...parsed, createdAt: Math.max(1, data.turn), lastUpdatedAt: Math.max(1, data.turn), revision: 1, progress: [], revisions: [] });
      const complete = (p: typeof plan) => Boolean(p && p.arcs.length >= 5 && p.endgame && p.arcs.slice(0, 2).every((a) => a.chapters.length === a.toChapter - a.fromChapter + 1));
      if (!complete(plan)) {
        const expanded = await geminiText(`${PLANNER_RULES}\nReturn valid compact JSON only.`,
          `${data.context}\nActual recent events:\n${data.transcript}\nThe draft below is incomplete. Expand it into a coherent complete novel roadmap beginning at chapter ${data.chapter}, with at least 5 arcs through climax and aftermath. Keep the first two arcs to 3 chapters each, with EVERY chapter detailed; later arcs may have chapters: []. Include all arc fields and all chapter fields from the draft. Do not write player decisions as compulsory beats. Keep values terse (one sentence per field, at most 3 beats per chapter) so the full JSON fits. Preserve the draft's established direction and use its same structure.\nDraft: ${JSON.stringify(plan ?? parsed)}`, true);
        const repaired = repairStoryPlan(parseLooseJson(expanded));
        if (repaired) plan = { ...repaired, createdAt: Math.max(1, data.turn), lastUpdatedAt: Math.max(1, data.turn), revision: 1, progress: [], revisions: [] };
      }
      if (!plan || !complete(plan)) return { plan: null, error: 'The story plan was incomplete. Try again.' };
      return { plan, error: null };
    } catch {
      return { plan: null, error: 'The story planner is unavailable right now. Your story can still continue.' };
    }
  });