import { defineAuth } from '@aws-amplify/backend';

export const auth = defineAuth({
  loginWith: {
    email: true,
  },
  userAttributes: {
    gender: {
      mutable: true,
      required: false,
    },
  },
});
