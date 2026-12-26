# THE PARTY — upgraded project source

This is the original THE PARTY project with targeted upgrades applied to its existing source files. The current title/menu, 14-chapter story, dialogue, and level content have been left intact.

## Changes applied

- Improved Hollow Host awareness: wider visibility range with more nuanced crouch/flashlight detection.
- Improved sound investigation: the monster can react to quieter nearby movement and sprinting noise.
- Improved lost-player behavior: after losing sight of the player, it searches around the last known position instead of returning immediately to patrol.
- Added local obstacle steering probes and movement collision checks so the monster is less likely to walk directly through walls.
- Added slow drifting dust particles for more environmental depth.
- Slightly tuned fog, environment lighting, and bloom while keeping the existing renderer and post-processing pipeline.

## Important limitations

- No firearm, ammunition, or shooting mechanics are included.
- A separate multi-phase boss-fight sequence has **not** been added in this pass. The existing Hollow Host and chapter progression are preserved rather than inserting an untested encounter that could break the story.
- The project could not be fully built or played through in this environment because dependency installation did not complete. The edited TypeScript files passed a syntax-transpilation check, but this is not equivalent to a full TypeScript build or gameplay QA.
- No new external 3D character assets were added; the existing procedural Hollow Host model remains in use.

## Run locally

Prerequisite: Node.js 20 or newer.

1. Extract this ZIP.
2. Open a terminal in the extracted project folder.
3. Run `npm install`.
4. Run `npm run dev`.
5. Open the local URL printed by Vite (normally `http://localhost:3000`).

To create a production build, run `npm run build`. This requires the dependencies to install successfully first.

No Gemini API key is required by the current game source.
