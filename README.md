# The Museum of Almost Me

> *"A museum of all the lives you could have lived."*

- **Category:** Personal Expression (`#personal-expression`)
- **Live Demo:** `https://main.<app-id>.amplifyapp.com` *(replace `<app-id>` once AWS Amplify Hosting completes deployment)*

---

## 1. Project Overview

**The Museum of Almost Me** is an AI-powered interactive virtual museum built with **React 19**, **Vite**, and **AWS Amplify Gen 2** that lets visitors explore alternate versions of themselves based on dreams they deferred, opportunities they missed, and crossroads that led them down a different path.

Throughout life, pivotal decisions shape who we become—someone might have wanted to become a filmmaker or race car driver but pursued computer science instead, dreamed of traveling the world but chose another responsibility, or wanted to start a creative business rather than following a conventional career. Rather than treating these "what-if" moments as passive text prompts, **The Museum of Almost Me** transforms them into an immersive, six-stage digital exhibition where each alternate life becomes a distinct room to enter, inspect, and converse with.

The goal is not to dwell on regret, but to help people recognize different facets of their personalities, rediscover forgotten ambitions, and uncover practical possibilities they can still pursue today.

---

## 2. How the Application Works

The experience guides visitors through a six-stage personal journey:

1. **Stage 1: Enter & Share Your Story (`LandingScreen` & `StoryScreen`)**
   Visitors arrive at an atmospheric twilight glass museum featuring an interactive Three.js particle canvas (`MuseumScene`, `FloatingParticles`), then describe an unfulfilled dream, crossroads, or path they wish they had explored (up to 200 characters)—for example, *"I always wanted to become a filmmaker, but I chose computer science instead"*—or pick from quick-start presets and reopen saved runs under **Your Past Exhibitions**.
2. **Stage 2: Generate Alternate Lives (`GenerationScreen` & `generate-museum`)**
   Amazon Bedrock (`apac.amazon.nova-pro-v1:0`) analyzes the story and synthesizes three distinct, high-contrast hypothetical life paths (such as *The Filmmaker*, *The Explorer*, and *The Entrepreneur*), each complete with a biography, location, timeline goals, imagined memories, a first-person letter, and a semantically matched `sceneTheme`. Using the signed-in user's profile gender (`Female` or `Male`, captured during Cognito registration, or neutral if unset), the generated pronouns, letter voice, and lived perspective adapt naturally while careers stay driven by the dream prompt.
3. **Stage 3: Enter Your Personal Museum (`GalleryScreen` & `DetailScreen`)**
   The application constructs a personal museum with dedicated exhibit rooms rendered over eight people-free widescreen twilight environments (`creator`, `explorer`, `researcher`, `director`, `musician`, `community`, `culinary`, and the multi-path vaulted hall `gallery` for custom paths outside those seven domains, such as racers, athletes, pilots, or astronauts). Each room presents four memory exhibits, milestone goals, and personal artifact uploads.
   The Lambda then uses Amazon Bedrock to evaluate the three lives together for personality consistency, comparative uniqueness, timeline coherence, and relevance to the submitted story. It can make one targeted repair pass for lives below the configured 70-point threshold, re-evaluates the edits, and stores the result with the museum for later sessions.
   Each alternate-life card also opens an on-demand interactive chronology with 10–15 Bedrock-generated events. Events are reviewed for chronology, stored on their `AlternateLife` record, and reused on later visits. Selecting an event can seed a separate hypothetical Butterfly Effect branch.
4. **Stage 4: Meet Your Alternate Self (`DetailScreen` & `chat-alternate-self`)**
   Visitors hold live, multi-turn conversations with each alternate identity through an AI-powered chat interface grounded in that persona's experiences and the visitor's perspective, with conversation history persisted in DynamoDB. **What-If Mode** adds separate, saved hypothetical scenarios with assumptions and consequences, timeline decision context, and an explicit action to turn a discussion into a Butterfly Effect branch.
5. **Stage 5: Discover the Butterfly Effect (`GalleryScreen`)**
   Visitors explore a three-stage ripple cascade (`THE MOMENT` → `THE RIPPLE` → `THE ECHO`) illustrating how a single choice reshapes career opportunities, relationships, and creative direction over time.
6. **Stage 6: Discover the Life That Is Still Possible (`PossibilitiesScreen`)**
   After exploring their alternate lives, visitors receive a personalized reflection highlighting interests and ambitions they can still pursue alongside their current path, paired with a **Saved Next Steps** tracker persisted in DynamoDB.

---

## 3. Key Unique Features

