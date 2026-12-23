/**
 * Runs a workflow JSON through n8n-core's real execution engine (WorkflowExecute,
 * and the RoutingNode for declarative versions), with HTTP mocked by nock.
 * A slim version of n8n's own NodeTestHarness, which isn't published.
 *
 * Only made-up credentials are used, and real network calls are blocked.
 */
import { ExecutionLifecycleHooks, WorkflowExecute } from 'n8n-core';
import type {
	ICredentialDataDecryptedObject,
	ICredentialType,
	IDataObject,
	IExecuteFunctions,
	IHttpRequestOptions,
	INode,
	INodeExecutionData,
	INodeType,
	INodeTypes,
	IRun,
	IVersionedNodeType,
	IWorkflowBase,
	IWorkflowExecuteAdditionalData,
	Workflow as WorkflowType,
} from 'n8n-workflow';
import { createRunExecutionData, ICredentialsHelper, NodeHelpers, Workflow } from 'n8n-workflow';
import nock from 'nock';

import { h2oGPTeApi } from '../credentials/h2oGPTeApi.credentials';
import { H2oGpTe } from '../nodes/h2oGPTe/H2oGpTe.node';

export const NODE_TYPE = 'n8n-nodes-h2ogpte.h2oGpTe';

/** A made-up API key. Never a real one. */
export const DUMMY_API_KEY = 'dummy-api-key-0000-not-real';
export const DUMMY_SERVER = 'https://h2ogpte.example.com';
export const dummyCredentials = { token: DUMMY_API_KEY, url: `${DUMMY_SERVER}/` };

/** Stands in for n8n-nodes-base's Manual Trigger, which isn't a dependency: it passes its input on. */
class ManualTriggerStandIn implements INodeType {
	description = {
		displayName: 'Manual Trigger',
		name: 'manualTrigger',
		group: ['trigger'],
		version: 1,
		description: 'Stand-in for tests',
		defaults: { name: 'Manual Trigger' },
		inputs: [],
		outputs: ['main'],
		properties: [],
	} as unknown as INodeType['description'];

	async execute(this: IExecuteFunctions): Promise<INodeExecutionData[][]> {
		return [this.getInputData()];
	}
}

const nodeTypeMap: Record<string, INodeType | IVersionedNodeType> = {
	[NODE_TYPE]: new H2oGpTe(),
	'n8n-nodes-base.manualTrigger': new ManualTriggerStandIn(),
};

const nodeTypes: INodeTypes = {
	getByName: (name) => nodeTypeMap[name],
	getByNameAndVersion: (name, version) => NodeHelpers.getVersionedNodeType(nodeTypeMap[name], version),
	getKnownTypes: () => ({}),
};

const credentialTypes: Record<string, ICredentialType> = { h2oGPTeApi: new h2oGPTeApi() };

/** Hands out the test's credentials and applies the credential's generic authentication. */
class TestCredentialsHelper extends ICredentialsHelper {
	constructor(private readonly credentials: Record<string, ICredentialDataDecryptedObject>) {
		super();
	}

	getParentTypes(): string[] {
		return [];
	}

	async authenticate(
		credentials: ICredentialDataDecryptedObject,
		typeName: string,
		requestOptions: IHttpRequestOptions,
		workflow: WorkflowType,
		node: INode,
	): Promise<IHttpRequestOptions> {
		const authenticate = credentialTypes[typeName]?.authenticate;
		if (typeof authenticate === 'function') return await authenticate(credentials, requestOptions);
		if (authenticate?.type !== 'generic') return requestOptions;

		// As n8n does: resolve each header expression with $credentials.
		const headers: IDataObject = { ...(requestOptions.headers as IDataObject) };
		for (const [key, value] of Object.entries(authenticate.properties.headers ?? {})) {
			headers[key] = workflow.expression.getParameterValue(
				value as string,
				null,
				0,
				0,
				node.name,
				[],
				'internal',
				{ $credentials: credentials },
				undefined,
				false,
				credentials,
			) as string;
		}
		return { ...requestOptions, headers };
	}

