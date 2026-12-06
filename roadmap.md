# Scene-aware reply pictures
- [x] Add Cinematic intensity with large, faithful scene/character/event pictures and repeat protection.
- [x] Start picture work alongside narration, resolve independently, and use the existing Gemini connection for missing scenes.
- [x] Preserve saves, rewind, legacy visual modes; test policies and verify the live reply flow.
- [ ] Verify actual generated image quality and time-to-image: blocked by the user's Gemini image-model quota of zero; Google billing/image access required.

# Adaptive novel planner
- [x] Add persistent novel-level arc and chapter plans for new and existing stories.
- [x] Feed stable plans to the GM and revise only after chapter transitions or meaningful player divergence.
- [x] Add a spoiler-protected Plan view and preserve save, repair, export, rewind, and branch behavior.
- [x] Test planner rules (96 tests pass); verify real campaign creation, saved plan reload, GM roadmap input, and mobile layout.
- [ ] Verify a complete live divergence-to-revised-plan cycle: Gemini replies stalled and fallback models returned rate limits/timeouts during verification; merge/revision policies are covered by passing tests.

# Genesis Engine
- [ ] Phase 1–3: Shared Genesis world state, World/NPC Genesis, Dynamic Potential, Psychology, and Antagonist Evolution.
- [ ] Phase 4–7: World Simulation (World Clock), Emergent Story, Power Evolution, Mystery, Consequence, Possibility, Continuity & Canon Protection, and Genesis Director.
- [ ] Phase 8: Gemini server functions + additive integration into RP engine (rp.ts, repair.ts, timeline.ts, prompts.ts, rp.functions.ts, story.$storyId.tsx).
- [ ] Phase 9: Genesis Dashboard UI (World, NPCs, Factions, Storylines, Simulation Controls, Mysteries, Continuity).
- [ ] Phase 10: Comprehensive test suite (all 15 required scenarios) and build/live verification.