| Feature | Description |
| :--- | :--- |
| **Alternate Life Generator** | Synthesizes three contrasting hypothetical versions of the user's life from a personal dream or crossroads prompt via Amazon Bedrock. |
| **Semantic `sceneTheme` Rooms** | Semantically maps related careers (e.g., filmmaker, screenwriter, or cinematographer → `director`) across eight people-free twilight `.webp` environments, defaulting to a multi-path vaulted gallery for niche paths like racing or aviation. |
| **Cached Room Environments** | Saves each persona's assigned `sceneTheme` in DynamoDB (`AlternateLife`) so revisiting past exhibitions loads the exact room directly without extra Bedrock calls. |
| **Perspective-Aware Letters & Chat** | Captures `Female` or `Male` (plus username and preferred name) during Cognito sign-up so first-person cursive letters, bios, memories, and chat replies match the user's identity while keeping career paths driven strictly by the dream prompt. |
| **Meet Your Alternate Self** | Enables multi-turn, in-character AI conversations with each alternate identity, stored per exhibit in DynamoDB (`ChatMessage`). |
| **What-If Conversation Mode** | Supports free-form hypothetical questions and timeline-decision scenarios, with independent saved histories, assumptions, reset/delete controls, and opt-in Butterfly Effect branch creation. |
| **Butterfly Effect Cascade** | Visualizes how one decision unfolds across time through a three-stage ripple sequence (`THE MOMENT` → `THE RIPPLE` → `THE ECHO`). |
| **Interactive Life Timeline** | Generates and caches 10–15 chronological, categorized events for each alternate identity on its existing `AlternateLife` record, with filters, details, related moments, memory links, and event-seeded hypothetical branches. |
| **Memory Exhibits & S3 Artifacts** | Displays four imagined memories and milestone goals per life, plus **+ Add Artifact** uploads (up to 5 MB) stored in Amazon S3 (`museumMedia`). |
| **Life That Is Still Possible** | Translates imagined paths into practical, achievable next steps users can save, add to, and check off in DynamoDB (`SavedAction`). |
| **Personal Museum Collection** | Restricts museum creation, `museumId` access, and past exhibitions to authenticated Cognito owners so visitors can sign in and revisit their saved archives anytime. |

---

## 4. What Makes This Idea Unique?

1. **Personal Expression Through Alternate Identities:** Instead of asking visitors to summarize who they already are, the platform lets them explore different facets of who they could have become.
2. **Interactive Storytelling Over Passive Text Generation:** Visitors step inside people-free, first-person twilight rooms, read personal letters, upload keepsakes, and hold ongoing conversations with their alternate selves.
3. **Connecting Hypothetical Lives with Real Opportunities:** Every visit bridges imagination and action by highlighting dreams and creative pursuits that remain open in the visitor's real life today.

---

## 5. Technical Implementation Using AWS (`ap-southeast-2`)

| Technology | Purpose & Implementation |
| :--- | :--- |
| **AWS Amplify (Gen 2 & Hosting)** | Fullstack backend provisioning (`ampx pipeline-deploy` via [`amplify.yml`](./amplify.yml)), frontend CI/CD hosting, and client SDK integration (`aws-amplify` v6). |
| **Amazon Bedrock** | Invokes `apac.amazon.nova-pro-v1:0` via `@aws-sdk/client-bedrock-runtime` (`ConverseCommand`) to generate structured alternate-life exhibits and timelines, review chronology, build Butterfly Effect cascades, assign semantic `sceneTheme` values, and power in-character normal and What-If dialogue. |
| **AWS Lambda** | Runs `generate-museum`, `generate-life-timeline`, `chat-what-if`, and `chat-alternate-self` functions (`amplify/functions/`) scoped with the existing Bedrock invoke IAM policy (`amplify/backend.ts`). |
| **Amazon DynamoDB & AppSync** | Stores `Museum`, `AlternateLife` (including cached timeline JSON), `WhatIfScenario`, `ChatMessage`, and `SavedAction` records (`allow.owner()`, immutable `owner` field protection) and exposes authenticated GraphQL queries and mutations over HTTPS (`userPool` mode in `amplify/data/resource.ts`). |
| **Amazon S3** | Provides authenticated exhibit artifact storage (`museumMedia` bucket in `amplify/storage/resource.ts`) for visitor-uploaded images up to 5 MB. |
| **Amazon Cognito** | Handles email sign-up (capturing `preferred_username`, `nickname`, and `gender`), email verification, sign-in, and login-gated route access (`amplify/auth/resource.ts`). |
| **React 19, Vite & Three.js** | Powers the 6-stage SPA, interactive Three.js landing canvas (`MuseumScene`, `FloatingParticles`), luminous frosted-glass CSS UI, and eight people-free twilight `.webp` room environments. |

