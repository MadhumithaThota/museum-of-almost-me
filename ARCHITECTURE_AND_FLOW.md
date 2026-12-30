# Architecture & Code Flow Guide — The Museum of Almost Me

This document explains every file, data source, state transition, AWS backend resource, and background/asset mapping in **The Museum of Almost Me**—tracing **where data comes from**, **where each flow goes**, and **where everything is persisted**.

---

## 1. High-Level System Architecture

```mermaid
flowchart LR
    UI["React 19 + Vite SPA (src/)"] -->|"Auth (Cognito User/Identity Pool)"| Auth["Amazon Cognito (amplify/auth/resource.ts)"]
    UI -->|"Artifact Photos (uploadData / getUrl)"| S3["Amazon S3: museumMedia (amplify/storage/resource.ts)"]
    UI -->|"GraphQL Queries & Mutations (userPool)"| AppSync["AWS AppSync (amplify/data/resource.ts)"]

    AppSync -->|"Owner-Scoped Models"| Models["DynamoDB Tables: Museum, AlternateLife, ChatMessage, SavedAction, WhatIfScenario, ButterflyBranch"]
    AppSync -->|"museumGenerationJob"| JobsFn["Lambda: generation-jobs"]
    AppSync -->|"generateMuseum"| MuseumFn["Lambda: generate-museum"]
    AppSync -->|"generateLifeTimeline (mutation, lazy)"| TimelineFn["Lambda: generate-life-timeline"]
    AppSync -->|"chatAlternateSelf / alternateSelfMemoryCollection"| ChatFn["Lambda: chat-alternate-self"]
    AppSync -->|"chatWhatIf"| WhatIfFn["Lambda: chat-what-if"]
    AppSync -->|"generateButterflyBranch"| BranchFn["Lambda: generate-butterfly-branch"]
    AppSync -->|"manageSharedMuseum / getSharedMuseum (Guest+Owner)"| ShareFn["Lambda: shared-museum"]

    JobsFn -->|"Put / Get / Update Job (30d TTL)"| JobsTable["DynamoDB: GenerationJobsTable"]
    JobsFn -->|"StartExecution"| SFN["Step Functions: MuseumGenerationStateMachine"]
    SFN -->|"validate / generate / complete / fail"| PipeFn["Lambda: generation-pipeline"]
    PipeFn -->|"Read / Update Job"| JobsTable
    PipeFn -->|"Invoke"| MuseumFn
    TimelineFn -->|"Cache-first + Lock + Save JSON (IAM)"| AppSync

    ChatFn -->|"Store & Query Vector Memories (ScanIndexForward: false)"| MemTable["DynamoDB: PersonaMemoryTable"]
    ShareFn -->|"Read/Write Sanitized Exhibits"| ShareTable["DynamoDB: SharedMuseumsTable"]
    MuseumFn & TimelineFn & ChatFn & WhatIfFn & BranchFn -->|"Converse / Embed (Pro/Lite Tiering + EMF)"| Bedrock["Amazon Bedrock (Nova Pro/Lite + Titan Embed v2)"]
    MuseumFn & TimelineFn & ChatFn & WhatIfFn & BranchFn -->|"EMF Logs"| CW["CloudWatch Stack-Scoped Dashboard + 2 Alarms"]
```

---

## 2. Application Boot, Routing & Persistence (`src/main.jsx` & `src/App.jsx`)

### 2.1 Startup Sequence
1. **[`src/main.jsx`](src/main.jsx)** loads [`amplify_outputs.json`](amplify_outputs.json), calls `Amplify.configure(outputs)`, imports [`src/index.css`](src/index.css), and mounts `<App />`.
2. **[`src/App.jsx`](src/App.jsx)** manages navigation using React state (`screen`) instead of a client-side router:
   - Valid screens: `'landing'`, `'story'`, `'generation'`, `'gallery'`, `'detail'`, `'possibilities'`, `'butterfly'`, `'timeline'` (plus `'loading'` while auth initializes on non-landing reloads).
3. **Browser Session Recovery (`window.sessionStorage` key `museum_active_session_v1`)**:
   - Saved on every state change of `screen`, `story`, `museumData`, `selectedLifeIndex`, `galleryTab`, `detailTab`, `possibilitiesFrom`, `generationJobId`, `generationJobStory`, and `generationRequestKey`.
   - If the page refreshes while on `'generation'`, `loadPersistedSessionState()` resets `screen` to `'story'` while preserving `generationJobId` and `generationJobStory` so the **Resume** banner appears on `StoryScreen`.
4. **URL Deep-Link (`?museumId=<id>`)**:
   - On boot, `getRequestedMuseumId()` captures `?museumId=...` into `pendingMuseumIdRef`.
   - When opening or finishing a museum, `syncUrlMuseumId(id)` updates the URL with `window.history.replaceState` without reloading.

### 2.2 Login Gating, Auth Sync & Read-Only Public Sharing (`?share=<token>`)
- **Two Access Paths in `App.jsx` (`activeScreen`):**
  1. **Private Museum Routes (Sign-In Required):** Whenever `user.status === 'guest'` without a `?share=` token, `activeScreen` forces `'landing'` regardless of cached `sessionStorage`. All interactive AI & persistence screens require `isAuthenticated === true`.
  2. **Read-Only Shared Exhibition (`?share=<token>`):** If a visitor opens `?share=<token>`, `initSession` calls `fetchSharedMuseum(token)` via AppSync `getSharedMuseum` (`identityPool` guest auth or `userPool`). This opens `'gallery'`, `'detail'` (`Letter` + `Goals` only), `'timeline'`, and `'possibilities'` in strict read-only `isSharedView` mode without triggering `<AuthModal />` and without exposing `ChatMessage`, `PersonaMemoryTable`, `WhatIfScenario`, user email/sub IDs, or private `museums/{entity_id}/*` S3 paths.
- **On Mount (`initSession` in `App.jsx`):**
  1. Calls `loadAuthenticatedUser()` (`getCurrentUser` + `fetchUserAttributes` + local fallback profile in `localStorage` under `museum_user_profile:<email>`).
  2. If unauthenticated: stays on `'landing'`, and opens `<AuthModal />` if a `?museumId=` URL parameter was requested.
  3. If authenticated with a `?museumId=`: calls `loadMuseumById(...)`, restores `story` + `museumData`, and jumps directly to `'gallery'`.
  4. Fetches saved exhibitions via `listUserMuseums()`.
- **Account Switching (`syncAuthSession`):**
  - Compares `prevUserIdRef.current` with the newly signed-in `nextUser.userId`.
  - If the user switched accounts, clears active generation job state, resets `museumData`, clears `?museumId=`, and returns to `'story'`.

---

