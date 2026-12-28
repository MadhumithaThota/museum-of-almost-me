import { type ClientSchema, a, defineData } from '@aws-amplify/backend';
import { generateMuseum } from '../functions/generate-museum/resource';
import { chatAlternateSelf } from '../functions/chat-alternate-self/resource';
import { generateButterflyBranch } from '../functions/generate-butterfly-branch/resource';
import { generateLifeTimeline } from '../functions/generate-life-timeline/resource';
import { chatWhatIf } from '../functions/chat-what-if/resource';
import { generationJobs } from '../functions/generation-jobs/resource';

const schema = a.schema({
  Museum: a
    .model({
      story: a.string().required(),
      title: a.string(),
      gender: a.string(),
      butterflyEffect: a.json(),
      possibilities: a.json(),
      evaluation: a.json(),
      generationJobId: a.string(),
      owner: a.string().authorization((allow) => [allow.owner().to(['read', 'delete'])]),
      alternateLives: a.hasMany('AlternateLife', 'museumId'),
      savedActions: a.hasMany('SavedAction', 'museumId'),
      whatIfScenarios: a.hasMany('WhatIfScenario', 'museumId'),
    })
    .authorization((allow) => [allow.owner()]),

  AlternateLife: a
    .model({
      museumId: a.id().required(),
      museum: a.belongsTo('Museum', 'museumId'),
      slug: a.string().required(),
      title: a.string().required(),
      tagline: a.string(),
      subtitle: a.string(),
      sceneTheme: a.string(),
      image: a.string(),
      location: a.string(),
      year: a.string(),
      bio: a.string(),
      letter: a.string(),
      memories: a.json(),
      goals: a.json(),
      personaPrompt: a.string(),
      timeline: a.json(),
      whatIfScenarios: a.hasMany('WhatIfScenario', 'alternateLifeId'),
      owner: a.string().authorization((allow) => [allow.owner().to(['read', 'delete'])]),
      chatMessages: a.hasMany('ChatMessage', 'alternateLifeId'),
    })
    .authorization((allow) => [allow.owner()]),

  ChatMessage: a
    .model({
      alternateLifeId: a.id().required(),
      alternateLife: a.belongsTo('AlternateLife', 'alternateLifeId'),
      sender: a.string().required(),
      text: a.string().required(),
      owner: a.string().authorization((allow) => [allow.owner().to(['read', 'delete'])]),
    })
    .authorization((allow) => [allow.owner()]),

  SavedAction: a
    .model({
      museumId: a.id().required(),
      museum: a.belongsTo('Museum', 'museumId'),
      title: a.string().required(),
      subtitle: a.string(),
      actionLabel: a.string(),
      completed: a.boolean().default(false),
      owner: a.string().authorization((allow) => [allow.owner().to(['read', 'delete'])]),
    })
    .authorization((allow) => [allow.owner()]),

  ButterflyBranch: a
    .model({
      museumId: a.id().required(),
      alternateLifeId: a.string().required(),
      parentId: a.string(),
      eventId: a.string().required(),
      decision: a.string().required(),
      event: a.json().required(),
      consequences: a.json().required(),
      owner: a.string().authorization((allow) => [allow.owner().to(['read', 'delete'])]),
    })
    .authorization((allow) => [allow.owner()]),

  WhatIfScenario: a
    .model({
      museumId: a.id().required(),
      museum: a.belongsTo('Museum', 'museumId'),
      alternateLifeId: a.id().required(),
      alternateLife: a.belongsTo('AlternateLife', 'alternateLifeId'),
      originalEventId: a.string(),
      originalDecision: a.string(),
      alternativeDecision: a.string().required(),
      title: a.string().required(),
      assumptions: a.json(),
      consequences: a.json(),
      messages: a.json(),
      owner: a.string().authorization((allow) => [allow.owner().to(['read', 'delete'])]),
    })
    .authorization((allow) => [allow.owner()]),

  generateMuseum: a
    .query()
    .arguments({
      story: a.string().required(),
      gender: a.string(),
    })
    .returns(a.string())
    .handler(a.handler.function(generateMuseum))
    .authorization((allow) => [allow.authenticated()]),

  chatAlternateSelf: a
    .query()
    .arguments({
      lifeProfile: a.string().required(),
      history: a.string().required(),
      message: a.string().required(),
      gender: a.string(),
      alternateLifeId: a.string(),
      museumId: a.id(),
      conversationReference: a.string(),
    })
    .returns(a.string())
    .handler(a.handler.function(chatAlternateSelf))
    .authorization((allow) => [allow.authenticated()]),

  alternateSelfMemoryCollection: a
    .query()
    .arguments({
      operation: a.string().required(),
      alternateLifeId: a.string().required(),
      museumId: a.id(),
      memoryId: a.string(),
    })
    .returns(a.string())
    .handler(a.handler.function(chatAlternateSelf))
    .authorization((allow) => [allow.authenticated()]),

  generateButterflyBranch: a
    .query()
    .arguments({ context: a.string().required() })
    .returns(a.string())
    .handler(a.handler.function(generateButterflyBranch))
    .authorization((allow) => [allow.authenticated()]),

  generateLifeTimeline: a
    .query()
    .arguments({ context: a.string().required() })
    .returns(a.string())
    .handler(a.handler.function(generateLifeTimeline))
    .authorization((allow) => [allow.authenticated()]),

  chatWhatIf: a
    .query()
    .arguments({
      context: a.string().required(),
      history: a.string().required(),
      message: a.string().required(),
    })
    .returns(a.string())
    .handler(a.handler.function(chatWhatIf))
    .authorization((allow) => [allow.authenticated()]),

  museumGenerationJob: a
    .query()
    .arguments({
      operation: a.string().required(),
      story: a.string(),
      gender: a.string(),
      jobId: a.string(),
      idempotencyKey: a.string(),
    })
    .returns(a.string())
    .handler(a.handler.function(generationJobs))
    .authorization((allow) => [allow.authenticated()]),
});

export type Schema = ClientSchema<typeof schema>;

export const data = defineData({
  schema,
  authorizationModes: {
    defaultAuthorizationMode: 'userPool',
  },
});
