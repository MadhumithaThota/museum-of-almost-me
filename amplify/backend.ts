import { defineBackend } from '@aws-amplify/backend';
import { PolicyStatement } from 'aws-cdk-lib/aws-iam';
import { auth } from './auth/resource';
import { data } from './data/resource';
import { storage } from './storage/resource';
import { generateMuseum } from './functions/generate-museum/resource';
import { chatAlternateSelf } from './functions/chat-alternate-self/resource';

const backend = defineBackend({
  auth,
  data,
  storage,
  generateMuseum,
  chatAlternateSelf,
});

const bedrockPolicy = new PolicyStatement({
  actions: [
    'bedrock:InvokeModel',
    'bedrock:InvokeModelWithResponseStream',
  ],
  resources: [
    'arn:aws:bedrock:*::foundation-model/*',
    'arn:aws:bedrock:*:*:inference-profile/*',
  ],
});

backend.generateMuseum.resources.lambda.addToRolePolicy(bedrockPolicy);
backend.chatAlternateSelf.resources.lambda.addToRolePolicy(bedrockPolicy);
