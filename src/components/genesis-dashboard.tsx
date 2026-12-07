import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import type { Story } from "@/lib/rp";
import type { GenesisState, TimeUnit } from "@/lib/genesis/types";
import { formatWorldClock } from "@/lib/genesis/simulation";
import { createUnfinishedCheckpoint, recoverFromCheckpoint } from "@/lib/genesis/continuity";
import { advanceGenesisByTime } from "@/lib/genesis/director";
import { generateGenesisWorld, generateGenesisNpc } from "@/lib/genesis/genesis.functions";
import { Button } from "@/components/ui/button";

type Section = "world" | "npcs" | "factions" | "storylines" | "simulation" | "mysteries" | "continuity";

export function GenesisDashboard({ story, onChange }: { story: Story; onChange: (s: Story) => void }) {
  const [section, setSection] = useState<Section>("world");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [note, setNote] = useState("");
  const [amount, setAmount] = useState(7);
  const [unit, setUnit] = useState<TimeUnit>("days");
  const [spoilers, setSpoilers] = useState(false);
  const genWorld = useServerFn(generateGenesisWorld);
  const genNpc = useServerFn(generateGenesisNpc);
  const g = story.genesis;
  const save = (genesis: GenesisState) => onChange({ ...story, genesis });

  const run = async (fn: () => Promise<void>) => {
    setBusy(true); setError(""); setNote("");
    try { await fn(); } catch (e) { setError(e instanceof Error && e.message ? `Genesis couldn't finish: ${e.message}` : "Genesis couldn't finish. Tap again."); }
    setBusy(false);
  };

  if (!g || !g.initialized) {
    return (
      <div className="space-y-3 text-sm">
        <p className="text-muted-foreground">Genesis builds a living world behind your story: places, people with their own lives, factions, mysteries and a world clock that keeps running.</p>
        <Button disabled={busy} onClick={() => run(async () => {
          const state = await genWorld({ data: { title: story.title, fandom: story.fandom, premise: story.setup?.premise ?? story.start, canon: story.canon.slice(0, 4000), character: story.character } });
          save(state);
        })}>{busy ? "Building world…" : "Build living world"}</Button>
        {error && <p className="text-destructive">{error}</p>}
      </div>
    );
  }

  const sections: Section[] = ["world", "npcs", "factions", "storylines", "simulation", "mysteries", "continuity"];
  const card = "rounded-xl border border-border p-3";
  return (
    <div className="space-y-3 text-sm">
      <div className="text-xs text-muted-foreground">{g.world.name} · {formatWorldClock(g.clock)}</div>
      <div className="flex gap-2 overflow-x-auto">
        {sections.map((s) => (
          <button key={s} onClick={() => setSection(s)} className={`shrink-0 rounded-full px-3 py-1 text-xs capitalize ${section === s ? "bg-primary text-primary-foreground" : "bg-secondary"}`}>{s}</button>
        ))}
      </div>
      {error && <p className="text-destructive">{error}</p>}
      {note && <p className="text-muted-foreground">{note}</p>}

      {section === "world" && (
        <div className="space-y-2">
          <div className={card}><p>{g.world.summary || "—"}</p><p className="mt-1 text-xs text-muted-foreground">{g.world.genre}</p></div>
          {([["Reality rules", g.world.realityRules], ["Places", g.world.geography], ["Civilizations", g.world.civilizations], ["Conflicts", g.world.conflicts], ["History", g.world.historicalEvents]] as const).map(([k, v]) => v.length > 0 && (
            <div key={k} className={card}><div className="text-xs text-muted-foreground">{k}</div><ul className="list-disc pl-4">{v.map((x) => <li key={x}>{x}</li>)}</ul></div>
          ))}
          {g.world.evolutionLog.length > 0 && <div className={card}><div className="text-xs text-muted-foreground">How the world changed</div>{g.world.evolutionLog.map((e) => <p key={e.id}>{e.change} — because {e.cause}</p>)}</div>}
        </div>
      )}

      {section === "npcs" && (
        <div className="space-y-2">
          <Button size="sm" variant="secondary" disabled={busy} onClick={() => run(async () => {
            const npc = await genNpc({ data: { worldName: g.world.name, genre: g.world.genre, existingNames: g.npcs.map((n) => n.name) } });
            save({ ...g, npcs: [...g.npcs, npc] });
          })}>{busy ? "Creating…" : "Add a new person"}</Button>
          {g.npcs.map((n) => (
            <details key={n.id} className={card}>
              <summary className="cursor-pointer"><b>{n.name}</b> · {n.role}{n.antagonist?.active ? " · rival" : n.ordinary ? " · ordinary" : ""}</summary>
              <div className="mt-2 space-y-1">
                <p>{n.background}</p>
                <p><span className="text-muted-foreground">Now:</span> {n.circumstances} ({n.location})</p>
                {n.goals.length > 0 && <p><span className="text-muted-foreground">Goals:</span> {n.goals.join(", ")}</p>}
                {n.motivations.length > 0 && <p><span className="text-muted-foreground">Driven by:</span> {n.motivations.join(", ")}</p>}
                <p><span className="text-muted-foreground">Feels:</span> {n.psychology.emotionalState} · trust {n.psychology.trust} · ambition {n.psychology.ambition}</p>
                <div className="grid grid-cols-3 gap-1 text-xs">
                  {Object.entries(n.potential).map(([d, v]) => <div key={d} className="rounded bg-secondary p-1 capitalize">{d}<br />{v.current}/{v.potential} {v.trend}</div>)}
                </div>
                {n.experiences.length > 0 && <ul className="list-disc pl-4 text-xs">{n.experiences.map((e) => <li key={e.id}>{e.summary}</li>)}</ul>}
              </div>
            </details>
          ))}
        </div>
      )}

      {section === "factions" && g.factions.map((f) => (
        <div key={f.id} className={card}>
          <b>{f.name}</b> <span className="text-xs text-muted-foreground">{f.kind}</span>
          {f.objectives.length > 0 && <p>Aims: {f.objectives.join(", ")}</p>}
          {f.conflicts.length > 0 && <p>Conflicts: {f.conflicts.join(", ")}</p>}
          {f.currentActivities.length > 0 && <p className="text-xs text-muted-foreground">Latest: {f.currentActivities[f.currentActivities.length - 1]}</p>}
        </div>
      ))}

      {section === "storylines" && g.storylines.map((s) => (
        <div key={s.id} className={card}><b>{s.title}</b> <span className="text-xs text-muted-foreground">{s.kind} · {s.status}{s.playerAware ? "" : " · unknown to you"}</span><p>{s.summary}</p></div>
      ))}

      {section === "simulation" && (
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <input type="number" min={1} value={amount} onChange={(e) => setAmount(Math.max(1, Number(e.target.value) || 1))} className="w-20 rounded-md border border-border bg-background px-2 py-1" aria-label="Amount of time" />
            <select value={unit} onChange={(e) => setUnit(e.target.value as TimeUnit)} className="rounded-md border border-border bg-background px-2 py-1" aria-label="Time unit">
              {(["minutes", "hours", "days", "months", "years"] as TimeUnit[]).map((u) => <option key={u}>{u}</option>)}
            </select>
            <Button size="sm" onClick={() => { const r = advanceGenesisByTime(g, amount, unit); save(r.state); setNote(`World moved ${amount} ${unit}: ${r.generatedEvents.length} new developments.`); }}>Advance world</Button>
          </div>
          <div className={card}><div className="text-xs text-muted-foreground">Recent world events</div>{g.events.slice(-10).reverse().map((e) => <p key={e.id}>{e.title} — {e.summary}</p>)}{g.events.length === 0 && <p>None yet.</p>}</div>
          <div className={card}><div className="text-xs text-muted-foreground">Consequences</div>{g.consequences.slice(-10).map((c) => <p key={c.id}>{c.resolved ? "✓" : "…"} {c.effect} <span className="text-xs text-muted-foreground">({c.category}, from {c.cause})</span></p>)}{g.consequences.length === 0 && <p>None yet.</p>}</div>
          <div className={card}><div className="text-xs text-muted-foreground">What could happen next (not guaranteed)</div>{g.possibilities.map((p) => <p key={p.id}>{p.title} <span className="text-xs text-muted-foreground">({p.likelihood})</span></p>)}</div>
        </div>
      )}

      {section === "mysteries" && (
        <div className="space-y-2">
          <label className="flex items-center gap-2 text-xs"><input type="checkbox" checked={spoilers} onChange={(e) => setSpoilers(e.target.checked)} /> Show hidden truths (spoilers)</label>
          {g.mysteries.map((m) => (
            <div key={m.id} className={card}>
              <b>{m.title}</b> <span className="text-xs text-muted-foreground">{m.status}</span>
              {m.clues.length > 0 && <ul className="list-disc pl-4">{m.clues.map((c) => <li key={c.id}>{c.text}</li>)}</ul>}
              {spoilers && <p className="text-xs text-muted-foreground">Truth: {m.hiddenTruth} · Origin: {m.origin}</p>}
            </div>
          ))}
        </div>
      )}

      {section === "continuity" && (
        <div className="space-y-2">
          <Button size="sm" variant="secondary" onClick={() => { save(createUnfinishedCheckpoint(g, { chapter: story.hud.chapter, activeScene: story.checkpoint || story.hud.location, unresolvedActions: story.hud.threads })); setNote("Unfinished checkpoint saved."); }}>Save checkpoint</Button>
          {g.warnings.length > 0 && <div className={card}><div className="text-xs text-destructive">Contradiction warnings</div>{g.warnings.map((w) => <p key={w.id}>{w.message}</p>)}</div>}
          <div className={card}><div className="text-xs text-muted-foreground">Canon</div><ul className="list-disc pl-4">{g.canonRecords.map((c) => <li key={c}>{c}</li>)}</ul></div>
          <div className={card}><div className="text-xs text-muted-foreground">Checkpoints</div>{g.checkpoints.map((c) => (
            <div key={c.id} className="flex items-center justify-between gap-2"><span>{c.chapter} · {c.completed ? "complete" : "unfinished"}</span><Button size="sm" variant="ghost" onClick={() => { save(recoverFromCheckpoint(g, c.id).state); setNote("Checkpoint restored."); }}>Restore</Button></div>
          ))}{g.checkpoints.length === 0 && <p>None yet.</p>}</div>
          {g.chapterSummaries.map((c) => <div key={c.chapter + c.atSeconds} className={card}><b>{c.chapter}</b><p>{c.events.join("; ")}</p></div>)}
        </div>
      )}
    </div>
  );
}