import { defineFunction } from '@aws-amplify/backend';

export const generateMuseum = defineFunction({
  name: 'generate-museum',
  entry: './handler.ts',
  runtime: 22,
  timeoutSeconds: 120,
  environment: {
    BEDROCK_PRO_MODEL_ID: 'apac.amazon.nova-pro-v1:0',
    BEDROCK_LITE_MODEL_ID: 'apac.amazon.nova-lite-v1:0',
    EVALUATION_EXCELLENT_THRESHOLD: '90',
    EVALUATION_GOOD_THRESHOLD: '80',
    EVALUATION_PASS_THRESHOLD: '70',
    EVALUATION_RETRY_LIMIT: '1',
    SKIP_EVALUATION: 'false',
  },
});
