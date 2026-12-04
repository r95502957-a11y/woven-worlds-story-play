// Persistent, GM-only novel roadmap. Pure/browser-safe policy; plans are possibilities, not facts.
export type PlannedChapter = {
  id: string; number: number; title: string; purpose: string;
  beats: string[]; setup: string[]; payoff: string[]; bridges: string[];
};
export type PlannedArc = {
  id: string; title: string; fromChapter: number; toChapter: number;
  goal: string; conflict: string; turningPoint: string; resolution: string;
  alternatives: string[]; chapters: PlannedChapter[];
};
export type StoryPlan = {
  premise: string; endgame: string; themes: string[]; arcs: PlannedArc[];
  progress: string[]; revision: number; createdAt: number; lastUpdatedAt: number;
  revisions: { turn: number; reason: string; affectedArcs: string[] }[];
};
export type PlanPatch = {
  reason?: string; evidence?: string; divergence?: boolean;
  affectedArcs?: string[]; arcs?: unknown; progress?: unknown;
  endgame?: string;
};
const text = (v: unknown) => typeof v === "string" ? v.trim().slice(0, 1200) : "";
const strings = (v: unknown) => Array.isArray(v) ? [...new Set(v.map(text).filter(Boolean))].slice(0, 16) : [];
const record = (v: unknown): Record<string, unknown> => v && typeof v === "object" && !Array.isArray(v) ? v as Record<string, unknown> : {};
const number = (v: unknown, fallback = 1) => typeof v === "number" && Number.isFinite(v) ? Math.max(1, Math.floor(v)) : fallback;

function readArcs(raw: unknown): PlannedArc[] {
  if (!Array.isArray(raw)) return [];
  const ids = new Set<string>();
  return raw.slice(0, 20).flatMap((item, i) => {
    const r = record(item); const title = text(r['title']);
    if (!title) return [];
    const id = text(r['id']) || `A${i + 1}`;
    if (ids.has(id)) return [];
    ids.add(id);
    const fromChapter = number(r['fromChapter']); const toChapter = Math.max(fromChapter, number(r['toChapter'], fromChapter));
    const seen = new Set<number>();
    const chapters = (Array.isArray(r['chapters']) ? r['chapters'] : []).slice(0, 24).flatMap((item, j) => {
      const c = record(item); const n = number(c['number'], fromChapter + j);
      if (n < fromChapter || n > toChapter || seen.has(n) || !text(c['title'])) return [];
      seen.add(n);
      return [{ id: text(c['id']) || `${id}C${n}`, number: n, title: text(c['title']), purpose: text(c['purpose']),
        beats: strings(c['beats']), setup: strings(c['setup']), payoff: strings(c['payoff']), bridges: strings(c['bridges']) }];
    }).sort((a, b) => a.number - b.number);
    return [{ id, title, fromChapter, toChapter, goal: text(r['goal']), conflict: text(r['conflict']),
      turningPoint: text(r['turningPoint']), resolution: text(r['resolution']), alternatives: strings(r['alternatives']), chapters }];
  }).sort((a, b) => a.fromChapter - b.fromChapter);
}

export function repairStoryPlan(raw: unknown): StoryPlan | undefined {
  const r = record(raw); const arcs = readArcs(r['arcs']);
  if (!arcs.length) return undefined;
  return { premise: text(r['premise']), endgame: text(r['endgame']), themes: strings(r['themes']), arcs,
    progress: strings(r['progress']), revision: number(r['revision']), createdAt: number(r['createdAt']), lastUpdatedAt: number(r['lastUpdatedAt']),
    revisions: (Array.isArray(r['revisions']) ? r['revisions'] : []).slice(-20).flatMap((v) => {
      const x = record(v); return text(x['reason']) ? [{ turn: number(x['turn']), reason: text(x['reason']), affectedArcs: strings(x['affectedArcs']) }] : [];
    }) };
}

