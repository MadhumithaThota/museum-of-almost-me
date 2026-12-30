const NAMESPACE = 'MuseumOfAlmostMe/AI';

function envRate(name: string, fallback: number): number {
  const parsed = Number(process.env[name]);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : fallback;
}

export function estimateBedrockCostUsd(modelId: string, inputTokens: number, outputTokens: number): number {
  const lower = modelId.toLowerCase();
  if (lower.includes('embed')) {
    const rate = envRate('BEDROCK_EMBED_INPUT_COST_PER_1K', 0.00002);
    return Number((((inputTokens / 1000) * rate)).toFixed(6));
  }
  if (lower.includes('lite') || lower.includes('micro')) {
    const inRate = envRate('BEDROCK_LITE_INPUT_COST_PER_1K', 0.00006);
    const outRate = envRate('BEDROCK_LITE_OUTPUT_COST_PER_1K', 0.00024);
    return Number(((inputTokens / 1000) * inRate + (outputTokens / 1000) * outRate).toFixed(6));
  }
  const inRate = envRate('BEDROCK_PRO_INPUT_COST_PER_1K', 0.0008);
  const outRate = envRate('BEDROCK_PRO_OUTPUT_COST_PER_1K', 0.0032);
  return Number(((inputTokens / 1000) * inRate + (outputTokens / 1000) * outRate).toFixed(6));
}

export interface EmfMetricInput {
  functionName: string;
  modelId: string;
  operation: string;
  inputTokens?: number;
  outputTokens?: number;
  latencyMs: number;
  error?: boolean | string;
}

/**
 * Emits a structured CloudWatch Embedded Metric Format (EMF) log record.
 * Avoids paid PutMetricData API calls and never logs private stories or prompts.
 */
export function emitBedrockEmf(entry: EmfMetricInput): void {
  const inputTokens = Math.max(0, Math.round(entry.inputTokens ?? 0));
  const outputTokens = Math.max(0, Math.round(entry.outputTokens ?? 0));
  const totalTokens = inputTokens + outputTokens;
  const estimatedCostUsd = estimateBedrockCostUsd(entry.modelId, inputTokens, outputTokens);

  const payload = {
    _aws: {
      Timestamp: Date.now(),
      CloudWatchMetrics: [
        {
          Namespace: NAMESPACE,
          Dimensions: [
            ['FunctionName', 'ModelId'],
            ['FunctionName'],
            [],
          ],
          Metrics: [
            { Name: 'BedrockCalls', Unit: 'Count' },
            { Name: 'BedrockErrors', Unit: 'Count' },
            { Name: 'BedrockLatencyMs', Unit: 'Milliseconds' },
            { Name: 'InputTokens', Unit: 'Count' },
            { Name: 'OutputTokens', Unit: 'Count' },
            { Name: 'TotalTokens', Unit: 'Count' },
            { Name: 'EstimatedCostUsd', Unit: 'None' },
          ],
        },
      ],
    },
    FunctionName: entry.functionName,
    ModelId: entry.modelId,
    Operation: entry.operation,
    BedrockCalls: 1,
    BedrockErrors: entry.error ? 1 : 0,
    BedrockLatencyMs: Math.max(0, Math.round(entry.latencyMs)),
    InputTokens: inputTokens,
    OutputTokens: outputTokens,
    TotalTokens: totalTokens,
    EstimatedCostUsd: estimatedCostUsd,
  };

  console.log(JSON.stringify(payload));
}
