# Adaptive novel planner

- Add a persistent story roadmap with a premise/endgame, future arcs, chapter-level beats, turning points, foreshadowing, and clear arc/chapter status.
- Create the roadmap when a new campaign is prepared and automatically backfill it for existing campaigns without blocking play.
- Feed the active arc, current chapter, and future direction into every GM turn. The GM may apply pressure through NPC agendas, opportunities, consequences, discoveries, and plot events, but must never dictate the player's choices.
- Add adaptive revision rules: routine turns only record progress; chapter endings advance the roadmap; only a meaningful player-caused divergence can revise future arcs. Completed history stays immutable and revisions receive a reason.
- Add a spoiler-protected Plan tab to the existing Story panel so the current arc, upcoming chapters, and adaptation history are visible.
- Preserve localStorage saves, exports, repair, rewind/branch snapshots, the Gemini fallback chain, and every existing feature.
- Add focused tests for stable plans, meaningful divergence, chapter progression, player-agency prompting, repair, and rewind restoration; run the relevant suites and verify the live story flow.

## Technical notes

The planner will be a new browser-safe pure module plus a new Gemini server function. Adaptive updates will use the existing continuity pass and merge policy rather than introducing another per-narration AI call.