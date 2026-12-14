# The Museum of Almost Me

**The Museum of Almost Me** is a 6-stage AI-powered interactive virtual museum that lets visitors explore the alternate lives they could have lived. Starting from a personal dream, crossroads, or "what-if" moment, the experience guides users through an atmospheric portal into three curated alternate life paths, complete with memory exhibits, letters, an interactive alternate-self conversation, butterfly-effect reflections, and actionable next steps in the present.

---

## Tech Stack

- **Frontend:** React 19, Vite, Custom CSS
- **3D Graphics:** Three.js (`three`, `@react-three/fiber`, `@react-three/drei`)
- **Backend & Infrastructure:** AWS Amplify Gen 2 (`@aws-amplify/backend`, `aws-amplify`), AWS CDK
- **AI & Cloud Services (Planned):** Amazon Bedrock (`@aws-sdk/client-bedrock-runtime`), Amazon DynamoDB, Amazon S3, Amazon Cognito, AWS Lambda, AWS Amplify Hosting

---

## 6-Stage Experience Flow

1. **Landing (`LandingScreen`):** Atmospheric glass museum hero with a transparent Three.js particle scene and journey entry.
2. **Dream Input (`StoryScreen`):** Journal prompt (up to 200 characters) with common dream suggestions and a 3-step progress indicator.
3. **Loading / Generation (`GenerationScreen`):** Animated portal transition while alternate lives and exhibits are prepared.
4. **3-Path Selector (`GalleryScreen`):** Hall of arches presenting 3 alternate life paths, plus **My Letters**, **Butterfly Effect**, and **My Possibilities** tabs.
5. **Exhibit Detail & Alternate-Self Chat (`DetailScreen`):** Full-screen exhibit showcase with bio, 4 key memories, and a **Letter / Chat / Goals** reflection panel.
6. **Present Possibilities (`PossibilitiesScreen`):** Actionable real-world starting steps to bring parts of the dream into the present.

---

## Quick Commands

```bash
# Install dependencies
npm install

# Start the local Vite development server
npm run dev

# Start the AWS Amplify Gen 2 local sandbox (generates amplify_outputs.json)
npx ampx sandbox

# Build for production
npm run build
```

---

## Project Task Checklist

### Completed Foundation
- [x] Initialized React + Vite project and Amplify Gen 2 scaffold (`amplify/backend.ts`, `amplify/package.json`, `amplify/tsconfig.json`).
- [x] Built all 6 frontend screens (`LandingScreen`, `StoryScreen`, `GenerationScreen`, `GalleryScreen`, `DetailScreen`, `PossibilitiesScreen`) with state-based navigation in `src/App.jsx`.
- [x] Built interactive Three.js landing scene (`MuseumScene`, `MuseumArchitecture`, `InfinitySymbol`, `FloatingParticles`, `Lighting`).
- [x] Created 6 screen background assets (`BG 1.png` – `BG 6.png` / `BG 1.jpg` – `BG 6.jpg`).

### Phase 1 — Local Background Assets & Cleanup
- [x] Remove empty 0-byte `aws` file in repo root.
- [x] Copy and optimize `BG 1` through `BG 6` from `Downloads\BG` into `public/backgrounds/` (`01-landing.webp` through `06-possibilities.webp`).
- [x] Replace all external Unsplash URLs and `/images/FilmMaker.png` references across `src/` with local `/backgrounds/` paths.

### Phase 2 — AWS Amplify Gen 2 & Amazon Bedrock Backend
- [x] Install `@aws-sdk/client-bedrock-runtime`.
- [x] Configure Cognito authentication in `amplify/auth/resource.ts` (email login + guest access).
- [x] Configure S3 storage bucket (`museumMedia`) in `amplify/storage/resource.ts`.
- [x] Create `generate-museum` Lambda (`amplify/functions/generate-museum/`) using Bedrock `ConverseCommand` to return 3 alternate lives, 4 memory exhibits per life, letters, butterfly effect nodes, and actionable possibilities.
- [x] Create `chat-alternate-self` Lambda (`amplify/functions/chat-alternate-self/`) for in-character conversations grounded in the chosen alternate life.
- [x] Define DynamoDB models (`Museum`, `AlternateLife`, `ChatMessage`, `SavedAction`) and custom queries (`generateMuseum`, `chatAlternateSelf`) in `amplify/data/resource.ts`.
- [x] Wire all resources and `bedrock:InvokeModel` IAM permissions in `amplify/backend.ts`.
- [x] Generate `amplify_outputs.json` via `npx ampx sandbox`.

### Phase 3 — Frontend AI Integration & Persistence
- [ ] Configure `Amplify.configure(outputs)` in `src/main.jsx`.
- [ ] Create `src/services/museumApi.js` wrapping Amplify Data queries/mutations with `src/data/alternateLives.js` fallback.
- [ ] Pass user `story` and generated `museumData` through `App.jsx` state across all screens.
- [ ] Replace the 3.7s mock timer in `GenerationScreen.jsx` with live `generateMuseum` calls.
- [ ] Connect `GalleryScreen.jsx` (dynamic 3 paths, My Letters, Butterfly Effect) and `PossibilitiesScreen.jsx` (dynamic action steps + saved museums).
- [ ] Replace hardcoded chat reply in `DetailScreen.jsx` with live `chatAlternateSelf` conversation history.

### Phase 4 — 3D Exhibit Room & Deployment
- [ ] Build `src/components/3d/ExhibitRoomScene.jsx` with 4 interactive memory pedestals per alternate life and integrate a 3D Gallery / Reading View toggle into `DetailScreen.jsx`.
- [ ] Run `npm run build` and verify zero build or lint errors.
- [ ] Deploy via AWS Amplify Hosting and confirm Amazon Bedrock model access in the target region.

---

## Troubleshooting

- Encountering a Windows `EPERM` / `[FailedToBundleAsset]` lock error inside `.amplify\artifacts\cdk.out` when running `npx.cmd ampx sandbox`? See [TROUBLESHOOTING.md](./TROUBLESHOOTING.md).
