import { describe, expect, it } from 'vitest';
import { mergeStoryPlan, repairStoryPlan, type StoryPlan, type PlannedArc } from '@/lib/story-planner';
import { emptyStory, exportJson, parseExport } from '@/lib/transfer';
import { repairStory } from '@/lib/repair';
import { rewindTo, withSnap, branchFrom } from '@/lib/timeline';

const arc = (id: string, from: number, to: number): PlannedArc => ({ id, title: `Arc ${id}`, fromChapter: from, toChapter: to, goal: 'Stop the blockade', conflict: 'Council corruption', turningPoint: 'Evidence reaches the council', resolution: 'A conditional truce', alternatives: ['Evacuate civilians instead of joining the guard'], chapters: Array.from({ length: to - from + 1 }, (_, i) => ({ id: `${id}C${from + i}`, number: from + i, title: `Chapter ${from + i}`, purpose: 'Escalate the conflict', beats: ['The council dispatches an envoy'], setup: ['The established seal'], payoff: [], bridges: ['A courier brings news outside the city'] })) });
const plan = (): StoryPlan => ({ premise: 'A city under blockade', endgame: 'A conditional truce', themes: ['Trust'], arcs: [arc('A1', 1, 3), arc('A2', 4, 6)], progress: [], revision: 1, createdAt: 1, lastUpdatedAt: 1, revisions: [] });
const context = { turn: 5, completedChapters: 1, chapterComplete: false, transcript: 'PLAYER: I permanently leave the guard and join the rebels.\nGM: The council brands you an outlaw.', playerText: 'I permanently leave the guard and join the rebels.' };
const divergence = { divergence: true, reason: 'The player changed allegiance to the rebels', evidence: 'I permanently leave the guard and join the rebels.', affectedArcs: ['A1'], arcs: [{ ...arc('A1', 1, 3), title: 'Rebellion', chapters: arc('A1', 1, 3).chapters.map((c) => ({ ...c, beats: ['Rebels offer an alliance'] })) }] };