/** Routine play cannot rewrite the roadmap. Only an evidenced divergence may replace affected unfinished arcs. */
export function mergeStoryPlan(prev: StoryPlan | undefined, patch: PlanPatch | undefined, context: {
  turn: number; completedChapters: number; chapterComplete: boolean; transcript: string; playerText: string;
}): StoryPlan | undefined {
  if (!prev || !patch) return prev;
  const evidence = text(patch.evidence);
  const witnessed = evidence.length >= 12 && context.transcript.includes(evidence);
  const divergence = patch.divergence === true && witnessed && Boolean(context.playerText.trim()) && Boolean(text(patch.reason));
  const candidates = readArcs(patch.arcs);
  const affected = new Set(strings(patch.affectedArcs));
  const changed: string[] = [];
  let arcs = prev.arcs.map((arc) => {
    const replacement = candidates.find((a) => a.id === arc.id);
    if (!replacement || arc.toChapter <= context.completedChapters) return arc;
    if (!divergence || !affected.has(arc.id)) {
      if (!context.chapterComplete) return arc;
      const additions = replacement.chapters.filter((c) => c.number > context.completedChapters && c.number >= arc.fromChapter && c.number <= arc.toChapter && !arc.chapters.some((old) => old.number === c.number));
      if (!additions.length) return arc;
      changed.push(arc.id);
      return { ...arc, chapters: [...arc.chapters, ...additions].sort((a, b) => a.number - b.number) };
    }
    // The past remains immutable, even when a future half of an active arc is rerouted.
    const past = arc.chapters.filter((c) => c.number <= context.completedChapters);
    const next = { ...replacement, fromChapter: arc.fromChapter, toChapter: arc.toChapter,
      chapters: [...past, ...replacement.chapters.filter((c) => c.number > context.completedChapters && c.number >= arc.fromChapter && c.number <= arc.toChapter)] };
    if (JSON.stringify(next) === JSON.stringify(arc)) return arc;
    changed.push(arc.id); return next;
  });
  // Chapter boundaries may extend the horizon, but never quietly rewrite existing arcs.
  if (context.chapterComplete || divergence) {
    let end = Math.max(context.completedChapters, ...arcs.map((a) => a.toChapter));
    for (const candidate of candidates) {
      if (arcs.some((a) => a.id === candidate.id) || candidate.fromChapter <= end) continue;
      arcs = [...arcs, candidate]; end = candidate.toChapter; changed.push(candidate.id);
    }
  }
  const additions = strings(patch.progress).filter((p) => !prev.progress.includes(p));
  const progress = witnessed && additions.length ? [...prev.progress, ...additions].slice(-16) : prev.progress;
  if (!changed.length && progress === prev.progress) return prev;
  return { ...prev, arcs, progress, lastUpdatedAt: context.turn,
    endgame: divergence && changed.includes(prev.arcs.at(-1)?.id ?? '') ? text(patch.endgame) || prev.endgame : prev.endgame,
    revision: prev.revision + (changed.length ? 1 : 0),
    revisions: changed.length ? [...prev.revisions, { turn: context.turn, reason: text(patch.reason) || "Extended chapter horizon", affectedArcs: changed }].slice(-20) : prev.revisions };
}

/** Old rewind points without a trustworthy planner snapshot must replan, never carry discarded intentions forward. */
export function restoreStoryPlan(s: import('./rp').Story, plan: StoryPlan | undefined): import('./rp').Story {
  const { storyPlan: _future, ...rest } = s;
  return plan ? { ...rest, storyPlan: plan } : rest;
}

export const PLANNER_RULES = `ADAPTIVE NOVEL PLANNER — GM ONLY
- Build a coherent whole-story trajectory: opening, escalating arcs, reversals, midpoint, crisis, climax and aftermath. Detail nearby chapters; outline distant arcs through the endgame. Long campaigns retain long-range ambitions without pretending every future player choice is known.
- Planned beats are CONDITIONAL intentions, never established facts, guaranteed victories/deaths, or knowledge available to characters. Facts, player settings, canon rules, fixed vault truths/payoff timing and actual consequences always outrank this plan.
- Sustain direction across ordinary turns and small detours. Advance a chapter only at an earned narrative stopping point, not once per message. Do not rewrite the whole novel every turn.
- Guide through motivated NPC invitations, independent antagonist plans, causal obstacles, discoveries, opportunities and alternative routes. Vary these naturally; no repeated bait, forced coincidence, arbitrary nerf or making every road lead to the same compulsory outcome.
- NEVER choose the player's actions, dialogue, thoughts, emotions or acceptance. Refusal is valid. A meaningful departure can create a genuinely different arc/endgame; never erase consequences or drag the player back by force.
- Before revising, check if an alternate plausible route preserves the arc's underlying conflict. If established player choices make that direction impossible or unwanted, revise ONLY affected unfinished chapters/arcs, with the concrete causal reason. Preserve completed history and unaffected arcs.
- Use chapter purposes, escalating stakes, distinct scene types, relationship development, earned foreshadowing and payoffs for novel-level pacing. Never expose roadmap titles, secret outcomes, future twists or this planning process in narration.`;

export function storyPlanForGm(plan: StoryPlan | undefined, completedChapters: number): string {
  if (!plan) return `${PLANNER_RULES}\nNo stored roadmap yet: sustain the established direction, avoid premature closure, and treat all future beats as provisional.`;
  const current = completedChapters + 1;
  const active = plan.arcs.find((a) => a.fromChapter <= current && a.toChapter >= current);
  const near = plan.arcs.filter((a) => a.toChapter >= current).slice(0, 3);
  return `${PLANNER_RULES}\n=== PRIVATE NOVEL ROADMAP v${plan.revision} ===
Premise: ${plan.premise}\nThemes: ${plan.themes.join('; ')}\nConditional endgame: ${plan.endgame}
Current chapter: ${current}; active arc: ${active?.id ?? 'next arc'}
Near arcs and chapter plans: ${JSON.stringify(near)}
Long-range arc spine: ${JSON.stringify(plan.arcs.filter((a) => a.toChapter >= current).map(({ id, title, fromChapter, toChapter, goal, turningPoint, resolution }) => ({ id, title, fromChapter, toChapter, goal, turningPoint, resolution })))}
Actual progress (not future facts): ${plan.progress.join('; ')}
Latest revisions: ${JSON.stringify(plan.revisions.slice(-3))}`;
}