	async preAuthentication(): Promise<undefined> {
		return undefined;
	}

	async runPreAuthentication(): Promise<undefined> {
		return undefined;
	}

	async getCredentials(): Promise<never> {
		throw new Error('Not used in tests');
	}

	async getDecrypted(
		_additionalData: IWorkflowExecuteAdditionalData,
		_nodeCredentials: unknown,
		type: string,
	): Promise<ICredentialDataDecryptedObject> {
		return this.credentials[type] ?? {};
	}

	async updateCredentials(): Promise<void> {}

	async updateCredentialsOauthTokenData(): Promise<void> {}

	getCredentialsProperties() {
		return credentialTypes.h2oGPTeApi.properties;
	}

	isCredentialUsableByNode(): boolean {
		return true;
	}
}

export type WorkflowJson = Pick<IWorkflowBase, 'nodes' | 'connections' | 'settings' | 'pinData'>;

/** The run's output per node: each item's json (and binary keys), without pairedItem. */
export function outputOf(run: IRun): Record<string, IDataObject[] | { error: string }> {
	const result: Record<string, IDataObject[] | { error: string }> = {};
	for (const [name, runs] of Object.entries(run.data.resultData.runData)) {
		const last = runs[runs.length - 1];
		result[name] = last.error
			? { error: last.error.message }
			: (last.data?.main?.[0] ?? []).map((item) => ({ json: item.json }));
	}
	return result;
}

/**
 * Runs the workflow from its Manual Trigger, with the given credentials. Real
 * network calls fail: every request must be answered by a nock scope.
 */
export async function runWorkflow(
	workflowJson: WorkflowJson,
	credentials: Record<string, ICredentialDataDecryptedObject> = { h2oGPTeApi: dummyCredentials },
): Promise<IRun> {
	const workflow = new Workflow({
		id: 'test',
		nodes: workflowJson.nodes,
		connections: workflowJson.connections,
		nodeTypes,
		settings: workflowJson.settings,
		active: false,
	});

	const hooks = new ExecutionLifecycleHooks('manual', '1', { id: 'test' } as IWorkflowBase);
	let resolveRun: (run: IRun) => void = () => {};
	const finished = new Promise<IRun>((resolve) => (resolveRun = resolve));
	hooks.addHandler('workflowExecuteAfter', (run) => resolveRun(run));

	const additionalData = {
		executionId: '1',
		hooks,
		credentialsHelper: new TestCredentialsHelper(credentials),
		currentNodeParameters: undefined,
		restApiUrl: 'http://localhost/rest',
		instanceBaseUrl: 'http://localhost/',
		webhookBaseUrl: 'http://localhost/webhook',
		webhookWaitingBaseUrl: 'http://localhost/waiting-webhook',
		webhookTestBaseUrl: 'http://localhost/webhook-test',
		formWaitingBaseUrl: 'http://localhost/waiting-form',
		variables: {},
		logAiEvent: () => {},
		setExecutionStatus: () => {},
		sendDataToUI: () => {},
	} as unknown as IWorkflowExecuteAdditionalData;

	const trigger = workflow.getStartNode();
	if (!trigger) throw new Error('The workflow has no start node');
	const runExecutionData = createRunExecutionData({
		executionData: {
			waitingExecutionSource: null,
			nodeExecutionStack: [{ node: trigger, data: { main: [[{ json: {} }]] }, source: null }],
		},
	});

	await new WorkflowExecute(additionalData, 'manual', runExecutionData).processRunExecutionData(workflow);
	return await finished;
}

/** Blocks real network calls for the test file, and checks every mocked call was used. */
export function useNock(): void {
	beforeAll(() => nock.disableNetConnect());
	afterEach(() => {
		const pending = nock.pendingMocks();
		nock.cleanAll();
		expect(pending).toEqual([]);
	});
	afterAll(() => nock.enableNetConnect());
}