## 3. End-to-End Stage Walkthrough (Where Every Flow Goes & Picks From)

### Stage 1: Landing & Sign-In (`LandingScreen.jsx`, `AccountBar.jsx`, `AuthModal.jsx`)
- **UI & 3D Scene:**
  - [`LandingScreen.jsx`](src/screens/LandingScreen.jsx) renders [`/backgrounds/01-landing.webp`](public/backgrounds/01-landing.webp) underneath a lazy-loaded Three.js canvas ([`MuseumScene.jsx`](src/components/3d/MuseumScene.jsx) → [`Lighting.jsx`](src/components/3d/Lighting.jsx) + [`FloatingParticles.jsx`](src/components/3d/FloatingParticles.jsx)).
  - Mouse pointer parallax (`CameraDrift`) gently moves the Three.js camera unless `(prefers-reduced-motion: reduce)` is enabled.
- **Sign Up & Profile Perspective ([`AuthModal.jsx`](src/components/AuthModal.jsx)):**
  - Sign-Up collects `email`, `password`, `username` (`preferred_username`), what to be called (`nickname`), and `gender` (`Female` or `Male`, required on registration).
  - Calls `signUpWithProfile()` → saves local mirror in `localStorage` (`museum_user_profile:<email>`) and calls Cognito `signUp` with those attributes.
  - Clicking **Begin Your Journey** runs `beginJourney()` in `App.jsx`: if unauthenticated, sets `pendingBeginRef.current = true` and opens `<AuthModal />`; once confirmed/signed in, navigates straight to `'story'`.

### Stage 2: Dream Input, Recommendations & Language Selection (`StoryScreen.jsx`)
- **Personalized Recommendations ([`src/utils/recommendations.js`](src/utils/recommendations.js)):**
  - `buildPersonalizedRecommendations({ savedMuseums, savedActions, limit: 4 })` ranks dynamic prompt suggestions from the user's past exhibitions and uncompleted `SavedAction` items while preserving classic `dreamPrompts` discovery themes with concise reason badges.
- **Multilingual Selector (`SUPPORTED_LANGUAGES`):**
  - Lets users pick `English (en)`, `Telugu (te)`, `Hindi (hi)`, `Spanish (es)`, or `French (fr)`. The selected language code is persisted on `GenerationJobsTable` and `Museum.language`, and passed into all Bedrock Lambdas (`_shared/languages.ts`) while keeping JSON keys and `sceneTheme` enums strictly English.
- **Where Past Exhibitions Come From:**
  - Populated by `listUserMuseums()` in [`src/services/museumApi.js`](src/services/museumApi.js), which queries `client.models.Museum.list({ authMode: 'userPool' })` and `client.models.AlternateLife.list({ selectionSet: ['id', 'museumId'] })` and renders inside the top-left [`ExhibitionHistoryDrawer.jsx`](src/components/ExhibitionHistoryDrawer.jsx) (opened by the clock button next to `←` on `StoryScreen`) with normalized poetic titles & edition numbers ([`src/utils/museumHistory.js`](src/utils/museumHistory.js)).
  - Clicking **Revisit** triggers `handleOpenSavedMuseum(record)` → `loadMuseumById()` (fetches `Museum`, `AlternateLife`, and `SavedAction` records, resolves any S3 `imagePath` signed URLs via `resolveMemoryUrls()`), sets `?museumId=`, and transitions to `'gallery'`.
- **Starting Generation (`generateMuseum()` in `App.jsx`):**
  - Validates non-empty story (`<= 200` chars UI limit, `<= 600` chars backend limit).
  - Generates a per-request `generationRequestKey` (UUID `idempotencyKey`) if this story does not already match `generationJobStory`, then navigates to `'generation'`.
  - If an active or paused `generationJobId` exists in state, `StoryScreen` shows a **Check its progress** banner to return to `'generation'`.

### Stage 3: Asynchronous Museum Generation (`GenerationScreen.jsx` → Step Functions → Bedrock → AppSync)

```mermaid
sequenceDiagram
    participant UI as GenerationScreen.jsx
    participant API as museumApi.js
    participant Jobs as Lambda: generation-jobs
    participant DDB as DynamoDB: GenerationJobsTable
    participant SFN as Step Functions: MuseumGenerationStateMachine
    participant Pipe as Lambda: generation-pipeline
    participant Mus as Lambda: generate-museum
    participant AppSync as AppSync (Museum + AlternateLife)

    UI->>API: startMuseumGenerationJob(story, gender, idempotencyKey)
    API->>Jobs: query museumGenerationJob(operation: "start")
    Jobs->>DDB: PutCommand (jobId = sha256(userId#idempotencyKey), QUEUED)
    Jobs->>SFN: StartExecution({ jobId, userId })
    Jobs-->>UI: publicJob (QUEUED)

    loop Poll every 5s
        UI->>API: getMuseumGenerationJob(jobId)
        API->>Jobs: query museumGenerationJob(operation: "status")
        Jobs->>DDB: GetCommand({ userId, jobId })
        Jobs-->>UI: status, progressPercentage, currentStage, (resultPayload if COMPLETED)
    end

    SFN->>Pipe: operation: "validate" (progress 5%, IN_PROGRESS)
    SFN->>Pipe: operation: "generate" (progress 18% -> 60%)
    Pipe->>Mus: Invoke({ story, gender, language })
    Mus-->>Pipe: 3 lives + butterflyEffect + possibilities + evaluation
    Pipe->>DDB: Save resultPayload
    SFN->>Pipe: operation: "complete" (status COMPLETED, 100%)

    UI->>API: materializeMuseumGenerationJob(job) -> saveGeneratedMuseum(...)
    API->>AppSync: Museum.list(filter: generationJobId) -> Museum.create -> AlternateLife.create x3
```

1. **Job Creation & Idempotency ([`amplify/functions/generation-jobs/handler.ts`](amplify/functions/generation-jobs/handler.ts)):**
   - Derives `userId` from Cognito `sub` (`event.identity.sub || event.identity.claims.sub`). Every DynamoDB access is partitioned by `userId` so users cannot read or retry another user's jobs.
   - `stableJobId = sha256("${userId}#${idempotencyKey}")`. Duplicate `start` calls with the same key return the existing job idempotently.
   - Starts AWS Step Functions Standard state machine execution named `job.jobId` (or `${job.jobId}-retry-${retryCount}` on retry).
