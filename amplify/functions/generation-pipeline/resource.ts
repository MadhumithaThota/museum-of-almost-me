import { defineFunction } from '@aws-amplify/backend';

export const generationPipeline = defineFunction({
  name: 'generation-pipeline',
  entry: './handler.ts',
  runtime: 22,
  timeoutSeconds: 360,
  memoryMB: 1024,
});
