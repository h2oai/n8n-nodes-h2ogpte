import { NodeApiError, NodeOperationError } from 'n8n-workflow';

import { DEFAULT_TIMEOUT_SECONDS, timeoutOption, waitForJob } from '../../nodes/h2oGPTe/v2/transport/polling';
import { BANNED_WORDS, fakeClock, fakeContext } from './context';

const job = (overall_status: string, extra: Record<string, unknown> = {}) => ({
	statusCode: 200,
	body: { id: 'job-1', overall_status, progress: 0.5, errors: [], ...extra },
});

let fake: ReturnType<typeof fakeClock>;
beforeEach(() => {
	fake = fakeClock();
});
/** The wait options, with the fake clock injected. */
const wait = (timeoutSeconds: number, itemIndex: number) => ({
	timeoutSeconds,
	itemIndex,
	sleep: fake.sleep,
	now: fake.now,
});

describe('waitForJob', () => {
	it('polls GET /jobs/{job_id} with the internal-poll header until the job completes', async () => {
		const { context, requests } = fakeContext({
			responses: [job('scheduled'), job('running'), job('completed', { progress: 1 })],
		});

		const finished = await waitForJob.call(context, 'job-1', wait(60, 0));

		expect(finished).toMatchObject({ id: 'job-1', overall_status: 'completed' });
		expect(requests.map((r) => `${r.options.method} ${r.options.url}`)).toEqual([
			'GET /jobs/job-1',
			'GET /jobs/job-1',
			'GET /jobs/job-1',
		]);
		expect(requests[0].options.headers).toMatchObject({ 'X-H2OGPTE-Internal-Poll': 'true' });
	});

	it("uses the SDK's backoff: 0.1 s, ×1.4 each time, at most 1 s", async () => {
		const running = Array.from({ length: 9 }, () => job('running'));
		const { context } = fakeContext({ responses: [...running, job('completed')] });

		await waitForJob.call(context, 'job-1', wait(60, 0));

		expect(fake.sleeps).toEqual([100, 140, 196, 274, 384, 538, 753, 1000, 1000]);
	});

	it('throws a NodeApiError with the job errors when the job fails', async () => {
		const { context } = fakeContext({
			responses: [job('running'), job('failed', { errors: ['hello.txt: unsupported content'] })],
		});

		const thrown = (await waitForJob
			.call(context, 'job-1', wait(60, 2))
			.catch((caught: unknown) => caught)) as NodeApiError;

		expect(thrown).toBeInstanceOf(NodeApiError);
		expect(thrown.message).toBe("The h2oGPTe job didn't finish: hello.txt: unsupported content [item 2]");
		expect(thrown.description).toMatch(/job ID job-1/);
		expect(thrown.message).not.toMatch(BANNED_WORDS);
		expect(thrown.description ?? '').not.toMatch(BANNED_WORDS);
		// The job's status isn't an HTTP status (trial A6 showed httpCode "failed").
		expect(thrown.httpCode).toBeNull();
	});

	it('throws when the job was canceled in h2oGPTe, naming who canceled it', async () => {
		const { context } = fakeContext({
			responses: [job('canceled', { canceled_by: 'jane.doe', cancel_reason: 'Not needed' })],
		});

		const thrown = (await waitForJob
			.call(context, 'job-1', wait(60, 0))
			.catch((caught: unknown) => caught)) as NodeApiError;

		expect(thrown).toBeInstanceOf(NodeApiError);
		expect(thrown.message).toBe('The h2oGPTe job was canceled by jane.doe [item 0]');
		expect(thrown.description).toMatch(/Not needed/);
		expect(thrown.httpCode).toBeNull();
		expect(thrown.message).not.toMatch(BANNED_WORDS);
		expect(thrown.description ?? '').not.toMatch(BANNED_WORDS);
	});

	it('says only that the job was canceled when h2oGPTe gives no name or reason', async () => {
		const { context } = fakeContext({ responses: [job('canceled')] });
		const thrown = (await waitForJob
			.call(context, 'job-1', wait(60, 0))
			.catch((caught: unknown) => caught)) as NodeApiError;
		expect(thrown.message).toBe('The h2oGPTe job was canceled [item 0]');
	});

	it('stops at the Timeout (wall-clock), says the job is still running and suggests a longer Timeout', async () => {
		const forever = Array.from({ length: 100 }, () => job('running'));
		const { context, requests } = fakeContext({ responses: forever });

		const thrown = (await waitForJob
			.call(context, 'job-1', wait(5, 1))
			.catch((caught: unknown) => caught)) as NodeOperationError;

		expect(thrown).toBeInstanceOf(NodeOperationError);
		expect(thrown.message).toBe('The h2oGPTe job is still running after the 5-second Timeout [item 1]');
		expect(thrown.description).toMatch(/still running in h2oGPTe/);
		expect(thrown.description).toMatch(/increase 'Timeout'/);
		expect(thrown.description).toMatch(/job-1/);
		expect(thrown.message).not.toMatch(BANNED_WORDS);
		expect(thrown.description ?? '').not.toMatch(BANNED_WORDS);
		// Never waits past the timeout, and sends nothing to cancel the job.
		expect(fake.sleeps.reduce((a, b) => a + b, 0)).toBe(5000);
		expect(requests.every((r) => r.options.method === 'GET')).toBe(true);
	});

	it('stops polling as soon as the execution is cancelled, and leaves the job running', async () => {
		const forever = Array.from({ length: 100 }, () => job('running'));
		const { context, requests, cancel } = fakeContext({ responses: forever });
		fake = fakeClock((ms) => {
			if (fake.sleeps.length === 3) cancel();
			return ms;
		});

		const thrown = (await waitForJob
			.call(context, 'job-1', wait(3600, 0))
			.catch((caught: unknown) => caught)) as NodeOperationError;

		expect(thrown).toBeInstanceOf(NodeOperationError);
		expect(thrown.message).toBe('The execution was stopped while waiting for the h2oGPTe job [item 0]');
		expect(thrown.description).toMatch(/still running in h2oGPTe/);
		// 3 polls, 3 sleeps; the cancel during the third sleep stops the fourth poll.
		expect(requests).toHaveLength(3);
		expect(requests.every((r) => r.options.method === 'GET')).toBe(true);
	});

	it('does not poll at all when the execution is already cancelled', async () => {
		const { context, requests, cancel } = fakeContext({ responses: [job('running')] });
		cancel();

		await expect(waitForJob.call(context, 'job-1', wait(60, 0))).rejects.toThrow(
			/execution was stopped/,
		);
		expect(requests).toHaveLength(0);
	});
});

describe('the Timeout option', () => {
	it('is a number of seconds, default 3600, at least 1, with a description that says the job keeps running', () => {
		expect(DEFAULT_TIMEOUT_SECONDS).toBe(3600);
		expect(timeoutOption).toMatchObject({
			displayName: 'Timeout',
			name: 'timeout',
			type: 'number',
			default: 3600,
			typeOptions: { minValue: 1 },
		});
		expect(timeoutOption.description).toMatch(/seconds/);
		expect(timeoutOption.description).toMatch(/keeps running in h2oGPTe/);
		expect(timeoutOption.description).not.toMatch(BANNED_WORDS);
	});
});