---

## 6. Expected Impact

**The Museum of Almost Me** offers a reflective, creative form of personal expression—helping people rediscover forgotten interests, gain perspective on past crossroads, and turn unfulfilled ambitions into meaningful action in their everyday lives.

> *Because sometimes, exploring who you could have been helps you discover who you still want to become.*

---

## 7. Local Development & Deployment

### Prerequisites
- Node.js 20+ and npm
- AWS credentials configured locally (`aws configure`) with Amazon Bedrock access enabled for `apac.amazon.nova-pro-v1:0` in **`ap-southeast-2`**

### Local Setup

```bash
# 1. Install dependencies
npm install

# 2. Deploy the Amplify Gen 2 sandbox in ap-southeast-2 (generates amplify_outputs.json)
npx ampx sandbox --once

# 3. Start the local Vite development server
npm run dev
```

### Lint & Production Build

```bash
npm run lint
npm run build
npm run test:evaluation
```

Evaluation thresholds and the bounded repair count are set in `amplify/functions/generate-museum/resource.ts` using `EVALUATION_EXCELLENT_THRESHOLD`, `EVALUATION_GOOD_THRESHOLD`, `EVALUATION_PASS_THRESHOLD`, and `EVALUATION_RETRY_LIMIT`. Museum evaluation JSON is stored on the existing owner-authorized `Museum` model; no additional DynamoDB table or IAM action is required. Evaluation failures are logged and leave generated content intact, while the UI marks the review unavailable.

### Evaluation manual checks

Use the examples in [`evaluation-fixtures.json`](./amplify/functions/generate-museum/evaluation-fixtures.json) as story inputs when testing against the deployed Bedrock model:

1. `highQuality` contains three different paths tied to the user's wildlife and family-shop story; check that uniqueness and relevance are strong and the lives remain unchanged.
2. `intentionallyFlawed` repeats the same generic path and includes conflicting personality, career, and chronology details; check that scores/issues identify those weaknesses and that at most one targeted repair occurs.
3. Reopen the same saved museum in a new session and verify the score breakdown remains present.
4. With Bedrock unavailable or malformed output, confirm the exhibition still saves and evaluation shows unavailable.
5. Generate and use chat, memory exhibits, goals, and saved actions to confirm the existing museum flow remains available.

### Life Timeline manual checks

1. Open the Life Timeline from each of the three alternate-life cards and confirm each receives a distinct chronology with 10–15 events.
2. Confirm each chronology reads from earlier to later moments and ages and approximate years look plausible.
3. Use the category filters and verify overview totals for moments, achievements, challenges, and decisions.
4. Jump to a turning point and select events; verify the detail panel matches the selected event.
5. Check emotional significance, importance, and the explanation of why the event mattered.
6. Open an event's related memory exhibit and return to the timeline.
7. Switch alternate identities and confirm their events, counts, and chronology review are distinct.
8. Select **Explore another choice from this moment** and confirm the selected event seeds Butterfly Effect.
9. Confirm Butterfly Effect labels its path hypothetical and keeps the saved original timeline unchanged.
10. Reopen the museum or refresh the app and confirm timelines load from the saved `AlternateLife` records without another generation call.
11. Check loading, retry, unavailable backend, and malformed Bedrock output behavior.
12. Continue using letters, chat, memory collection, goals, the original Butterfly Effect flow, and saved actions.

### What-If Mode manual checks

1. Start What-If from regular alternate-self chat with a free-form question; confirm the answer stays in character and names plausible tradeoffs.
2. Open What-If from a timeline decision; verify the original event and selected alternate decision are shown in the scenario.
3. Continue the conversation and check assumptions persist; then explicitly introduce a new premise and confirm old conflicting assumptions are replaced.
4. Create a second scenario and verify its title, conversation, assumptions, reset, and delete actions remain independent of the first.
5. Switch alternate identities and verify scenarios are scoped to the selected life and museum.
6. Reset a scenario and check its message history and consequences clear while its starting premise remains.
7. Confirm no Butterfly Effect branch is created during chat. Use the explicit branch button, then open and inspect the saved branch from the selected timeline event.
8. Sign in as another user and verify their scenario list is isolated.
9. Check Bedrock failure, malformed output, input length limits, and retry behavior without losing existing scenario history.

`WhatIfScenario` is an owner-authorized Amplify model connected to the existing `Museum` and `AlternateLife` models. It stores the premise, evolving assumptions, consequences, title, and scenario-specific messages. The authenticated `chatWhatIf` Lambda query uses the existing Bedrock invoke permissions; no new AWS service is required.

