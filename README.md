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
4. **Stage 4: Meet Your Alternate Self (`DetailScreen` & `chat-alternate-self`)**
   Visitors hold live, multi-turn conversations with each alternate identity through an AI-powered chat interface grounded in that persona's experiences and the visitor's perspective, with conversation history persisted in DynamoDB.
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
| **Butterfly Effect Cascade** | Visualizes how one decision unfolds across time through a three-stage ripple sequence (`THE MOMENT` → `THE RIPPLE` → `THE ECHO`). |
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
| **Amazon Bedrock** | Invokes `apac.amazon.nova-pro-v1:0` via `@aws-sdk/client-bedrock-runtime` (`ConverseCommand`) to generate structured alternate-life exhibits, perspective-matched letters, Butterfly Effect cascades, semantic `sceneTheme` assignments, and in-character dialogue. |
| **AWS Lambda** | Runs `generate-museum` and `chat-alternate-self` backend functions (`amplify/functions/`) scoped with `bedrock:InvokeModel` and `bedrock:InvokeModelWithResponseStream` IAM policies (`amplify/backend.ts`). |
| **Amazon DynamoDB & AppSync** | Stores `Museum`, `AlternateLife`, `ChatMessage`, and `SavedAction` records (`allow.owner()`, immutable `owner` field protection) and exposes authenticated GraphQL queries and mutations over HTTPS (`userPool` mode in `amplify/data/resource.ts`). |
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
```

### AWS Amplify Hosting CI/CD

This repository includes a root [`amplify.yml`](./amplify.yml) configured for Amplify Gen 2 fullstack deployment:
- **Backend phase:** Installs dependencies (`npm ci --cache .npm --prefer-offline`) and runs `npx ampx pipeline-deploy --branch $AWS_BRANCH --app-id $AWS_APP_ID` to provision Cognito, AppSync/DynamoDB, S3, and Lambda resources and generate `amplify_outputs.json`.
- **Frontend phase:** Runs `npm run build` and publishes `dist/`.
- **Permissions:** Attach an IAM service role with `AdministratorAccess-Amplify` (or `AmplifyBackendDeployFullAccess`) to your Amplify Hosting app in `ap-southeast-2`.

---

## Documentation

- **[`PROCESS.md`](./PROCESS.md):** Phase-by-phase engineering roadmap (Phases 1–4) and post-deploy manual smoke-test checklist.
- **[`TROUBLESHOOTING.md`](./TROUBLESHOOTING.md):** Resolution guide for Windows `EPERM` / `[FailedToBundleAsset]` file locks inside `.amplify\artifacts\cdk.out`.