export const DEFAULT_PRO_MODEL_ID = 'apac.amazon.nova-pro-v1:0';
export const DEFAULT_LITE_MODEL_ID = 'apac.amazon.nova-lite-v1:0';
export const DEFAULT_EMBED_MODEL_ID = 'amazon.titan-embed-text-v2:0';

export function getProModelId(): string {
  return (
    process.env.BEDROCK_PRO_MODEL_ID?.trim() ||
    process.env.BEDROCK_MODEL_ID?.trim() ||
    DEFAULT_PRO_MODEL_ID
  );
}

export function getLiteModelId(): string {
  return (
    process.env.BEDROCK_LITE_MODEL_ID?.trim() ||
    process.env.BEDROCK_MODEL_ID?.trim() ||
    DEFAULT_LITE_MODEL_ID ||
    getProModelId()
  );
}

export function getEmbedModelId(): string {
  return process.env.BEDROCK_EMBEDDING_MODEL_ID?.trim() || DEFAULT_EMBED_MODEL_ID;
}