The timeline uses the existing owner-authorized `AlternateLife` model with a new `timeline` JSON field and one authenticated `generateLifeTimeline` query backed by Lambda. The new function uses the same Bedrock IAM policy already granted to the other generation functions; no new table or service is added.

### Asynchronous museum generation

New museum requests use an AWS Step Functions **Standard** workflow. Standard executions fit the multi-minute Bedrock calls, keep a durable execution history, and support retries and execution inspection. The existing synchronous `generateMuseum` AppSync query remains available for backward compatibility.

Workflow stages:

1. `ValidateGenerationRequest` checks the saved story and moves the job to `IN_PROGRESS`.
2. `GenerateMuseumContent` invokes the existing `generate-museum` Lambda. That Lambda already creates the three identities, biographies, memories and milestones, then runs the consistency evaluation.
3. `GenerateLifeTimelines` invokes the existing timeline Lambda for each life and saves each completed timeline to the job before continuing. A retry skips timelines already saved.
4. `CompleteMuseumGeneration` marks the job `COMPLETED` after the generated museum and timelines are durably stored in the job record.
5. Every failed task enters `MarkGenerationFailed`. Transient Lambda and task failures receive exponential-backoff retries first.

The state machine passes only `jobId` and `userId` between steps. The submitted story and intermediate result are kept in a retained, on-demand DynamoDB table. `museumGenerationJob` is an authenticated AppSync query; its Lambda always scopes reads and writes by the Cognito `sub`, so a job ID alone cannot access another user's record. The frontend polls every five seconds and offers a resume button after refresh. It saves the completed result into the existing owner-authorized `Museum` and `AlternateLife` models. `Museum.generationJobId` makes that final save idempotent if a browser reconnects during persistence.

Deploy the backend and regenerate `amplify_outputs.json` with the regular Gen 2 flow:

```bash
npx ampx sandbox --once
```

For Amplify Hosting, the existing `npx ampx pipeline-deploy --branch $AWS_BRANCH --app-id $AWS_APP_ID` backend phase provisions the new DynamoDB table, two Lambda functions, Step Functions Standard state machine, CloudWatch log group, and IAM grants. No manual AWS credentials or direct frontend AWS permissions are added. The Lambda roles receive scoped DynamoDB access; the job API receives `states:StartExecution`; and the pipeline Lambda receives invoke permission for the existing museum and timeline Lambdas.

Run local checks with `npm run lint`, `npm run build`, and `npm run test:evaluation`. The test command includes unit coverage for request validation, idempotency/user scoping, response privacy, and Lambda response decoding. For a real AWS integration check after deployment, submit a short story, refresh during generation, confirm progress resumes, verify three lives and their timelines in the opened museum, then retry a deliberately failed execution and verify completed stages are reused. Mock AWS and Bedrock dependencies only in unit tests; this integration check intentionally uses the deployed services.

Monitor executions in **AWS Step Functions → State machines → MuseumGenerationStateMachine** (the deployed generated resource name may include an environment suffix). The CloudWatch log group `GenerationStateMachineLogs` retains execution errors for one month without logging execution input. For stage details, inspect the `generation-pipeline` and existing `generate-museum` / `generate-life-timeline` Lambda logs. User-facing failure messages are generic; internal causes remain in CloudWatch.

The completed generated payload is persisted before the browser materializes it into the app's existing GraphQL museum models. If the user closes the app, the Standard workflow still finishes and the result remains in the job table; reopening the same session resumes status checking and performs the idempotent model save. The implementation does not add image generation or a separate real-time subscription path.

### AWS Amplify Hosting CI/CD

This repository includes a root [`amplify.yml`](./amplify.yml) configured for Amplify Gen 2 fullstack deployment:
- **Backend phase:** Installs dependencies (`npm ci --cache .npm --prefer-offline`) and runs `npx ampx pipeline-deploy --branch $AWS_BRANCH --app-id $AWS_APP_ID` to provision Cognito, AppSync/DynamoDB, S3, and Lambda resources and generate `amplify_outputs.json`.
- **Frontend phase:** Runs `npm run build` and publishes `dist/`.
- **Permissions:** Attach an IAM service role with `AdministratorAccess-Amplify` (or `AmplifyBackendDeployFullAccess`) to your Amplify Hosting app in `ap-southeast-2`.

---

## Documentation

- **[`PROCESS.md`](./PROCESS.md):** Phase-by-phase engineering roadmap (Phases 1–4) and post-deploy manual smoke-test checklist.
- **[`TROUBLESHOOTING.md`](./TROUBLESHOOTING.md):** Resolution guide for Windows `EPERM` / `[FailedToBundleAsset]` file locks inside `.amplify\artifacts\cdk.out`.
