# Build Process & Engineering Roadmap — The Museum of Almost Me

This document tracks the phased build roadmap, completed milestones, and post-deploy verification checklist for **The Museum of Almost Me**. For the project overview, architecture, and setup guide, see [README.md](./README.md).

---

## Project Task Checklist

### Completed Foundation
- [x] Initialized React + Vite project and Amplify Gen 2 scaffold (`amplify/backend.ts`, `amplify/package.json`, `amplify/tsconfig.json`).
- [x] Built all 6 frontend screens (`LandingScreen`, `StoryScreen`, `GenerationScreen`, `GalleryScreen`, `DetailScreen`, `PossibilitiesScreen`) with state-based navigation in `src/App.jsx`.
- [x] Built interactive Three.js landing scene (`MuseumScene`, `FloatingParticles`, `Lighting`).
- [x] Created screen and `sceneTheme` background assets (`01-landing.webp`–`06-possibilities.webp` and 8 `05-*.webp` persona backdrops).

### Phase 1 — Local Background Assets & Cleanup
- [x] Remove empty 0-byte `aws` file in repo root and unused Vite starter boilerplate.
- [x] Copy and optimize all backgrounds into `public/backgrounds/` (`1920x1080` WebP).
- [x] Replace all external Unsplash URLs and `/images/FilmMaker.png` references across `src/` with local `/backgrounds/` paths.

### Phase 2 — AWS Amplify Gen 2 & Amazon Bedrock Backend
- [x] Install `@aws-sdk/client-bedrock-runtime`.
- [x] Configure Cognito authentication in `amplify/auth/resource.ts` (email login + `preferred_username`, `nickname`, and optional `gender` attributes).
- [x] Configure S3 storage bucket (`museumMedia`) in `amplify/storage/resource.ts`.
- [x] Create `generate-museum` Lambda (`amplify/functions/generate-museum/`) using Bedrock `ConverseCommand` with AI-assigned `sceneTheme`.
- [x] Create `chat-alternate-self` Lambda (`amplify/functions/chat-alternate-self/`) for in-character conversations grounded in the chosen alternate life.
- [x] Define DynamoDB models (`Museum`, `AlternateLife`, `ChatMessage`, `SavedAction` with owner-locked auth) and custom queries (`generateMuseum`, `chatAlternateSelf`) in `amplify/data/resource.ts`.
- [x] Wire all resources and `bedrock:InvokeModel` IAM permissions in `amplify/backend.ts`.
- [x] Generate `amplify_outputs.json` via `npx ampx sandbox`.

### Phase 3 — Frontend AI Integration & Persistence
- [x] Configure `Amplify.configure(outputs)` in `src/main.jsx`.
- [x] Integrate Cognito sign-up, email verification, sign-in, sign-out, custom username/preferred-name attributes, and saved museum loading (`aws-amplify/auth`).
- [x] Create `src/services/museumApi.js` wrapping Amplify Data queries/mutations and S3 Storage (`museumMedia`) with `src/data/alternateLives.js` fallback.
- [x] Pass user `story` and generated `museumData` through `App.jsx` state across all screens.
- [x] Replace the mock timer in `GenerationScreen.jsx` with live `generateMuseum` calls (with loading, error, retry, and sample fallback states).
- [x] Connect `GalleryScreen.jsx` (dynamic 3 paths, My Letters, Butterfly Effect) and `PossibilitiesScreen.jsx` (dynamic action steps + `SavedAction` CRUD).
- [x] Replace hardcoded chat reply in `DetailScreen.jsx` with live `chatAlternateSelf` conversation history (`ChatMessage`), dynamic `sceneTheme` backdrops, unified Letter/Chat/Goals panel sizing, personalized cursive letters, and `museumMedia` photo uploads (`uploadData` / `getUrl`).

### Phase 4 — Deployment & Smoke Verification
- [x] Add root `amplify.yml` and harden `.gitignore` for Amplify Gen 2 CI/CD.
- [x] Run `npm run lint` and `npm run build` with zero warnings and zero errors.
- [ ] Push to GitHub, connect to AWS Amplify Hosting, and verify live deployment + Bedrock access in `ap-southeast-2`.

#### Manual Smoke-Test Steps (Post-Deploy)
1. **Auth Gate & Sign-Up Flow:** Open the deployed app, confirm unauthenticated users stay on `LandingScreen` (and `?museumId=` links prompt login), then test signing up with username, preferred name, `Female`/`Male` gender, email, and verification code (`AuthModal`), signing in, and signing out.
2. **Live Museum Generation:** Submit a custom dream on `StoryScreen`, confirm `GenerationScreen` invokes `generateMuseum` (Bedrock `apac.amazon.nova-pro-v1:0`) and saves `Museum` + 3 `AlternateLife` records in DynamoDB.
3. **Gallery, Letters & Butterfly Effect:** Verify all 3 generated paths, personalized letters, and the 3-step `Butterfly Effect` cascade render dynamically in `GalleryScreen`.
4. **Alternate-Self Chat, `sceneTheme` & S3 Upload:** Open `DetailScreen`, verify each persona loads its matching `05-*.webp` scene, verify Letter/Chat/Goals share the same panel height, send a message in **Chat** to verify `chatAlternateSelf` + `ChatMessage` persistence, and upload an artifact image via **Add Artifact** to confirm `museumMedia` S3 `uploadData` / `getUrl`.
5. **Saved Next Steps & Returning Curator:** On `PossibilitiesScreen`, save a suggested action, add a custom step, toggle completion, delete a step, then return to `StoryScreen` and reopen a past exhibition from **Your Past Exhibitions**.
