import { defineFunction } from '@aws-amplify/backend';

export const chatAlternateSelf = defineFunction({
  name: 'chat-alternate-self',
  entry: './handler.ts',
  runtime: 22,
  timeoutSeconds: 30,
  environment: {
    BEDROCK_MODEL_ID: 'apac.amazon.nova-lite-v1:0',
  },
});
