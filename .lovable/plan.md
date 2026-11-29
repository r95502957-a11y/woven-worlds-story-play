# Fix: characters react with "first-time shock" to things they already saw

## Problem
When the player shows something (e.g. a power suit), the story notes it as a general fact, but nothing records **who witnessed it and how they reacted**. Facts are capped and can be pruned, and the narrator gets no rule saying "repeat exposures must feel familiar". So later, the AI defaults to a dramatic fresh reaction.

## Fix (purely additive — nothing existing is removed or rewritten)

1. **Witness memory ("Familiarity ledger")**
   A new permanent record on each story: for every notable thing the player showed or revealed (suit, power, secret, transformation, item), it stores what it is, who saw it, when it was first seen, how many times, and how people reacted. Entries are never deleted or forgotten — only updated (new witnesses added, count raised).

2. **Captured automatically after each reply**
   The existing memory pass after each reply also lists any ability/item/reveal shown in that reply and which characters were present. No extra slowdown for narration.

3. **Narrator rule every turn**
   The narrator receives a "ALREADY WITNESSED" block plus a firm rule:
   - Characters who already saw something react with familiarity (recognition, comments, adjusted tactics, evolving opinions) — never first-time shock.
   - Only characters who genuinely never saw it may be surprised.
   - Past established memory outranks making the present scene dramatic.

4. **Undo/branch safe**
   The record is saved with the existing per-reply snapshots, so rewinding or branching restores it correctly. Old saves load fine (empty record) and the save-repair system handles it.

## Technical details
- New pure module `src/lib/familiarity.ts`: types, `mergeFamiliarity`, `repairFamiliarity`, `familiarityForGm` (selects entries relevant to current nearby cast + latest message, capped for prompt size).
- `Story.familiarity?` optional field in `rp.ts`; repair hook in `repair.ts`.
- `rp.functions.ts`: add optional `familiarity` array to the continuity JSON schema; merge in `updateLedger`.
- `prompts.ts`: append the block + rule (additive section).
- `timeline.ts`: add optional `familiarity` to `Snap`/`snapOf`/`rewindTo`.
- New test `src/test/familiarity.test.ts`: repeat witness keeps first-seen, adds witnesses, never drops entries; rewind restores; GM block marks prior witnesses as familiar.
- All AI calls stay on `gemini.server.ts`; storage stays in localStorage.
