import { defineFunction } from '@aws-amplify/backend';

export const generateLifeTimeline = defineFunction({
  name: 'generate-life-timeline',
  entry: './handler.ts',
  runtime: 22,
  timeoutSeconds: 90,
  resourceGroupName: 'data',
});
