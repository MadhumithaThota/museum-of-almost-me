import { defineFunction } from '@aws-amplify/backend';

export const chatAlternateSelf = defineFunction({
  name: 'chat-alternate-self',
  entry: './handler.ts',
  runtime: 22,
  timeoutSeconds: 60,
  environment: {
    BEDROCK_PRO_MODEL_ID: 'apac.amazon.nova-pro-v1:0',
    BEDROCK_LITE_MODEL_ID: 'apac.amazon.nova-lite-v1:0',
    BEDROCK_MODEL_ID: 'apac.amazon.nova-pro-v1:0',
    BEDROCK_EMBEDDING_MODEL_ID: 'amazon.titan-embed-text-v2:0',
    MEMORY_RELEVANCE_THRESHOLD: '0.7',
    MEMORY_MAX_RESULTS: '5',
  },
});
