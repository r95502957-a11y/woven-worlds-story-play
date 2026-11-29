// Permanent witness & familiarity ledger (pure, browser-safe).
// Tracks what notable powers, gear, suits, transformations or reveals have already been shown
// and exactly who witnessed them so characters never reset to "first-time shock".

export type FamiliarityEntry = {
  id: string;
  subject: string;
  summary: string;
  witnesses: string[];
  firstSeenTurn: number;
  lastSeenTurn: number;
  timesShown: number;
  lastReaction: string;
};

export type FamiliarityPatch = {
  subject?: string;
  summary?: string;
  witnesses?: string[];
  reaction?: string;
};

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

const uniqNames = (list: string[], cap = 40) => {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of list) {
    const t = typeof raw === "string" ? raw.trim() : "";
    const k = norm(t);
    if (!t || seen.has(k)) continue;
    seen.add(k);
    out.push(t);
    if (out.length >= cap) break;
  }
  return out;
};

/** Merges newly witnessed powers/items/reveals into the permanent familiarity ledger without ever dropping prior entries. */
export function mergeFamiliarity(
  prev: FamiliarityEntry[] | undefined,
  patches: FamiliarityPatch[] | undefined,
  turn: number,
): FamiliarityEntry[] {
  const list: FamiliarityEntry[] = (prev ?? []).map((e) => ({ ...e, witnesses: [...e.witnesses] }));
  if (!Array.isArray(patches) || patches.length === 0) return list;
  for (const p of patches) {
    const subject = typeof p?.subject === "string" ? p.subject.trim() : "";
    if (!subject) continue;
    const key = norm(subject);
    if (!key) continue;
    const witnesses = Array.isArray(p.witnesses) ? p.witnesses.filter((x): x is string => typeof x === "string") : [];
    const summary = typeof p.summary === "string" ? p.summary.trim() : "";
    const reaction = typeof p.reaction === "string" ? p.reaction.trim() : "";
    const idx = list.findIndex((e) => {
      const ek = norm(e.subject);
      return ek === key || (ek.length >= 4 && key.length >= 4 && (ek.includes(key) || key.includes(ek)));
    });
    if (idx >= 0) {
      const cur = list[idx]!;
      list[idx] = {
        ...cur,
        summary: summary || cur.summary,
        witnesses: uniqNames([...cur.witnesses, ...witnesses]),
        lastSeenTurn: Math.max(cur.lastSeenTurn, turn),
        timesShown: cur.timesShown + 1,
        lastReaction: reaction || cur.lastReaction,
      };
    } else {
      list.push({
        id: `F${list.length + 1}`,
        subject,
        summary,
        witnesses: uniqNames(witnesses),
        firstSeenTurn: turn,
        lastSeenTurn: turn,
        timesShown: 1,
        lastReaction: reaction,
      });
    }
  }
  return list;
}

/** Repairs a saved familiarity array on load; returns undefined if absent or empty/invalid. */
export function repairFamiliarity(raw: unknown): FamiliarityEntry[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const out: FamiliarityEntry[] = [];
  for (const item of raw) {
    if (!item || typeof item !== "object") continue;
    const r = item as Record<string, unknown>;
    const subject = typeof r["subject"] === "string" ? r["subject"].trim() : "";
    if (!subject) continue;
    const witnesses = Array.isArray(r["witnesses"]) ? uniqNames(r["witnesses"].filter((x): x is string => typeof x === "string")) : [];
    out.push({
      id: typeof r["id"] === "string" && r["id"].trim() ? r["id"].trim() : `F${out.length + 1}`,
      subject,
      summary: typeof r["summary"] === "string" ? r["summary"].trim() : "",
      witnesses,
      firstSeenTurn: typeof r["firstSeenTurn"] === "number" && Number.isFinite(r["firstSeenTurn"]) ? Math.max(0, r["firstSeenTurn"]) : 0,
      lastSeenTurn: typeof r["lastSeenTurn"] === "number" && Number.isFinite(r["lastSeenTurn"]) ? Math.max(0, r["lastSeenTurn"]) : 0,
      timesShown: typeof r["timesShown"] === "number" && Number.isFinite(r["timesShown"]) ? Math.max(1, Math.round(r["timesShown"])) : 1,
      lastReaction: typeof r["lastReaction"] === "string" ? r["lastReaction"].trim() : "",
    });
  }
  return out.length ? out : undefined;
}

/** Formats the ALREADY WITNESSED block for the GM prompt, prioritizing entries relevant to nearby characters or the current action. */
export function familiarityForGm(
  entries: FamiliarityEntry[] | undefined,
  nearby: string[],
  latestUserText: string,
): string {
  const list = entries ?? [];
  const nearbyKeys = new Set(nearby.map(norm).filter(Boolean));
  const userKey = norm(latestUserText);
  const scored = list
    .map((e) => {
      const subKey = norm(e.subject);
      const mentioned = Boolean(subKey && userKey && (userKey.includes(subKey) || subKey.split(" ").some((w) => w.length >= 4 && userKey.includes(w))));
      const witnessHere = e.witnesses.some((w) => nearbyKeys.has(norm(w)));
      const score = (mentioned ? 10 : 0) + (witnessHere ? 5 : 0) + Math.min(3, e.timesShown);
      return { e, score };
    })
    .sort((a, b) => b.score - a.score || b.e.lastSeenTurn - a.e.lastSeenTurn)
    .slice(0, 20);

  const lines = scored.map(({ e }) => {
    const who = e.witnesses.length ? e.witnesses.join(", ") : "witnesses present earlier";
    const react = e.lastReaction ? ` | prior reaction: ${e.lastReaction}` : "";
    const desc = e.summary ? ` (${e.summary})` : "";
    return `- ${e.subject}${desc} — seen ${e.timesShown}x (first turn ${e.firstSeenTurn}) by: ${who}${react}`;
  });

  return `=== ALREADY WITNESSED — FAMILIARITY & MEMORY PRIORITY ===
Established past memory ALWAYS overrides making the present scene dramatic with fake surprise.
- Characters listed as witnesses below have ALREADY seen that suit, power, weapon, transformation or reveal. They MUST react with familiarity (recognition, dry comments, adjusted tactics, evolving respect/wariness, building on prior encounters) — NEVER shock, awe or disbelief as if seeing it for the first time.
- Only characters who are genuinely NOT in the witness list may be surprised on first exposure.
${lines.join("\n") || "(none recorded yet — track any notable gear, power or reveal once shown)"}`;
}