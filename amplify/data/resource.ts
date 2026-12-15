import { type ClientSchema, a, defineData } from '@aws-amplify/backend';
import { generateMuseum } from '../functions/generate-museum/resource';
import { chatAlternateSelf } from '../functions/chat-alternate-self/resource';

const schema = a.schema({
  Museum: a
    .model({
      story: a.string().required(),
      title: a.string(),
      gender: a.string(),
      butterflyEffect: a.json(),
      possibilities: a.json(),
      owner: a.string().authorization((allow) => [allow.owner().to(['read', 'delete'])]),
      alternateLives: a.hasMany('AlternateLife', 'museumId'),
      savedActions: a.hasMany('SavedAction', 'museumId'),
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
    })
    .returns(a.string())
    .handler(a.handler.function(chatAlternateSelf))
    .authorization((allow) => [allow.authenticated()]),
});

export type Schema = ClientSchema<typeof schema>;

export const data = defineData({
  schema,
  authorizationModes: {
    defaultAuthorizationMode: 'userPool',
  },
});
