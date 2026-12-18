import assert from 'node:assert';
import test, { it, mock } from 'node:test';
import { createHandler } from './handler.ts';
import { getPrismaClient } from './util/db.ts';
import { dbHost, dbName, dbPort, dbUser } from './util/env.ts';

await test('handler', async () => {
	const getRequest = (body: string) => ({ body });

	const { client: prismaClient } = await getPrismaClient({
		dbHost,
		dbName,
		dbPassword: 'contentaudit',
		dbPort,
		dbUser,
		includeRootCert: true,
	});

	await it('should return a 500 if the audit fails', async () => {
		const errorMessage = 'Audit failed';
		const handler = createHandler(
			mock.fn(() => {
				throw new Error(errorMessage);
			}),
			prismaClient,
		);

		const response = await handler(
			getRequest(JSON.stringify({ url: 'example.com' })),
		);

		assert.deepStrictEqual(response.statusCode, 500);
		assert.partialDeepStrictEqual(JSON.parse(response.body), {
			status: 'error',
			message: errorMessage,
		});
	});

	await it('should return a 400 given unparseable JSON as input', async () => {
		const handler = createHandler(mock.fn(), prismaClient);

		const response = await handler(getRequest('asdf'));

		assert.deepStrictEqual(response.statusCode, 400);
		assert.partialDeepStrictEqual(JSON.parse(response.body), {
			status: 'error',
			message: 'Unexpected token \'a\', "asdf" is not valid JSON',
		});
	});

	await it('should return a 400 given an incorrect payload as input', async () => {
		const handler = createHandler(mock.fn(), prismaClient);

		const response = await handler(
			getRequest(JSON.stringify({ incorrect: 'input' })),
		);

		const responseBody: unknown = JSON.parse(response.body);
		assert(responseBody && typeof responseBody === 'object');
		assert(
			'message' in responseBody && typeof responseBody.message === 'string',
		);
		const responseMessage: unknown = JSON.parse(responseBody.message);

		assert.equal(response.statusCode, 400);
		assert.partialDeepStrictEqual(responseBody, { status: 'error' });
		assert.deepEqual(responseMessage, [
			{
				code: 'invalid_type',
				expected: 'string',
				received: 'undefined',
				path: ['url'],
				message: 'Required',
			},
		]);
	});

	await it('should return a 200 if the audit succeeds', async () => {
		const handler = createHandler(mock.fn(), prismaClient);

		const response = await handler(
			getRequest(JSON.stringify({ url: 'example.com' })),
		);

		const expectedReponse = {
			statusCode: 200,
			body: JSON.stringify({
				status: 'ok',
				data: 'Run complete',
			}),
		};

		assert.deepStrictEqual(response, expectedReponse);
	});
});
