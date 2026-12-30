import { defineBackend } from '@aws-amplify/backend';
import { PolicyStatement } from 'aws-cdk-lib/aws-iam';
import { auth } from './auth/resource';
import { data } from './data/resource';
import { storage } from './storage/resource';
import { generateMuseum } from './functions/generate-museum/resource';
import { chatAlternateSelf } from './functions/chat-alternate-self/resource';
import { generateButterflyBranch } from './functions/generate-butterfly-branch/resource';
import { generateLifeTimeline } from './functions/generate-life-timeline/resource';
import { chatWhatIf } from './functions/chat-what-if/resource';
import { generationJobs } from './functions/generation-jobs/resource';
import { generationPipeline } from './functions/generation-pipeline/resource';
import { sharedMuseum } from './functions/shared-museum/resource';
import { Duration, RemovalPolicy } from 'aws-cdk-lib';
import { AttributeType, BillingMode, Table } from 'aws-cdk-lib/aws-dynamodb';
import { LogGroup, RetentionDays } from 'aws-cdk-lib/aws-logs';
import {
  Alarm,
  ComparisonOperator,
  Dashboard,
  GraphWidget,
  Metric,
  TreatMissingData,
} from 'aws-cdk-lib/aws-cloudwatch';
import {
  Chain,
  DefinitionBody,
  Fail,
  JsonPath,
  LogLevel,
  StateMachine,
  StateMachineType,
  TaskInput,
  Timeout,
} from 'aws-cdk-lib/aws-stepfunctions';
import { LambdaInvoke } from 'aws-cdk-lib/aws-stepfunctions-tasks';

const backend = defineBackend({
  auth,
  data,
  storage,
  generateMuseum,
  chatAlternateSelf,
  generateButterflyBranch,
  generateLifeTimeline,
  chatWhatIf,
  generationJobs,
  generationPipeline,
  sharedMuseum,
});

const bedrockPolicy = new PolicyStatement({
  actions: ['bedrock:InvokeModel', 'bedrock:InvokeModelWithResponseStream'],
  resources: [
    'arn:aws:bedrock:*::foundation-model/*',
    'arn:aws:bedrock:*:*:inference-profile/*',
  ],
});

backend.generateMuseum.resources.lambda.addToRolePolicy(bedrockPolicy);
backend.chatAlternateSelf.resources.lambda.addToRolePolicy(bedrockPolicy);
backend.generateButterflyBranch.resources.lambda.addToRolePolicy(bedrockPolicy);
backend.generateLifeTimeline.resources.lambda.addToRolePolicy(bedrockPolicy);
backend.chatWhatIf.resources.lambda.addToRolePolicy(bedrockPolicy);

// Cost-cutting S3 lifecycle rule: abort orphan multipart uploads after 7 days.
backend.storage.resources.cfnResources.cfnBucket.lifecycleConfiguration = {
  rules: [
    {
      id: 'AbortIncompleteMultipartUploads',
      status: 'Enabled',
      abortIncompleteMultipartUpload: { daysAfterInitiation: 7 },
    },
  ],
};

const generationFunctionsStack = backend.generationPipeline.resources.lambda.stack;
const generationJobsTable = new Table(generationFunctionsStack, 'GenerationJobsTable', {
  partitionKey: { name: 'userId', type: AttributeType.STRING },
  sortKey: { name: 'jobId', type: AttributeType.STRING },
  billingMode: BillingMode.PAY_PER_REQUEST,
  timeToLiveAttribute: 'expiresAt',
  removalPolicy: RemovalPolicy.RETAIN,
});
generationJobsTable.grantReadWriteData(backend.generationJobs.resources.lambda);
generationJobsTable.grantReadWriteData(backend.generationPipeline.resources.lambda);
backend.generationJobs.addEnvironment('GENERATION_JOBS_TABLE_NAME', generationJobsTable.tableName);
backend.generationPipeline.addEnvironment('GENERATION_JOBS_TABLE_NAME', generationJobsTable.tableName);

const pipelineLambda = backend.generationPipeline.resources.lambda;
const generationWorkflowStack = backend.createStack('MuseumGenerationWorkflow');