describe('stable adaptive novel planning', () => {
  it('ordinary turns cannot replace existing arcs or change the endgame', () => {
    const old = plan();
    const next = mergeStoryPlan(old, { ...divergence, divergence: false, endgame: 'Forced defeat' }, context);
    expect(next).toBe(old);
    expect(next?.arcs[0]?.title).toBe('Arc A1');
    expect(next?.revision).toBe(1);
  });
  it('meaningful evidenced player divergence changes only the affected future, not completed chapters or unrelated arcs', () => {
    const old = plan(); const next = mergeStoryPlan(old, divergence, context);
    expect(next?.arcs[0]?.title).toBe('Rebellion');
    expect(next?.arcs[0]?.chapters[0]).toEqual(old.arcs[0]?.chapters[0]);
    expect(next?.arcs[0]?.chapters[1]?.beats).toEqual(['Rebels offer an alliance']);
    expect(next?.arcs[1]).toBe(old.arcs[1]);
    expect(next?.revision).toBe(2);
    expect(next?.revisions[0]?.reason).toBe('The player changed allegiance to the rebels');
  });
  it('unsupported divergence and absent player actions cannot rewrite the plan', () => {
    const old = plan();
    expect(mergeStoryPlan(old, { ...divergence, evidence: 'An event that never happened' }, context)).toBe(old);
    expect(mergeStoryPlan(old, divergence, { ...context, playerText: '' })).toBe(old);
  });
  it('completed arcs remain immutable even when marked affected', () => {
    const old = plan();
    const next = mergeStoryPlan(old, divergence, { ...context, completedChapters: 3 });
    expect(next).toBe(old);
  });
  it('records evidenced progress without rewriting the future at every turn', () => {
    const old = plan();
    const next = mergeStoryPlan(old, { evidence: 'The council brands you an outlaw.', progress: ['The council declared the player an outlaw'] }, context);
    expect(next?.progress).toEqual(['The council declared the player an outlaw']);
    expect(next?.arcs).toEqual(old.arcs);
    expect(next?.revision).toBe(1);
    expect(mergeStoryPlan(next, { evidence: 'The council brands you an outlaw.', progress: ['The council declared the player an outlaw'] }, context)).toBe(next);
  });
  it('chapter boundaries extend the future horizon but cannot rewrite existing chapter beats', () => {
    const old = plan(); const extra = arc('A3', 7, 9);
    const patch = { arcs: [extra, { ...arc('A1', 1, 3), title: 'Unrequested rewrite' }] };
    expect(mergeStoryPlan(old, patch, context)).toBe(old);
    const next = mergeStoryPlan(old, patch, { ...context, chapterComplete: true });
    expect(next?.arcs).toHaveLength(3);
    expect(next?.arcs[0]).toBe(old.arcs[0]);
    expect(next?.arcs[2]?.fromChapter).toBe(7);
  });
  it('details an outlined arc at a chapter transition without replacing its existing spine', () => {
    const old = plan(); old.arcs = old.arcs.map((a) => a.id === 'A2' ? { ...a, chapters: [] } : a);
    const next = mergeStoryPlan(old, { arcs: [arc('A2', 4, 6)] }, { ...context, completedChapters: 3, chapterComplete: true });
    expect(next?.arcs[1]?.chapters).toHaveLength(3);
    expect(next?.arcs[1]?.goal).toBe(old.arcs[1]?.goal);
    expect(next?.arcs[0]).toBe(old.arcs[0]);
  });
  it('adapts the conditional endgame only when the final arc is causally affected', () => {
    const old = plan();
    expect(mergeStoryPlan(old, { ...divergence, endgame: 'Republic' }, context)?.endgame).toBe('A conditional truce');
    const next = mergeStoryPlan(old, { ...divergence, affectedArcs: ['A2'], arcs: [{ ...arc('A2', 4, 6), resolution: 'A republic is possible' }], endgame: 'A republic is possible' }, context);
    expect(next?.endgame).toBe('A republic is possible');
  });
  it('repairs malformed saved plans and preserves plans in export/import', () => {
    expect(repairStoryPlan({ arcs: 'broken' })).toBeUndefined();
    const repaired = repairStoryPlan({ arcs: [null, { title: 'Valid', fromChapter: 4, toChapter: 5, chapters: [null, { title: 'Chapter 4', number: 4 }, { title: 'Duplicate', number: 4 }] }] });
    expect(repaired?.arcs[0]?.chapters).toHaveLength(1);
    const story = { ...emptyStory(), storyPlan: plan() };
    expect(repairStory(story)?.storyPlan).toEqual(story.storyPlan);
    expect(parseExport(exportJson(story))?.storyPlan).toEqual(story.storyPlan);
  });
  it('rewind and branch restore the original plan instead of carrying discarded future revisions', () => {
    const old = plan();
    const snapped = withSnap({ ...emptyStory(), storyPlan: old, messages: [{ id: 'm1', role: 'gm', text: 'Opening' }] }, 'm1');
    const changed = mergeStoryPlan(old, divergence, context);
    if (!changed) throw new Error('Expected revised plan');
    const later = { ...snapped, storyPlan: changed, messages: [...snapped.messages, { id: 'm2', role: 'gm' as const, text: 'Rebel alliance' }] };
    expect(rewindTo(later, 1).storyPlan).toEqual(old);
    expect(branchFrom(later, 1, 'branch', []).storyPlan).toEqual(old);
    expect(later.storyPlan.revision).toBe(2);
  });
  it('rewinding to a legacy snapshot or unsnapped past clears later plans for safe replanning', () => {
    const legacy = withSnap({ ...emptyStory(), messages: [{ id: 'm1', role: 'gm', text: 'Old chapter' }] }, 'm1');
    expect(rewindTo({ ...legacy, storyPlan: plan() }, 1).storyPlan).toBeUndefined();
    expect(rewindTo({ ...legacy, storyPlan: plan() }, 0).storyPlan).toBeUndefined();
  });
});