2. **State Machine Stages ([`amplify/backend.ts`](amplify/backend.ts) & [`amplify/functions/generation-pipeline/handler.ts`](amplify/functions/generation-pipeline/handler.ts)):**
   - **`ValidateGenerationRequest` (`validate`, timeout 2 min)**: Checks story length (1–600 chars) and sets `status = 'IN_PROGRESS'`, `progressPercentage = 5`.
   - **`GenerateMuseumContent` (`generate`, timeout 6 min)**: Skips if `job.resultPayload` already exists (preserving completed work on retry!). Otherwise invokes `generate-museum` (passing `story`, `gender`, `language`), validates 3 `alternateLives`, and persists `resultPayload` (`60%`) without pre-generating Life Timelines (timelines are generated lazily on-demand in Stage 5).
   - **`CompleteMuseumGeneration` (`complete`, timeout 2 min)**: Verifies `resultPayload` is stored and marks `status = 'COMPLETED'`, `progressPercentage = 100`.
   - **`MarkGenerationFailed` (`fail`)**: Triggered by Step Functions `addCatch` after up to 3 transient-only retries (`Lambda.ServiceException`, `ThrottlingException`, `States.Timeout`, etc., failing fast on validation/schema errors). `GenerationJobsTable` also configures DynamoDB TTL (`expiresAt`, 30 days) for automatic cleanup.
   - *Important DynamoDB detail:* `buildJobUpdateInput()` omits `ExpressionAttributeNames` whenever no alias tokens (such as `#status`) are present so DynamoDB never throws `ValidationException`.
