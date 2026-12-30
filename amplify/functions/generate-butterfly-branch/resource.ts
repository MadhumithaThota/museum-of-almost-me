import { defineFunction } from '@aws-amplify/backend';

export const generateButterflyBranch = defineFunction({
  name: 'generate-butterfly-branch',
  entry: './handler.ts',
  runtime: 22,
  timeoutSeconds: 60,
  environment: {
    BEDROCK_PRO_MODEL_ID: 'apac.amazon.nova-pro-v1:0',
    BEDROCK_LITE_MODEL_ID: 'apac.amazon.nova-lite-v1:0',
  },
});
