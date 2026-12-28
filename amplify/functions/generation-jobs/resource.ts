import { defineFunction } from '@aws-amplify/backend';

export const generationJobs = defineFunction({
  name: 'generation-jobs',
  entry: './handler.ts',
  runtime: 22,
  timeoutSeconds: 30,
  resourceGroupName: 'data',
});
