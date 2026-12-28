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
import { Duration, RemovalPolicy } from 'aws-cdk-lib';
import { AttributeType, BillingMode, Table } from 'aws-cdk-lib/aws-dynamodb';
import { LogGroup, RetentionDays } from 'aws-cdk-lib/aws-logs';
import { DefinitionBody, JsonPath, LogLevel, StateMachine, StateMachineType, TaskInput, Chain, Fail } from 'aws-cdk-lib/aws-stepfunctions';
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
backend.generateButterflyBranch.resources.lambda.addToRolePolicy(bedrockPolicy);
backend.generateLifeTimeline.resources.lambda.addToRolePolicy(bedrockPolicy);
backend.chatWhatIf.resources.lambda.addToRolePolicy(bedrockPolicy);

const generationFunctionsStack = backend.generationPipeline.resources.lambda.stack;
const generationJobsTable = new Table(generationFunctionsStack, 'GenerationJobsTable', {
  partitionKey: { name: 'userId', type: AttributeType.STRING },
  sortKey: { name: 'jobId', type: AttributeType.STRING },
  billingMode: BillingMode.PAY_PER_REQUEST,
  removalPolicy: RemovalPolicy.RETAIN,
});
generationJobsTable.grantReadWriteData(backend.generationJobs.resources.lambda);
generationJobsTable.grantReadWriteData(backend.generationPipeline.resources.lambda);
backend.generationJobs.addEnvironment('GENERATION_JOBS_TABLE_NAME', generationJobsTable.tableName);
backend.generationPipeline.addEnvironment('GENERATION_JOBS_TABLE_NAME', generationJobsTable.tableName);

const pipelineLambda = backend.generationPipeline.resources.lambda;
const generationWorkflowStack = backend.createStack('MuseumGenerationWorkflow');
const invokeMuseumStage = new LambdaInvoke(generationWorkflowStack, 'GenerateMuseumContent', {
  lambdaFunction: pipelineLambda,
  payload: TaskInput.fromObject({ operation: 'generate', jobId: JsonPath.stringAt('$.jobId'), userId: JsonPath.stringAt('$.userId') }),
  resultPath: '$.stageResult',
  timeout: Duration.minutes(8),
});
const invokeTimelineStage = new LambdaInvoke(generationWorkflowStack, 'GenerateLifeTimelines', {
  lambdaFunction: pipelineLambda,
  payload: TaskInput.fromObject({ operation: 'timelines', jobId: JsonPath.stringAt('$.jobId'), userId: JsonPath.stringAt('$.userId') }),
  resultPath: '$.stageResult',
  timeout: Duration.minutes(18),
});
const invokeCompletion = new LambdaInvoke(generationWorkflowStack, 'CompleteMuseumGeneration', {
  lambdaFunction: pipelineLambda,
  payload: TaskInput.fromObject({ operation: 'complete', jobId: JsonPath.stringAt('$.jobId'), userId: JsonPath.stringAt('$.userId') }),
  resultPath: '$.stageResult',
});
const invokeValidation = new LambdaInvoke(generationWorkflowStack, 'ValidateGenerationRequest', {
  lambdaFunction: pipelineLambda,
  payload: TaskInput.fromObject({ operation: 'validate', jobId: JsonPath.stringAt('$.jobId'), userId: JsonPath.stringAt('$.userId') }),
  resultPath: '$.stageResult',
});
const markFailed = new LambdaInvoke(generationWorkflowStack, 'MarkGenerationFailed', {
  lambdaFunction: pipelineLambda,
  payload: TaskInput.fromObject({
    operation: 'fail', jobId: JsonPath.stringAt('$.jobId'), userId: JsonPath.stringAt('$.userId'),
    error: { Error: JsonPath.stringAt('$.failure.Error'), Cause: JsonPath.stringAt('$.failure.Cause') },
  }),
  resultPath: '$.failureRecorded',
});
const workflowFailed = new Fail(generationWorkflowStack, 'GenerationFailed', { error: 'MuseumGenerationFailed', cause: 'The generation job has been marked as failed.' });
markFailed.next(workflowFailed);

const attachFailureHandling = (task: LambdaInvoke) => task
  .addRetry({ errors: ['Lambda.ServiceException', 'Lambda.AWSLambdaException', 'Lambda.SdkClientException', 'Lambda.TooManyRequestsException', 'Lambda.Unknown', 'States.TaskFailed', 'States.Timeout'], interval: Duration.seconds(2), backoffRate: 2, maxAttempts: 3 })
  .addCatch(markFailed, { errors: ['States.ALL'], resultPath: '$.failure' });

const definition = attachFailureHandling(invokeValidation)
  .next(attachFailureHandling(invokeMuseumStage))
  .next(attachFailureHandling(invokeTimelineStage))
  .next(attachFailureHandling(invokeCompletion));
const stateMachineLogs = new LogGroup(generationWorkflowStack, 'GenerationStateMachineLogs', {
  retention: RetentionDays.ONE_MONTH,
  removalPolicy: RemovalPolicy.RETAIN,
});
const generationStateMachine = new StateMachine(generationWorkflowStack, 'MuseumGenerationStateMachine', {
  stateMachineType: StateMachineType.STANDARD,
  definitionBody: DefinitionBody.fromChainable(Chain.start(definition)),
  timeout: Duration.minutes(30),
  logs: { destination: stateMachineLogs, level: LogLevel.ERROR, includeExecutionData: false },
});
const generationStateMachineArn = generationStateMachine.stateMachineArn;
backend.generationJobs.resources.lambda.addToRolePolicy(new PolicyStatement({
  actions: ['states:StartExecution'],
  resources: [generationStateMachineArn],
}));
backend.generationJobs.addEnvironment('GENERATION_STATE_MACHINE_ARN', generationStateMachineArn);
backend.generationPipeline.addEnvironment('GENERATE_MUSEUM_FUNCTION_NAME', backend.generateMuseum.resources.lambda.functionName);
backend.generationPipeline.addEnvironment('GENERATE_LIFE_TIMELINE_FUNCTION_NAME', backend.generateLifeTimeline.resources.lambda.functionName);
backend.generateMuseum.resources.lambda.grantInvoke(backend.generationPipeline.resources.lambda);
backend.generateLifeTimeline.resources.lambda.grantInvoke(backend.generationPipeline.resources.lambda);

const memoryStack = backend.createStack('AlternateSelfMemory');
const personaMemoryTable = new Table(memoryStack, 'PersonaMemoryTable', {
  partitionKey: { name: 'scopeKey', type: AttributeType.STRING },
  sortKey: { name: 'memoryKey', type: AttributeType.STRING },
  billingMode: BillingMode.PAY_PER_REQUEST,
  removalPolicy: RemovalPolicy.RETAIN,
});
personaMemoryTable.grantReadWriteData(backend.chatAlternateSelf.resources.lambda);
backend.chatAlternateSelf.addEnvironment('PERSONA_MEMORY_TABLE_NAME', personaMemoryTable.tableName);
