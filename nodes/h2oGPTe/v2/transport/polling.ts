import type { IDataObject, IExecuteFunctions, INodeProperties, JsonObject } from 'n8n-workflow';
import { NodeApiError, NodeOperationError, sleep as n8nSleep } from 'n8n-workflow';

import { itemSuffix } from './errors';
import { apiRequest } from './index';

/** The SDK's backoff (`_wait_for_completion`): 0.1 s, ×1.4 each time, at most 1 s. */
const INITIAL_DELAY_MS = 100;
const BACKOFF_FACTOR = 1.4;
const MAX_DELAY_MS = 1000;

export const DEFAULT_TIMEOUT_SECONDS = 3600;

/** The Timeout option, for every operation that waits for an h2oGPTe job. */
export const timeoutOption: INodeProperties = {
	displayName: 'Timeout',
	name: 'timeout',
	type: 'number',
	typeOptions: { minValue: 1 },
	default: DEFAULT_TIMEOUT_SECONDS,
	description:
		'How many seconds to wait for h2oGPTe to finish. If it takes longer, the job keeps running in h2oGPTe.',
};

export interface WaitOptions {
	timeoutSeconds: number;
	itemIndex: number;
	/** For tests: replaces n8n's sleep. */
	sleep?: (ms: number) => Promise<void>;
	/** For tests: replaces Date.now. */
	now?: () => number;
}

function stopIfCancelled(context: IExecuteFunctions, jobId: string, itemIndex: number) {
	if (context.getExecutionCancelSignal()?.aborted) {
		throw new NodeOperationError(
			context.getNode(),
			`The execution was stopped while waiting for the h2oGPTe job${itemSuffix(itemIndex)}`,
			{ description: `The job is still running in h2oGPTe (job ID ${jobId})`, itemIndex },
		);
	}
}

/**
 * What a job error keeps of the job. Not its `status`: NodeApiError would read
 * that as an HTTP status code.
 */
function jobSummary(jobId: string, job: IDataObject): JsonObject {
	return {
		job_id: jobId,
		overall_status: job.overall_status ?? null,
		errors: (job.errors as JsonObject['errors']) ?? [],
	} as JsonObject;
}

/**
 * Polls GET /jobs/{job_id} until the job completes, like the SDK. The timeout is
 * wall-clock from the start of waiting. On timeout or cancel the job is left
 * running in h2oGPTe; nothing is sent to cancel it.
 */
export async function waitForJob(
	this: IExecuteFunctions,
	jobId: string,
	{ timeoutSeconds, itemIndex, sleep = n8nSleep, now = () => Date.now() }: WaitOptions,
): Promise<IDataObject> {
	const deadline = now() + timeoutSeconds * 1000;
	let delay = INITIAL_DELAY_MS;

	for (;;) {
		stopIfCancelled(this, jobId, itemIndex);
		const job = (await apiRequest.call(this, 'GET', `/jobs/${encodeURIComponent(jobId)}`, {
			// As the SDK does: polls don't count as API key calls.
			headers: { 'X-H2OGPTE-Internal-Poll': 'true' },
			itemIndex,
			notFound: `the job ${jobId}`,
		})) as IDataObject;

		const status = job.overall_status;
		if (status === 'completed') return job;
		if (status === 'failed') {
			const reasons = Array.isArray(job.errors) ? job.errors.map(String).join('; ') : '';
			throw new NodeApiError(this.getNode(), jobSummary(jobId, job), {
				message: `The h2oGPTe job didn't finish: ${reasons || 'no reason given'}${itemSuffix(itemIndex)}`,
				description: `h2oGPTe stopped the job (job ID ${jobId}). Check the file and the collection in h2oGPTe, then run the node again`,
				itemIndex,
			});
		}
		if (status === 'canceled') {
			const by = typeof job.canceled_by === 'string' && job.canceled_by ? ` by ${job.canceled_by}` : '';
			const reason =
				typeof job.cancel_reason === 'string' && job.cancel_reason
					? `Reason given: ${job.cancel_reason}. `
					: '';
			throw new NodeApiError(this.getNode(), jobSummary(jobId, job), {
				message: `The h2oGPTe job was canceled${by}${itemSuffix(itemIndex)}`,
				description: `${reason}Run the node again to start a new job (job ID ${jobId})`,
				itemIndex,
			});
		}

		const remaining = deadline - now();
		if (remaining <= 0) {
			throw new NodeOperationError(
				this.getNode(),
				`The h2oGPTe job is still running after the ${timeoutSeconds}-second Timeout${itemSuffix(itemIndex)}`,
				{
					description: `The job is still running in h2oGPTe (job ID ${jobId}). To wait longer, increase 'Timeout' under Options.`,
					itemIndex,
				},
			);
		}

		stopIfCancelled(this, jobId, itemIndex);
		await sleep(Math.min(Math.round(delay), remaining));
		delay = Math.min(MAX_DELAY_MS, delay * BACKOFF_FACTOR);
	}
}
