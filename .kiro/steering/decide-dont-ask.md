---
inclusion: always
---

# Decide, don't ask

The owner wants the work done, not a questionnaire. When writing or reviewing a spec, do not ask clarifying questions about edge cases, pixel values, timings or wording. Decide with these defaults, write the decision into the requirement, and move on:

- **Content always shows.** If an animation, a font or a measurement fails, show the content anyway. With reduced motion, skip animations.
- **Never lose what the person was doing.** Typed text, an open chat and a half-made choice survive rotation, resizing and redraws.
- **Buttons live inside their popup or card,** full width at the bottom and sticky, so they are always in reach. Nothing floats on its own. A button that isn't needed isn't rendered.
- **One popup at a time,** centred or beside what it talks about, recentred on rotation and resize, never scrolling sideways.
- **Cut-off text ends in an ellipsis,** never silently.
- **Phone features are tucked behind a tap, never removed.** Everything on desktop exists on a phone.
- **Keep requirements to what a person would notice.** No requirements about easing curves or exact pixels unless they change what someone sees.

Ask only when a choice would change what the product does for the owner (what data moves, what gets deleted, what costs money). Everything else, decide.
