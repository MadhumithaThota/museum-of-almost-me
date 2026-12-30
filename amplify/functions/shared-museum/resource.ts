import { defineFunction } from '@aws-amplify/backend';

export const sharedMuseum = defineFunction({
  name: 'shared-museum',
  entry: './handler.ts',
  runtime: 22,
  timeoutSeconds: 15,
});
