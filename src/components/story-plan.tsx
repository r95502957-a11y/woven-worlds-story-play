import { useState } from 'react';
import { Eye, EyeOff, Loader2, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import type { Story } from '@/lib/rp';

export function StoryPlanView({ story, preparing, error, onRetry }: { story: Story; preparing: boolean; error: string; onRetry: () => void }) {
  const [spoilers, setSpoilers] = useState(false);
  const plan = story.storyPlan;
  const chapter = story.chapters.length + 1;
  const active = plan?.arcs.find((a) => a.fromChapter <= chapter && a.toChapter >= chapter);
  if (!plan) return <div className="space-y-3 py-3 text-sm">
    <p className="text-muted-foreground">{preparing ? 'Planning future arcs…' : error || 'No story plan yet.'}</p>
    <Button variant="secondary" onClick={onRetry} disabled={preparing}><span>{preparing ? <Loader2 className="size-4 animate-spin" /> : <RefreshCw className="size-4" />}</span> {preparing ? 'Planning…' : 'Prepare plan'}</Button>
  </div>;
  return <div className="space-y-5 text-sm">
    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-3">
      <p className="text-muted-foreground">Chapter {chapter} · Plan v{plan.revision} · {plan.arcs.length} arcs</p>
      <Button variant="secondary" size="sm" onClick={() => setSpoilers(!spoilers)}>{spoilers ? <EyeOff /> : <Eye />} {spoilers ? 'Hide spoilers' : 'Show spoilers'}</Button>
    </div>
    {!spoilers ? <p className="text-muted-foreground">Future chapters and twists are hidden.</p> : <>
      <div className="space-y-2"><h3 className="font-display text-xl font-bold">{active?.title || 'Future direction'}</h3><p>{plan.premise}</p><p className="text-muted-foreground">Endgame · {plan.endgame}</p></div>
      <ol className="space-y-6">
        {plan.arcs.map((arc) => <li key={arc.id} className="space-y-3 border-l-2 border-accent pl-4">
          <div><p className="text-xs text-accent">Ch. {arc.fromChapter}–{arc.toChapter} · {arc.toChapter < chapter ? 'Completed' : arc.id === active?.id ? 'In progress' : 'Planned'}</p><h4 className="font-display text-lg font-bold">{arc.title}</h4></div>
          <p>{arc.goal}</p><p className="text-muted-foreground">{arc.conflict}</p>
          <details><summary className="cursor-pointer text-primary">Turning point & possible resolution</summary><p className="mt-2">{arc.turningPoint}</p><p className="mt-2">{arc.resolution}</p><ul className="mt-2 list-disc space-y-1 pl-4">{arc.alternatives.map((x) => <li key={x}>{x}</li>)}</ul></details>
          <ol className="space-y-3">{arc.chapters.map((c) => <li key={c.id} className="border-t border-border pt-3"><p className="font-semibold">Ch. {c.number} · {c.title}</p><p className="mt-1 text-muted-foreground">{c.purpose}</p><details className="mt-2"><summary className="cursor-pointer text-primary">Chapter beats</summary><ul className="mt-2 list-disc space-y-1 pl-4">{c.beats.map((b) => <li key={b}>{b}</li>)}</ul>{c.setup.length > 0 && <p className="mt-2">Foreshadowing · {c.setup.join('; ')}</p>}{c.payoff.length > 0 && <p className="mt-2">Payoffs · {c.payoff.join('; ')}</p>}{c.bridges.length > 0 && <p className="mt-2">Other paths · {c.bridges.join('; ')}</p>}</details></li>)}</ol>
        </li>)}
      </ol>
      {plan.progress.length > 0 && <section><h3 className="mb-2 font-semibold">Actual progress</h3><ul className="list-disc space-y-1 pl-4">{plan.progress.map((p) => <li key={p}>{p}</li>)}</ul></section>}
      {plan.revisions.length > 0 && <section><h3 className="mb-2 font-semibold">Plan adaptations</h3><ul className="space-y-2">{plan.revisions.map((r, i) => <li key={`${r.turn}-${i}`}><span className="text-muted-foreground">Turn {r.turn} · </span>{r.reason}</li>)}</ul></section>}
    </>}
  </div>;
}