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
