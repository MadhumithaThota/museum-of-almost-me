import { defineFunction } from '@aws-amplify/backend';

export const generateMuseum = defineFunction({
  name: 'generate-museum',
  entry: './handler.ts',
  runtime: 22,
  timeoutSeconds: 60,
  environment: {
    BEDROCK_MODEL_ID: 'apac.amazon.nova-lite-v1:0',
  },
});