3. **Museum Synthesis & Quality Evaluation ([`amplify/functions/generate-museum/handler.ts`](amplify/functions/generate-museum/handler.ts) & [`evaluation.ts`](amplify/functions/generate-museum/evaluation.ts)):**
   - Calls Bedrock `ConverseCommand` with `story` and `gender` perspective instructions (adapts voice/pronouns for `Female`/`Male` without steering career domains or `sceneTheme`).
   - `normalizePayload()` enforces 3 alternate lives, 4 memories per life (mapped to the persona's `sceneTheme` room image), 4 milestone goals, 3 Butterfly Effect steps (`THE MOMENT`, `THE RIPPLE`, `THE ECHO`), and 3 actionable possibilities (`icon` + `accent`).
   - Primary museum synthesis, chat replies, primary timelines, and What-If dialogues use `getProModelId()` (`BEDROCK_PRO_MODEL_ID`, default `apac.amazon.nova-pro-v1:0`), while scoring/repair, timeline completion, Butterfly branches, and memory extraction use `getLiteModelId()` (`BEDROCK_LITE_MODEL_ID`, default `apac.amazon.nova-lite-v1:0`). Structured CloudWatch EMF metrics (`_shared/metrics.ts`) log token counts, latency, errors, and estimated spend on every Bedrock call without storing PII.
   - `evaluateAndImprove()` supports `SKIP_EVALUATION=true` in dev/CI and scores all 3 lives together across `personalityConsistency`, `uniqueness`, `narrativeCoherence`, and `originalStoryRelevance`. If any life scores below `EVALUATION_PASS_THRESHOLD` (`70`), it runs at most `EVALUATION_RETRY_LIMIT` (`1`) targeted repair call on low-scoring lives and re-evaluates. Failures degrade gracefully to `{ status: 'UNAVAILABLE', overallScore: null }` while preserving generated lives.
4. **Client Materialization ([`museumApi.js`](src/services/museumApi.js) `saveGeneratedMuseum`):**
   - When `GenerationScreen` polls `COMPLETED`, `materializeMuseumGenerationJob` calls `saveGeneratedMuseum()`.
   - Because `Museum` and `AlternateLife` define field-level authorization on `owner`, AppSync's generated `create*` resolvers reject client-supplied `id` fields (`Unauthorized on [id]`). Therefore `saveGeneratedMuseum`:
     1. Checks for existing records via `Museum.list({ filter: { generationJobId: { eq: generationJobId } } })`.
     2. Calls `Museum.create` **without `id`** (passing `generationJobId`, `story`, `title`, `gender`, `butterflyEffect`, `possibilities`, `evaluation`), letting AppSync assign `Museum.id`.
     3. Deduplicates and creates each `AlternateLife` **without `id`** (keyed by `slug` within `museumId`), saving `sceneTheme`, normalized room `image`, `memories`, `goals`, `personaPrompt`, and pre-generated `timeline` JSON.

---

### Stage 4: Gallery & Collection Views (`GalleryScreen.jsx`)
[`GalleryScreen.jsx`](src/screens/GalleryScreen.jsx) renders over [`/backgrounds/04-gallery-hall.webp`](public/backgrounds/04-gallery-hall.webp) with 4 tabs:
1. **`My Alternate Lives` (`lives`)**:
   - Displays slim architectural frosted plaques along the lower hall floor with a top-right `Curator review` popover (`museumData.evaluation`), linking into each persona's `DetailScreen` room (`openLife`).
2. **`My Letters` (`letters`)**:
   - Anchors the `MY LETTERS` / `"Letters from the lives you almost lived"` heading in the dark upper vault above the 3 arch crowns, and renders 3 slim smoked-espresso cards via `formatPersonalizedLetter(life, user, language)` + `formatLetterPreview(...)` (separate salutation line, word-safe ellipsis truncation, typographic curly quotes `“…”`, `Open letter →`).
3. **`Butterfly Effect` (`butterfly`)**:
   - Renders the 3-step `butterflyEffect` cascade (`THE MOMENT` → `THE RIPPLE` → `THE ECHO`) plus a button launching [`ButterflyScreen.jsx`](src/screens/ButterflyScreen.jsx).
4. **`My Possibilities` (`possibilities`)**:
   - Transitions to [`PossibilitiesScreen.jsx`](src/screens/PossibilitiesScreen.jsx).

---

### Stage 5: Interactive Life Timeline (`LifeTimelineScreen.jsx` & `generate-life-timeline/handler.ts`)
- **Where Data Comes From (Option B Lazy On-Demand):**
  1. Checks if `life.timeline?.events` already has `> 0` events loaded from `AlternateLife.timeline` in DynamoDB (cached in `timelineRequestsRef` / `inFlightTimelineIdsRef` per `life.dbId`).
  2. If missing, `generateAndSaveLifeTimeline()` invokes the authenticated AppSync **mutation** `generateLifeTimeline({ alternateLifeId })` → [`generate-life-timeline/handler.ts`](amplify/functions/generate-life-timeline/handler.ts).
- **Backend Generation, Lock & Persistence:**
  - Verifies ownership of both `AlternateLife` and parent `Museum`, checks cache (`existingTimeline`), and claims a 90s DynamoDB conditional lock (`timelineGeneratingAt`) to prevent duplicate concurrent Bedrock calls.
  - Prompts `BEDROCK_LITE_MODEL_ID` (`apac.amazon.nova-lite-v1:0`) for 10–15 events across `EDUCATION`, `CAREER`, `ACHIEVEMENT`, `CHALLENGE`, `RELATIONSHIP`, `DECISION`, and `PERSONAL_GROWTH`, anchored realistically to the current year.
  - Parses JSON with balanced-brace extraction (`parseBalancedJsonObjects`), normalizes and sorts chronologically, and saves `JSON.stringify(timeline)` + clears `timelineGeneratingAt` back onto `AlternateLife` via IAM-authorized `updateAlternateLife`.
- **Interactive UI:**
  - Scoped strictly to the single opened persona (`initialLifeId`), displaying a single-line summary (`{total} moments · {startYear}–{endYear} ({span} yrs) · {turningPoints} turning points`) + `Curator review` popover, category filter pills (`All`, `Turning Points`, `Education`, `Career`, `Achievements`, `Challenges`, `Relationships`, `Decisions`, `Personal Growth`), jumping to a turning point, connected moments (`relatedEventIds`), opening the linked memory exhibit in `DetailScreen`, starting a decision-anchored conversation in **What-If Mode** (`onStartWhatIf`), or branching into `ButterflyScreen` (`onExploreBranch`).

---

### Stage 6: Alternate-Life Room (`DetailScreen.jsx` & `WhatIfPanel.jsx`)
[`DetailScreen.jsx`](src/screens/DetailScreen.jsx) displays the persona's bio, room backdrop (`resolveLifeBackground(life)`), **Key Memories** grid + **Add Artifact** S3 uploader, and a 5-tab reflection panel:

1. **Key Memories & S3 Artifact Uploads:**
   - **Generated memories (`!memory.imagePath`)**: Rendered with the persona's room asset (`resolveLifeBackground`), varied focal crop classes (`.memory-thumb--focal-0`..`3`), and caption/theme-matched SVG badge (`getMemoryIcon(caption, sceneTheme)`).
   - **User-uploaded artifacts (`memory.imagePath`)**: Uploaded via `uploadExhibitMemory()` using `uploadData` (`aws-amplify/storage`) to `museums/${identityId}/${museumId}/${lifeId}/${timestamp}-${safeName}` (up to 5 MB image), signed with `getUrl({ expiresIn: 3600 })`, and persisted into `AlternateLife.memories` via `AlternateLife.update`. On later visits, `loadMuseumById()` → `resolveMemoryUrls()` refreshes signed URLs.

2. **Tab 1 — `Letter`:**
   - Styled as parchment with cursive typography (`--cursive`: `Dancing Script`) via `formatPersonalizedLetter(life, user)`.

3. **Tab 2 — `Chat` + Semantic Persona Memory (`chat-alternate-self/handler.ts`):**
   - **History persistence:** Loads existing turns from AppSync `ChatMessage.list({ filter: { alternateLifeId: { eq: life.dbId } } })`, ordered chronologically.
   - **Sending a message (`sendAlternateSelfMessage`):**
     1. Saves the user's message to `ChatMessage` (`sender: 'you'`).
     2. Calls AppSync query `chatAlternateSelf` → [`chat-alternate-self/handler.ts`](amplify/functions/chat-alternate-self/handler.ts):
        - **Memory Retrieval:** Embeds the user message via Bedrock Titan Text Embeddings v2 (`amazon.titan-embed-text-v2:0`, 256 dimensions, normalized), queries `PersonaMemoryTable` (`scopeKey = "${userId}#${alternateLifeId}"`), filters by `museumId` and `cosineSimilarity >= 0.7`, ranks top 5 (`similarity * 0.82 + (importance / 5) * 0.18`), updates `lastAccessedAt`, and injects matches into the prompt as quoted context.
        - **In-Character Reply:** Calls Bedrock `ConverseCommand` with the persona profile, `gender` guidance, last 12 normalized turns, and memory context.
        - **Best-Effort Memory Extraction:** Prompts Bedrock (`temperature: 0.1`) to extract `<= 3` durable facts (`importance >= 3`) whose `sourceEvidence` quote exists verbatim in `currentMessage`, deduplicates (`cosineSimilarity >= 0.9`), and stores them in `PersonaMemoryTable` (`memoryKey = "${iso}#${uuid}"`). Extraction errors are caught so chat never fails.
     3. Saves the assistant's reply to `ChatMessage` (`sender: 'other-you'`).

4. **Tab 3 — `What-If` (`WhatIfPanel.jsx` & `chat-what-if/handler.ts`):**
   - **Where Scenarios Live:** AppSync `WhatIfScenario` model (`museumId`, `alternateLifeId`, `originalEventId`, `originalDecision`, `alternativeDecision`, `title`, `assumptions`, `consequences`, `messages`).
   - **Conversation Flow:**
     - Can start fresh, pick a suggestion, or arrive seeded from a `LifeTimelineScreen` event (`initialWhatIfEvent`).
     - If the persona's `timeline` isn't cached yet, `submitMessage` attempts `generateAndSaveLifeTimeline` first (falling back gracefully if unavailable).
     - Calls AppSync query `chatWhatIf` → [`chat-what-if/handler.ts`](amplify/functions/chat-what-if/handler.ts) (`createWhatIfHandler`), which injects the story, persona, canonical timeline, and current scenario assumptions into Bedrock (`ConverseCommand`) and returns strict JSON: `{ reply, alternativeDecision, assumptions, consequences }`.
     - Appends `{ id, from, text, createdAt }` (capped to last 30 turns) and updates `WhatIfScenario` in AppSync.
   - **Controls:** Rename title (`draftTitle` on blur), link to a timeline event (`linkTimelineDecision`), reset messages/assumptions (`resetWhatIfScenario`), delete scenario (`deleteWhatIfScenario`), or explicitly convert the scenario into a Butterfly branch (`onCreateBranch` → `App.jsx` `createWhatIfBranch`).

5. **Tab 4 — `Goals`:**
   - Displays the 4 `life.goals` milestones (`complete` vs aspiration).

6. **Tab 5 — `Memory Collection`:**
   - Queries AppSync `alternateSelfMemoryCollection` (`operation: 'list' | 'delete' | 'clear'`) handled by `manageMemories()` in `chat-alternate-self/handler.ts`, allowing category filtering and forgetting single or all memories in `PersonaMemoryTable`.

---

### Stage 7: Butterfly Effect Branching (`ButterflyScreen.jsx` & `generate-butterfly-branch/handler.ts`)
- **Where Branches Come From:**
  - `listButterflyBranches(museumId, lifeId)` loads saved `ButterflyBranch` records from AppSync.
  - On first entry without saved branches (or when launched from a `LifeTimelineScreen` event), calls `generateBranchTimeline()` → [`generate-butterfly-branch/handler.ts`](amplify/functions/generate-butterfly-branch/handler.ts), which prompts Bedrock for 4 chronological events, each with 2–3 alternative choices containing `{ moment, ripple, echo }` consequences.
  - Clicking a choice calls `generateBranchTimeline()` again to trace the downstream branch and persists it via `saveButterflyBranch()` (`ButterflyBranch.create`, preserving `originalTimeline` on the root branch so **Original timeline** can always be restored, and `deleteButterflyBranch` allows pruning).

---

### Stage 8: Present Possibilities (`PossibilitiesScreen.jsx`)
- **Where Content & Steps Come From:**
  - Displays the `BACK IN THE PRESENT` eyebrow, `"Small ways to carry this part of you forward."` lead copy (or custom `museumData.possibilities.summary`), and 3 possibility cards formatted via `formatPossibilityActions` with consistent timeframe pills (`THIS WEEKEND`, `THIS MONTH`, `ONGOING`), one concrete supporting sentence, and state-aware save buttons (`+ Save step` / `✓ Saved`).
  - Loads, creates, toggles completion (`completed`), and deletes user checklist items in AppSync `SavedAction` via `listSavedActions`, `createSavedAction`, `toggleSavedAction`, and `deleteSavedAction`, plus a `"Start a new story"` action at the bottom.

---

## 4. Background & Key Memory Selection Pipeline (Detailed Flow)

All 14 visual assets live locally under [`public/backgrounds/`](public/backgrounds). Every screen, persona room, and standard memory card resolves deterministically from those 14 `.webp` files, while user-uploaded exhibit keepsakes come from Amazon S3 (`museumMedia`).

```mermaid
flowchart TD
    Story["User Story Input"] -->|"Bedrock Converse"| RawLife["Generated AlternateLife JSON"]
    RawLife -->|"inferSceneTheme()"| Theme["sceneTheme (director / musician / creator / ...)"]
    Theme -->|"SCENE_THEME_MAP[sceneTheme]"| SavedRoom["Saved to DynamoDB: AlternateLife.sceneTheme + .image + .memories[].image"]

    SavedRoom -->|"Load / Revisit in UI"| Norm["normalizeLifeRecord() -> resolveLifeBackground(life)"]
    Norm -->|"DetailScreen backdrop"| RoomBG["DetailScreen backgroundImage"]

    Mem["Each Memory in life.memories"] -->|"Has memory.imagePath?"| S3["Yes: S3 getUrl() 1-hour signed photo (no overlay)"]
    Mem -->|"Generated memory (!imagePath)"| CheckOld{"Missing or in GENERIC_APP_BACKGROUNDS or 05-exhibit-default.webp?"}
    CheckOld -->|"Yes"| UseRoom["Replace src with detailBackground (resolveLifeBackground(life))"]
    CheckOld -->|"No"| KeepImg["Use stored /backgrounds/05-*.webp"]
    UseRoom & KeepImg -->|"Render in DetailScreen"| Card["Apply .memory-thumb--focal-0..3 crop + getMemoryIcon() badge"]
```

---

### 4.1 Screen Backdrop Selection (`src/App.css`)

Fixed screens pick their static `.webp` backdrop directly in CSS (layered with soft scrims/vignettes): `LifeTimelineScreen` uses static `/backgrounds/07-life-timeline.webp` with a dark frosted contrast scrim (and a compact room thumbnail badge in the header via `resolveLifeBackground(life)`), `DetailScreen` binds its dynamic `05-*.webp` room backdrop inline, and `ButterflyScreen` intentionally keeps a dark atmospheric radial gradient without photo art:

| Screen Component | Background Source | Assigned Asset / Style | How Selected |
| :--- | :--- | :--- | :--- |
| `LandingScreen` | `.landing-screen__image` | `/backgrounds/01-landing.webp` (Glass museum at night) | Static CSS rule under the Three.js `MuseumScene` canvas |
| `StoryScreen` | `.story-screen` | `/backgrounds/02-story-input.webp` (Desk with vintage camera & hanging photos) | Static CSS backdrop on `<section className="story-screen">` |
| `GenerationScreen` | `.generation-screen` | `/backgrounds/03-generation-portal.webp` (Glowing portal with floating photos) | Static CSS backdrop behind progress bar & status text |
| `GalleryScreen` | `.gallery-screen` | `/backgrounds/04-gallery-hall.webp` (Three arched stone doorways) | Static CSS backdrop with tab-specific contrast scrims |
| `DetailScreen` | `.detail-backdrop` inline `style` | Dynamic `/backgrounds/05-*.webp` per selected persona | Computed dynamically via `resolveLifeBackground(life)` |
| `PossibilitiesScreen` | `.possibilities-screen__image` | `/backgrounds/06-possibilities.webp` (Seated figure over night skyline) | Static CSS backdrop + `.possibilities-screen__veil` gradient |
| `LifeTimelineScreen` | `.life-timeline-backdrop` + `.life-timeline-scrim` | `/backgrounds/07-life-timeline.webp` (Vaulted glass museum hall with glowing golden timeline path + dark contrast scrim) | Static CSS backdrop (`center bottom`, keeping the golden floor path visible) + dark frosted scrim/cards + compact header room preview chip via `resolveLifeBackground(life)`; `@media (prefers-reduced-motion: reduce)` disables transitions/animations |
| `ButterflyScreen` | `.butterfly-screen` | Dark atmospheric radial gradient | Intentionally kept dark-gradient without photo backdrop to preserve branch tree legibility |

---

### 4.2 How Room Backgrounds (`sceneTheme`) Are Picked

Every alternate life room resolves to one of 8 assets in `public/backgrounds/`:

| `sceneTheme` | Target Image | Visual Scene | Matching Professions & Keywords |
| :--- | :--- | :--- | :--- |
| `director` | `/backgrounds/05-director.webp` | Unoccupied rooftop film set with camera, studio lights & clapperboard | `filmmaker`, `film maker`, `film/movie director`, `cinema maker`, `cinema`, `cinematographer`, `screenwriter`, `film editor`, `video producer`, `documentary maker` (`director` + film/cinema/movie/video/documentary context) |
| `musician` | `/backgrounds/05-musician.webp` | Twilight terrace with upright piano, sheet music stand & guitar | `music`, `musical`, `musician`, `singer`, `songwriter`, `songsmith`, `lyricist`, `composer`, `vocalist`, `instrumentalist`, `audio/music/record/sound producer`, `sound architect/designer`, `pianist`, `guitarist`, `violinist`, `cellist`, `drummer`, `rapper`, `dj`, `band`, `bandleader`, `orchestra`, `conductor`, `choir`, `melodist`, `recording artist` |
| `culinary` | `/backgrounds/05-culinary.webp` | Hillside kitchen/cafe table with copper kettle & artisan bread | `chef`, `baker`, `pastry chef`, `restaurateur`, `barista`, `culinary artist`, `vintner`, `winemaker`, `sommelier`, `food writer` |
| `community` | `/backgrounds/05-community.webp` | Stone courtyard veranda with library bookshelves & communal table | `teacher`, `educator`, `mentor`, `social worker`, `counselor`, `civic/nonprofit/community organizer or leader`, `librarian`, `humanitarian` |
| `researcher` | `/backgrounds/05-researcher.webp` | Stone observatory terrace with brass telescope, lantern & notebooks | `researcher`, `scientist`, `astronomer`, `astrophysicist`, `biologist`, `chemist`, `physicist`, `data scientist`, `doctor`, `physician`, `surgeon`, `medical researcher`, `lab engineer`, `historian`, `scholar`, `professor`, `academic`, `archaeologist` |
| `creator` | `/backgrounds/05-creator.webp` | Drafting studio desk with blueprints, notebook & warm desk lamp | `architect`, `visual artist`, `painter`, `illustrator`, `sculptor`, `graphic/product/ux/ui/fashion designer`, `designer`, `software builder`, `indie/startup founder`, `founder`, `entrepreneur`, `writer`, `author`, `novelist`, `poet`, `journalist` |
| `explorer` | `/backgrounds/05-explorer.webp` | Mountain overlook bench with backpack, lantern, map & compass | `explorer`, `traveler`, `traveller`, `mountaineer`, `adventure/field/wildlife photographer`, `wildlife conservationist`, `sailor`, `expedition`, `cartographer`, `trekker`, `backpacker`, `nomadic` |
| `gallery` | `/backgrounds/05-default.webp` | Vaulted hall with framed alternate lives & empty wooden bench | **Default** for out-of-list careers (`cricketer`, `batsman`, `footballer`, `soccer`, `racer`, `motorsport`, `athlete`, `olympian`, `pilot`, `aviator`, `astronaut`, `cosmonaut`, `lawyer`, `attorney`, `barrister`, `judge`, `finance`, `banker`, `trader`, `accountant`, `police`, `officer`, `soldier`, `military`, or general lives) |

#### Step-by-Step Decision Order (Both `inferSceneTheme` & `getLifeBackground` / `resolveLifeBackground`)
Both backend generation ([`amplify/functions/generate-museum/handler.ts`](amplify/functions/generate-museum/handler.ts)) and frontend resolution ([`src/data/alternateLives.js`](src/data/alternateLives.js)) enforce the same anti-blind-trust priority order so both career pivots and legacy saved DynamoDB records resolve cleanly:
0. **Career-Pivot Destination Match (`activePivotText`):** Extracts the destination career after `"Turned"`, `"Became"`, `"Now"`, or `"Switched to"` (e.g., *"The Banker Turned Baker"* → `culinary`, *"Former Pilot, Now Filmmaker"* → `director`) so a former out-of-list profession never blocks the destination room.
1. **Explicit Out-of-List Check (`primaryText`):** Check `title + tagline + subtitle` against `OUT_OF_LIST_CAREER_PATTERN` (`LEGACY_GALLERY_CAREER_PATTERN` on frontend) -> forces `'gallery'` (`/backgrounds/05-default.webp`), overriding any misclassified Bedrock/stored `sceneTheme`.
2. **Primary Domain Match (`primaryText`):** Match word-boundary domain regexes in order (`musician` → `director` → `explorer` → `researcher` → `culinary` → `community` → `creator`). Ensures e.g. legacy *The Songsmith* with stored `sceneTheme: 'gallery'` self-heals to `/backgrounds/05-musician.webp`.
3. **Validated `sceneTheme` Fallback:** If steps 1–2 found no contradiction and `life.sceneTheme` is a valid key in `SCENE_THEME_MAP` (`THEME_BACKGROUNDS`), use it. (Client `resolveLifeBackground(life)` still preserves non-`/backgrounds/` custom URLs first.)
4. **Full Text Check (`bio` / `description`):** Re-check `OUT_OF_LIST_CAREER_PATTERN` against `fullText` (preventing poetic metaphors like `"fresh canvas"` or `"center stage"` in a cricketer's bio from matching `creator`/`musician`), then run domain rules across `fullText`.
5. **Final Fallback:** `'gallery'` (`/backgrounds/05-default.webp`).

Automated tests in [`amplify/functions/generate-museum/sceneTheme.test.ts`](amplify/functions/generate-museum/sceneTheme.test.ts) verify all domains, poetic-metaphor cases, out-of-list careers, and legacy DynamoDB record self-healing.

---

### 4.3 How Key Memory Images, Crops & Badges Are Picked

`DetailScreen` displays 4 **Key Memories** per persona (`life.memories`) plus any user-uploaded artifacts. Each card follows two separate tracks:

#### Track A — AI-Generated Key Memories (`!memory.imagePath`)
1. **Backend Assignment ([`generate-museum/handler.ts`](amplify/functions/generate-museum/handler.ts) `normalizePayload`):**
   - Computes `sceneTheme = inferSceneTheme(life)` **first**, then sets all 4 memories' `image` field to `SCENE_THEME_MAP[sceneTheme]` (matching that persona's room instead of unrelated portal/landing screens).
2. **Legacy Record Upgrade on Load (`src/services/museumApi.js` `resolveMemoryUrls` + `DetailScreen.jsx`):**
   - Older museums saved before this update may still have generic screen backdrops (`GENERIC_APP_BACKGROUNDS`, which includes `01-landing.webp`, `02-story-input.webp`, `03-generation-portal.webp`, `04-gallery-hall.webp`, `06-possibilities.webp`, and `07-life-timeline.webp`) or legacy filenames stored in `memory.image` (`!VALID_ROOM_PATHS.has(memory.image)`).
   - Because `/backgrounds/07-life-timeline.webp` is listed in `GENERIC_APP_BACKGROUNDS` and excluded from `VALID_ROOM_PATHS` and `SCENE_THEME_MAP`, both `resolveMemoryUrls(memories, normalized.backgroundImage)` and `DetailScreen.jsx` replace any screen-only path on generated memory tiles with `detailBackground = resolveLifeBackground(life)`.
3. **Visual Variety Across the 4 Tiles (`DetailScreen.jsx` & `App.css`):**
   - To avoid 4 identical thumbnails from the same room `.webp`, `DetailScreen.jsx` applies positional crop classes `.memory-thumb--focal-0` through `.memory-thumb--focal-3` (`index % 4`):
     - `focal-0`: `object-position: 18% 25%` (upper-left detail crop)
     - `focal-1`: `object-position: 82% 35%; filter: saturate(1.12)` (right highlight crop)
     - `focal-2`: `object-position: 45% 75%; filter: contrast(1.06)` (lower-center detail crop)
     - `focal-3`: `object-position: 65% 20%; filter: brightness(1.05)` (upper-right sky/detail crop)
4. **Caption & Domain Badge Selection (`getMemoryIcon(caption, sceneTheme)` in [`alternateLives.js`](src/data/alternateLives.js) & [`Icon.jsx`](src/components/Icon.jsx)):**
   - Each non-uploaded memory renders a top-left frosted pill (`01`..`04` + icon) selected by matching `memory.caption` first, then `life.sceneTheme`:
     - Caption keywords: `mic` (vocal/sing/stage/concert/gig/audience) → `music` (song/studio/record/melody/album/guitar/piano) → `film` (film/cinema/shoot/camera/set/premiere) → `award` (award/trophy/prize/grammy/oscar) → `compass` (mountain/summit/travel/journey/coast) → `book` (lab/telescope/star/book/research/draft) → `globe` (crowd/community/mentor/table/kitchen/cafe).
     - Theme fallback if no caption keyword matches: `musician → music`, `director → film`, `explorer → compass`, `researcher/creator → book`, `community/culinary → globe`, default → `sparkle`.

#### Track B — User-Uploaded Artifacts (`Boolean(memory.imagePath)`)
1. **Upload Flow (`DetailScreen.jsx` `handlePhotoSelected` → `museumApi.js` `uploadExhibitMemory`):**
   - Validates `file.type.startsWith('image/')` and `file.size <= 5 MB`.
   - Uploads binary via `uploadData` to S3 `museumMedia` under `museums/${identityId}/${museumSegment}/${lifeSegment}/${timestamp}-${safeFileName}` (`amplify/storage/resource.ts` restricts access with `allow.entity('identity')`).
   - Fetches a temporary signed URL via `getUrl({ path: uploaded.path, options: { expiresIn: 3600 } })`.
   - Appends `{ caption, image, imagePath: uploaded.path }` to `life.memories` and saves `persistedMemories` into `AlternateLife.memories` via `AlternateLife.update` (storing `imagePath` so future sessions re-sign cleanly).
2. **Rendering (`DetailScreen.jsx` & `resolveMemoryUrls`):**
   - On revisit, `resolveMemoryUrls()` sees `memory.imagePath` and refreshes its 1-hour S3 `getUrl()` signed URL.
   - Because `isUploaded === true`, `DetailScreen.jsx` renders the user's actual S3 photo cleanly without `.memory-thumb--themed` overlays or icon badges.

---

## 5. AWS Backend Infrastructure & Security (`amplify/`)

| File | Defined Resources & Rules |
| :--- | :--- |
| [`amplify/auth/resource.ts`](amplify/auth/resource.ts) | Cognito email login (`loginWith: { email: true }`) + mutable optional `gender` user attribute (`preferred_username` and `nickname` passed via client `signUp` user attributes). |
| [`amplify/storage/resource.ts`](amplify/storage/resource.ts) | S3 bucket `museumMedia`: `public/*` (authenticated `read`/`write`/`delete`), `museums/{entity_id}/*` (`allow.entity('identity')` `read`/`write`/`delete` — per-identity artifact isolation). |
| [`amplify/data/resource.ts`](amplify/data/resource.ts) | `defaultAuthorizationMode: 'userPool'`. 6 owner-authorized models (`Museum` with optional `language`, `AlternateLife`, `ChatMessage`, `SavedAction`, `ButterflyBranch`, `WhatIfScenario`) preventing ownership reassignment on `owner`. Exposes 9 queries (`generateMuseum`, `chatAlternateSelf`, `alternateSelfMemoryCollection`, `generateButterflyBranch`, `generateLifeTimeline`, `chatWhatIf`, `museumGenerationJob`, `manageSharedMuseum` for authenticated users, plus `getSharedMuseum` for `guest` + `authenticated`). |
| [`amplify/backend.ts`](amplify/backend.ts) | Attaches scoped Bedrock IAM permissions to AI Lambdas; provisions `GenerationJobsTable` (30d `expiresAt` TTL), `PersonaMemoryTable`, `SharedMuseumsTable` (`token` PK + `byUserId` GSI), S3 7-day incomplete multipart abort rule, Step Functions `Map` (`maxConcurrency: 2`, transient-only retries), `GenerationStateMachineLogs` (2-week retention), and stack-scoped CloudWatch Observability Dashboard + 2 low-noise Alarms (`GenerationWorkflowFailuresAlarm`, `BedrockErrorsAlarm`) with CDK auto-generated physical names to avoid sandbox collisions. |

---

## 6. Complete Source & Backend File Inventory

- **Frontend Core & Utilities:** [`src/main.jsx`](src/main.jsx), [`src/App.jsx`](src/App.jsx), [`src/App.css`](src/App.css), [`src/index.css`](src/index.css), [`src/data/alternateLives.js`](src/data/alternateLives.js), [`src/services/museumApi.js`](src/services/museumApi.js), [`src/utils/museumHistory.js`](src/utils/museumHistory.js), [`src/utils/recommendations.js`](src/utils/recommendations.js) (+ unit tests `letterPreview.test.js`, `museumHistory.test.js`, `recommendations.test.js`)
- **Screens:** [`LandingScreen.jsx`](src/screens/LandingScreen.jsx), [`StoryScreen.jsx`](src/screens/StoryScreen.jsx), [`GenerationScreen.jsx`](src/screens/GenerationScreen.jsx), [`GalleryScreen.jsx`](src/screens/GalleryScreen.jsx), [`DetailScreen.jsx`](src/screens/DetailScreen.jsx), [`LifeTimelineScreen.jsx`](src/screens/LifeTimelineScreen.jsx), [`ButterflyScreen.jsx`](src/screens/ButterflyScreen.jsx), [`PossibilitiesScreen.jsx`](src/screens/PossibilitiesScreen.jsx)
- **Shared & 3D Components:** [`AccountBar.jsx`](src/components/AccountBar.jsx), [`AuthModal.jsx`](src/components/AuthModal.jsx), [`BrandMark.jsx`](src/components/BrandMark.jsx), [`ExhibitionHistoryDrawer.jsx`](src/components/ExhibitionHistoryDrawer.jsx), [`Icon.jsx`](src/components/Icon.jsx), [`WhatIfPanel.jsx`](src/components/WhatIfPanel.jsx), [`MuseumScene.jsx`](src/components/3d/MuseumScene.jsx), [`Lighting.jsx`](src/components/3d/Lighting.jsx), [`FloatingParticles.jsx`](src/components/3d/FloatingParticles.jsx), [`MuseumScene.css`](src/components/3d/MuseumScene.css)
- **Backend Lambdas & Tests:**
  - [`amplify/functions/generate-museum/`](amplify/functions/generate-museum) (`handler.ts`, `resource.ts`, `evaluation.ts`, `evaluation.test.ts`, `sceneTheme.test.ts`, `evaluation-fixtures.json`)
  - [`amplify/functions/generate-life-timeline/`](amplify/functions/generate-life-timeline) (`handler.ts`, `handler.test.ts`, `resource.ts`)
  - [`amplify/functions/chat-alternate-self/`](amplify/functions/chat-alternate-self) (`handler.ts`, `handler.test.ts`, `resource.ts`)
  - [`amplify/functions/chat-what-if/`](amplify/functions/chat-what-if) (`handler.ts`, `handler.test.ts`, `resource.ts`)
  - [`amplify/functions/generate-butterfly-branch/`](amplify/functions/generate-butterfly-branch) (`handler.ts`, `resource.ts`)
  - [`amplify/functions/generation-jobs/`](amplify/functions/generation-jobs) (`handler.ts`, `handler.test.ts`, `resource.ts`)
  - [`amplify/functions/generation-pipeline/`](amplify/functions/generation-pipeline) (`handler.ts`, `handler.test.ts`, `resource.ts`)

  - [`amplify/functions/shared-museum/`](amplify/functions/shared-museum) (`handler.ts`, `handler.test.ts`, `resource.ts`)
  - [`amplify/functions/_shared/`](amplify/functions/_shared) (`models.ts`, `metrics.ts`, `languages.ts`)

---

## 7. 14-Feature Implementation Matrix (Verified Against Code)

| # | Feature | Status | Primary Files | Verified Notes |
| :--- | :--- | :--- | :--- | :--- |
| 1 | **Interactive Butterfly Effect 2.0** | `IMPLEMENTED` | `ButterflyScreen.jsx`, `generate-butterfly-branch/handler.ts`, `museumApi.js`, `data/resource.ts` | Multi-level branching (`parentId`), deletion, error handling, `originalTimeline` restoration, and `language` propagation. |
| 2 | **Memory Exhibits & S3 Artifacts** | `PARTIAL` | `DetailScreen.jsx`, `museumApi.js`, `storage/resource.ts`, `public/backgrounds/05-*.webp` | Client-compressed (`<= 1280px` WebP) user-uploaded S3 `museumMedia` artifacts (`museums/{entity_id}/*`) + deterministic themed `05-*.webp` rooms & badges; custom AI artwork generation removed/deferred. |
| 3 | **Long-Term Alternate Self Memory** | `IMPLEMENTED` | `chat-alternate-self/handler.ts`, `chat-alternate-self/handler.test.ts`, `backend.ts` | Titan v2 embeddings + newest-first bounded scan (`ScanIndexForward: false`, up to 500 items scoped strictly to `museumId`), short-message skip gate (`isTrivialMessage`), Lite fact extraction. |
| 4 | **AI Consistency Evaluation** | `IMPLEMENTED` | `generate-museum/evaluation.ts`, `generate-museum/handler.ts`, `GalleryScreen.jsx` | Pro/Lite tiering, `SKIP_EVALUATION` toggle, scores 4 dimensions, up to 1 targeted repair under threshold `70`, EMF telemetry. |
| 5 | **Interactive Life Timeline** | `IMPLEMENTED` | `LifeTimelineScreen.jsx`, `generate-life-timeline/handler.ts`, `data/resource.ts`, `App.css` | Option B lazy on-demand `generateLifeTimeline` mutation (`apac.amazon.nova-lite-v1:0`) with 90s lock & cache in `AlternateLife.timeline`; single-persona view, `/backgrounds/07-life-timeline.webp`, single-line summary, category filters, unclipped sticky inspector, `language` aware. |
| 6 | **What-If Conversation Mode** | `IMPLEMENTED` | `WhatIfPanel.jsx`, `chat-what-if/handler.ts`, `App.jsx` (`createWhatIfBranch`) | Multi-scenario persistence in `WhatIfScenario`, timeline anchoring, assumption tracking, reset/delete, branch conversion, `language` aware. |
| 7 | **Voice Conversations** | `REMOVED / DEFERRED` | — | Removed from active codebase to keep deployments lean and avoid unnecessary AWS Transcribe/Polly dependencies & IAM scope. |
| 8 | **Async AI Generation Pipeline** | `IMPLEMENTED` | `backend.ts`, `generation-jobs/handler.ts`, `generation-pipeline/handler.ts`, `GenerationScreen.jsx` | 3-stage Step Functions Standard workflow (`ValidateGenerationRequest` → `GenerateMuseumContent` → `CompleteMuseumGeneration`), transient-only retries, 30d TTL (`expiresAt`), `5s` polling. |
| 9 | **AI Generation Observability Dashboard** | `IMPLEMENTED` | `amplify/functions/_shared/metrics.ts`, `amplify/backend.ts` | Structured CloudWatch EMF metrics (`MuseumOfAlmostMe/AI`), stack-scoped CloudWatch Dashboard (`ObservabilityDashboard`), and 2 low-noise Alarms (`GenerationWorkflowFailuresAlarm`, `BedrockErrorsAlarm`). |
| 10 | **Semantic Memory Search** | `IMPLEMENTED` | `chat-alternate-self/handler.ts` (`operation: 'search'`), `DetailScreen.jsx`, `museumApi.js` | Titan v2 cosine search + `<4`-char lexical fallback in Memory Collection tab, strictly scoped to active `museumId`. |
| 11 | **Automated AI Evaluation Pipeline** | `PARTIAL` | `package.json`, `evaluation.test.ts`, `sceneTheme.test.ts` | Runs locally via `npm.cmd run test:evaluation` and `npm.cmd test` (mocked clients, `0` live Bedrock calls); GitHub Actions workflow removed so checks stay manual/local before deploy. |
| 12 | **Museum Sharing** | `IMPLEMENTED` | `shared-museum/handler.ts`, `GalleryScreen.jsx`, `App.jsx` (`?share=`), `museumApi.js` | Cryptographic token links in `SharedMuseumsTable`, optional prompt toggle, revoke support, and strict read-only guest route omitting chats/memories/What-If/PII/private S3 photos. |
| 13 | **Personalized Museum Recommendations** | `IMPLEMENTED` | `src/utils/recommendations.js`, `recommendations.test.js`, `StoryScreen.jsx` | Ranks next prompt suggestions from past museums & uncompleted `SavedAction` items with concise reason tags. |
| 14 | **Multilingual Alternate Lives** | `IMPLEMENTED` | `amplify/functions/_shared/languages.ts`, `StoryScreen.jsx`, `alternateLives.js`, all 5 AI Lambdas | Supports `en`, `te`, `hi`, `es`, `fr` end-to-end across museums, timelines, chats, letters, What-Ifs, and Butterfly branches while keeping JSON keys & `sceneTheme` canonical English. |