const invokeValidation = new LambdaInvoke(generationWorkflowStack, 'ValidateGenerationRequest', {
  lambdaFunction: pipelineLambda,
  payload: TaskInput.fromObject({
    operation: 'validate',
    jobId: JsonPath.stringAt('$.jobId'),
    userId: JsonPath.stringAt('$.userId'),
  }),
  resultPath: '$.validationResult',
  taskTimeout: Timeout.duration(Duration.minutes(2)),
});

const invokeMuseumStage = new LambdaInvoke(generationWorkflowStack, 'GenerateMuseumContent', {
  lambdaFunction: pipelineLambda,
  payload: TaskInput.fromObject({
    operation: 'generate',
    jobId: JsonPath.stringAt('$.jobId'),
    userId: JsonPath.stringAt('$.userId'),
  }),
  resultPath: '$.museumStage',
  taskTimeout: Timeout.duration(Duration.minutes(6)),
});

const invokeCompletion = new LambdaInvoke(generationWorkflowStack, 'CompleteMuseumGeneration', {
  lambdaFunction: pipelineLambda,
  payload: TaskInput.fromObject({
    operation: 'complete',
    jobId: JsonPath.stringAt('$.jobId'),
    userId: JsonPath.stringAt('$.userId'),
  }),
  resultPath: '$.completionResult',
  taskTimeout: Timeout.duration(Duration.minutes(2)),
});

const markFailed = new LambdaInvoke(generationWorkflowStack, 'MarkGenerationFailed', {
  lambdaFunction: pipelineLambda,
  payload: TaskInput.fromObject({
    operation: 'fail',
    jobId: JsonPath.stringAt('$.jobId'),
    userId: JsonPath.stringAt('$.userId'),
    error: {
      Error: JsonPath.stringAt('$.failure.Error'),
      Cause: JsonPath.stringAt('$.failure.Cause'),
    },
  }),
  resultPath: '$.failureRecorded',
});
const workflowFailed = new Fail(generationWorkflowStack, 'GenerationFailed', {
  error: 'MuseumGenerationFailed',
  cause: 'The generation job has been marked as failed.',
});
markFailed.next(workflowFailed);

// Retry only transient AWS / Bedrock throttling / timeout failures; fail fast on validation errors.
const attachFailureHandling = (task: LambdaInvoke) =>
  task
    .addRetry({
      errors: [
        'Lambda.ServiceException',
        'Lambda.AWSLambdaException',
        'Lambda.SdkClientException',
        'Lambda.TooManyRequestsException',
        'ThrottlingException',
        'ServiceUnavailableException',
        'TooManyRequestsException',
        'States.Timeout',
      ],
      interval: Duration.seconds(2),
      backoffRate: 2,
      maxAttempts: 3,
    })
    .addCatch(markFailed, { errors: ['States.ALL'], resultPath: '$.failure' });

const definition = attachFailureHandling(invokeValidation)
  .next(attachFailureHandling(invokeMuseumStage))
  .next(attachFailureHandling(invokeCompletion));

const stateMachineLogs = new LogGroup(generationWorkflowStack, 'GenerationStateMachineLogs', {
  retention: RetentionDays.TWO_WEEKS,
  removalPolicy: RemovalPolicy.RETAIN,
});
const generationStateMachine = new StateMachine(generationWorkflowStack, 'MuseumGenerationStateMachine', {
  stateMachineType: StateMachineType.STANDARD,
  definitionBody: DefinitionBody.fromChainable(Chain.start(definition)),
  timeout: Duration.minutes(25),
  logs: { destination: stateMachineLogs, level: LogLevel.ERROR, includeExecutionData: false },
});
const generationStateMachineArn = generationStateMachine.stateMachineArn;
backend.generationJobs.resources.lambda.addToRolePolicy(
  new PolicyStatement({
    actions: ['states:StartExecution'],
    resources: [generationStateMachineArn],
  })
);
backend.generationJobs.addEnvironment('GENERATION_STATE_MACHINE_ARN', generationStateMachineArn);
backend.generationPipeline.addEnvironment(
  'GENERATE_MUSEUM_FUNCTION_NAME',
  backend.generateMuseum.resources.lambda.functionName
);
backend.generateMuseum.resources.lambda.grantInvoke(backend.generationPipeline.resources.lambda);


const memoryStack = backend.createStack('AlternateSelfMemory');
const personaMemoryTable = new Table(memoryStack, 'PersonaMemoryTable', {
  partitionKey: { name: 'scopeKey', type: AttributeType.STRING },
  sortKey: { name: 'memoryKey', type: AttributeType.STRING },
  billingMode: BillingMode.PAY_PER_REQUEST,
  removalPolicy: RemovalPolicy.RETAIN,
});
personaMemoryTable.grantReadWriteData(backend.chatAlternateSelf.resources.lambda);
backend.chatAlternateSelf.addEnvironment('PERSONA_MEMORY_TABLE_NAME', personaMemoryTable.tableName);

const shareAndQuotaStack = backend.createStack('MuseumShareAndQuota');
const sharedMuseumsTable = new Table(shareAndQuotaStack, 'SharedMuseumsTable', {
  partitionKey: { name: 'token', type: AttributeType.STRING },
  billingMode: BillingMode.PAY_PER_REQUEST,
  removalPolicy: RemovalPolicy.RETAIN,
});
sharedMuseumsTable.addGlobalSecondaryIndex({
  indexName: 'byUserId',
  partitionKey: { name: 'userId', type: AttributeType.STRING },
  sortKey: { name: 'updatedAt', type: AttributeType.STRING },
});
sharedMuseumsTable.grantReadWriteData(backend.sharedMuseum.resources.lambda);
backend.sharedMuseum.addEnvironment('SHARED_MUSEUMS_TABLE_NAME', sharedMuseumsTable.tableName);

// CloudWatch Observability Dashboard & 2 Low-Noise Alarms (stack-scoped names avoid sandbox collisions)
const observabilityStack = backend.createStack('MuseumObservability');
const bedrockCallsMetric = new Metric({
  namespace: 'MuseumOfAlmostMe/AI',
  metricName: 'BedrockCalls',
  period: Duration.minutes(5),
  statistic: 'Sum',
});
const bedrockErrorsMetric = new Metric({
  namespace: 'MuseumOfAlmostMe/AI',
  metricName: 'BedrockErrors',
  period: Duration.minutes(5),
  statistic: 'Sum',
});
const bedrockCostMetric = new Metric({
  namespace: 'MuseumOfAlmostMe/AI',
  metricName: 'EstimatedCostUsd',
  period: Duration.hours(1),
  statistic: 'Sum',
});
const bedrockLatencyMetric = new Metric({
  namespace: 'MuseumOfAlmostMe/AI',
  metricName: 'BedrockLatencyMs',
  period: Duration.minutes(5),
  statistic: 'Average',
});

const dashboard = new Dashboard(observabilityStack, 'ObservabilityDashboard', {
  defaultInterval: Duration.hours(24),
});
dashboard.addWidgets(
  new GraphWidget({
    title: 'Bedrock Requests & Errors (5m)',
    left: [bedrockCallsMetric, bedrockErrorsMetric],
  }),
  new GraphWidget({
    title: 'Estimated Bedrock Spend USD (Hourly) & Avg Latency',
    left: [bedrockCostMetric],
    right: [bedrockLatencyMetric],
  }),
  new GraphWidget({
    title: 'Generation Step Functions Outcomes (5m)',
    left: [
      generationStateMachine.metricSucceeded({ period: Duration.minutes(5), statistic: 'Sum' }),
      generationStateMachine.metricFailed({ period: Duration.minutes(5), statistic: 'Sum' }),
    ],
  })
);

new Alarm(observabilityStack, 'GenerationWorkflowFailuresAlarm', {
  alarmDescription: 'Triggers when >= 2 museum generation workflows fail within 5 minutes.',
  metric: generationStateMachine.metricFailed({ period: Duration.minutes(5), statistic: 'Sum' }),
  threshold: 1,
  evaluationPeriods: 1,
  comparisonOperator: ComparisonOperator.GREATER_THAN_THRESHOLD,
  treatMissingData: TreatMissingData.NOT_BREACHING,
});

new Alarm(observabilityStack, 'BedrockErrorsAlarm', {
  alarmDescription: 'Triggers when >= 3 Bedrock API errors occur within 5 minutes.',
  metric: bedrockErrorsMetric,
  threshold: 2,
  evaluationPeriods: 1,
  comparisonOperator: ComparisonOperator.GREATER_THAN_THRESHOLD,
  treatMissingData: TreatMissingData.NOT_BREACHING,
});
