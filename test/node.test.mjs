import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');

const pkgEntry = require(path.join(ROOT_DIR, 'index.js'));
const { TwitterApiIo } = require(
	path.join(ROOT_DIR, 'dist/nodes/TwitterApiIo/TwitterApiIo.node.js'),
);
const { TwitterApiIoApi } = require(
	path.join(ROOT_DIR, 'dist/credentials/TwitterApiIoApi.credentials.js'),
);

function createExecutionContext({
	items = [{ json: {} }],
	paramsByItem = [{}],
	continueOnFail = false,
	mockResponse = { status: 'success', data: { ok: true } },
	shouldReject = null,
}) {
	const capturedCalls = [];

	const context = {
		getInputData() {
			return items;
		},
		getNodeParameter(name, itemIndex, fallbackValue) {
			const itemParams = paramsByItem[itemIndex] ?? paramsByItem[0] ?? {};
			if (Object.prototype.hasOwnProperty.call(itemParams, name)) {
				return itemParams[name];
			}
			return fallbackValue;
		},
		continueOnFail() {
			return continueOnFail;
		},
		helpers: {
			async httpRequestWithAuthentication(credentialType, requestOptions) {
				capturedCalls.push({ credentialType, requestOptions });
				if (shouldReject) {
					throw shouldReject;
				}
				return typeof mockResponse === 'function'
					? mockResponse(credentialType, requestOptions)
					: mockResponse;
			},
		},
	};

	return { context, capturedCalls };
}

test('dist artifacts, root index exports, and SVG icon exist and instantiate cleanly', () => {
	const node = new TwitterApiIo();
	const cred = new TwitterApiIoApi();

	assert.equal(pkgEntry.TwitterApiIo, TwitterApiIo);
	assert.equal(pkgEntry.TwitterApiIoApi, TwitterApiIoApi);
	assert.ok(
		fs.existsSync(path.join(ROOT_DIR, 'dist/nodes/TwitterApiIo/twitterapi.svg')),
		'Expected twitterapi.svg in dist/nodes/TwitterApiIo/',
	);

	assert.equal(node.description.name, 'twitterApiIo');
	assert.equal(node.description.usableAsTool, true);
	assert.deepEqual(node.description.inputs, ['main']);
	assert.deepEqual(node.description.outputs, ['main']);
	assert.deepEqual(node.description.credentials, [
		{ name: 'twitterApiIoApi', required: true },
	]);

	assert.equal(cred.name, 'twitterApiIoApi');
	assert.equal(cred.authenticate.type, 'generic');
	assert.equal(
		cred.authenticate.properties.headers['X-API-Key'],
		'={{$credentials.apiKey}}',
	);
	assert.deepEqual(cred.test, {
		request: {
			baseURL: 'https://api.twitterapi.io',
			url: '/twitter/user/info',
			method: 'GET',
			qs: { userName: 'elonmusk' },
		},
	});
});

test('Tweet -> Advanced Search builds exact /twitter/tweet/advanced_search request with and without cursor', async () => {
	const node = new TwitterApiIo();

	// Page 1 (empty cursor omitted)
	{
		const { context, capturedCalls } = createExecutionContext({
			paramsByItem: [
				{
					resource: 'tweet',
					operation: 'advancedSearch',
					query: '  "AI agents" -filter:replies  ',
					queryType: 'Latest',
					cursor: '',
				},
			],
			mockResponse: { tweets: [{ id: '1' }], has_next_page: true, next_cursor: 'cur_2' },
		});

		const output = await node.execute.call(context);
		assert.equal(capturedCalls.length, 1);
		assert.equal(capturedCalls[0].credentialType, 'twitterApiIoApi');
		assert.deepEqual(capturedCalls[0].requestOptions, {
			method: 'GET',
			url: 'https://api.twitterapi.io/twitter/tweet/advanced_search',
			qs: {
				query: '"AI agents" -filter:replies',
				queryType: 'Latest',
			},
			headers: {
				Accept: 'application/json',
				'X-Client-Source': 'n8n-nodes-twitterapi/1.1.0',
			},
			json: true,
		});
		assert.deepEqual(output, [
			[
				{
					json: { tweets: [{ id: '1' }], has_next_page: true, next_cursor: 'cur_2' },
					pairedItem: { item: 0 },
				},
			],
		]);
	}

	// Page 2 (with cursor & Top sort)
	{
		const { context, capturedCalls } = createExecutionContext({
			paramsByItem: [
				{
					resource: 'tweet',
					operation: 'advancedSearch',
					query: 'from:NASA',
					queryType: 'Top',
					cursor: '  cur_2  ',
				},
			],
		});

		await node.execute.call(context);
		assert.deepEqual(capturedCalls[0].requestOptions.qs, {
			query: 'from:NASA',
			queryType: 'Top',
			cursor: 'cur_2',
		});
	}
});

test('Tweet -> Get Tweets by IDs builds exact /twitter/tweets request and normalizes status URLs', async () => {
	const node = new TwitterApiIo();
	const { context, capturedCalls } = createExecutionContext({
		paramsByItem: [
			{
				resource: 'tweet',
				operation: 'getByIds',
				tweet_ids:
					'1846987139428634858, https://x.com/elonmusk/status/1866332309399781537?s=20',
			},
		],
	});

	await node.execute.call(context);
	assert.equal(capturedCalls.length, 1);
	assert.equal(
		capturedCalls[0].requestOptions.url,
		'https://api.twitterapi.io/twitter/tweets',
	);
	assert.equal(capturedCalls[0].requestOptions.method, 'GET');
	assert.deepEqual(capturedCalls[0].requestOptions.qs, {
		tweet_ids: '1846987139428634858,1866332309399781537',
	});
	assert.equal(
		capturedCalls[0].requestOptions.headers['X-Client-Source'],
		'n8n-nodes-twitterapi/1.1.0',
	);
});

test('Tweet -> Get Tweet Replies builds exact /twitter/tweet/replies request', async () => {
	const node = new TwitterApiIo();
	const { context, capturedCalls } = createExecutionContext({
		paramsByItem: [
			{
				resource: 'tweet',
				operation: 'getReplies',
				tweetId: 'https://twitter.com/i/web/status/1846987139428634858',
				cursor: 'rep_cursor_1',
			},
		],
	});

	await node.execute.call(context);
	assert.equal(capturedCalls.length, 1);
	assert.equal(
		capturedCalls[0].requestOptions.url,
		'https://api.twitterapi.io/twitter/tweet/replies',
	);
	assert.equal(capturedCalls[0].requestOptions.method, 'GET');
	assert.deepEqual(capturedCalls[0].requestOptions.qs, {
		tweetId: '1846987139428634858',
		cursor: 'rep_cursor_1',
	});
	assert.equal(
		capturedCalls[0].requestOptions.headers['X-Client-Source'],
		'n8n-nodes-twitterapi/1.1.0',
	);
});

test('User -> Get Profile by Username builds exact /twitter/user/info request', async () => {
	const node = new TwitterApiIo();
	const { context, capturedCalls } = createExecutionContext({
		paramsByItem: [
			{
				resource: 'user',
				operation: 'getProfile',
				userName: '@elonmusk',
			},
		],
	});

	await node.execute.call(context);
	assert.equal(capturedCalls.length, 1);
	assert.equal(
		capturedCalls[0].requestOptions.url,
		'https://api.twitterapi.io/twitter/user/info',
	);
	assert.equal(capturedCalls[0].requestOptions.method, 'GET');
	assert.deepEqual(capturedCalls[0].requestOptions.qs, {
		userName: 'elonmusk',
	});
	assert.equal(
		capturedCalls[0].requestOptions.headers['X-Client-Source'],
		'n8n-nodes-twitterapi/1.1.0',
	);
});

test('User -> Get User Last Tweets builds exact /twitter/user/last_tweets request', async () => {
	const node = new TwitterApiIo();
	const { context, capturedCalls } = createExecutionContext({
		paramsByItem: [
			{
				resource: 'user',
				operation: 'getLastTweets',
				userName: 'https://x.com/NASA',
				includeReplies: true,
				cursor: 'tl_cursor_9',
			},
		],
	});

	await node.execute.call(context);
	assert.equal(capturedCalls.length, 1);
	assert.equal(
		capturedCalls[0].requestOptions.url,
		'https://api.twitterapi.io/twitter/user/last_tweets',
	);
	assert.equal(capturedCalls[0].requestOptions.method, 'GET');
	assert.deepEqual(capturedCalls[0].requestOptions.qs, {
		userName: 'NASA',
		includeReplies: true,
		cursor: 'tl_cursor_9',
	});
	assert.equal(
		capturedCalls[0].requestOptions.headers['X-Client-Source'],
		'n8n-nodes-twitterapi/1.1.0',
	);
});

test('User -> Get Followers builds exact /twitter/user/followers request', async () => {
	const node = new TwitterApiIo();
	const { context, capturedCalls } = createExecutionContext({
		paramsByItem: [
			{
				resource: 'user',
				operation: 'getFollowers',
				userName: 'elonmusk',
				cursor: 'fol_cursor_1',
			},
		],
	});

	await node.execute.call(context);
	assert.equal(capturedCalls.length, 1);
	assert.equal(
		capturedCalls[0].requestOptions.url,
		'https://api.twitterapi.io/twitter/user/followers',
	);
	assert.equal(capturedCalls[0].requestOptions.method, 'GET');
	assert.deepEqual(capturedCalls[0].requestOptions.qs, {
		userName: 'elonmusk',
		cursor: 'fol_cursor_1',
	});
	assert.equal(
		capturedCalls[0].requestOptions.headers['X-Client-Source'],
		'n8n-nodes-twitterapi/1.1.0',
	);
});

test('User -> Get Followings builds exact /twitter/user/followings request', async () => {
	const node = new TwitterApiIo();
	const { context, capturedCalls } = createExecutionContext({
		paramsByItem: [
			{
				resource: 'user',
				operation: 'getFollowings',
				userName: 'elonmusk',
				cursor: '',
			},
		],
	});

	await node.execute.call(context);
	assert.equal(capturedCalls.length, 1);
	assert.equal(
		capturedCalls[0].requestOptions.url,
		'https://api.twitterapi.io/twitter/user/followings',
	);
	assert.equal(capturedCalls[0].requestOptions.method, 'GET');
	assert.deepEqual(capturedCalls[0].requestOptions.qs, {
		userName: 'elonmusk',
	});
	assert.equal(
		capturedCalls[0].requestOptions.headers['X-Client-Source'],
		'n8n-nodes-twitterapi/1.1.0',
	);
});

test('Trend -> Get Trends builds exact /twitter/trends request with default Worldwide WOEID 1', async () => {
	const node = new TwitterApiIo();
	const { context, capturedCalls } = createExecutionContext({
		paramsByItem: [
			{
				resource: 'trend',
				operation: 'getTrends',
				woeid: 1,
			},
		],
	});

	await node.execute.call(context);
	assert.equal(capturedCalls.length, 1);
	assert.equal(
		capturedCalls[0].requestOptions.url,
		'https://api.twitterapi.io/twitter/trends',
	);
	assert.equal(capturedCalls[0].requestOptions.method, 'GET');
	assert.deepEqual(capturedCalls[0].requestOptions.qs, {
		woeid: 1,
	});
	assert.equal(
		capturedCalls[0].requestOptions.headers['X-Client-Source'],
		'n8n-nodes-twitterapi/1.1.0',
	);
});

test('supports multi-item pairedItem tracking and continueOnFail error handling', async () => {
	const node = new TwitterApiIo();

	// With continueOnFail = true, item 0 fails validation and item 1 succeeds
	const { context } = createExecutionContext({
		items: [{ json: {} }, { json: {} }],
		paramsByItem: [
			{
				resource: 'tweet',
				operation: 'advancedSearch',
				query: '   ',
			},
			{
				resource: 'trend',
				operation: 'getTrends',
				woeid: 23424977,
			},
		],
		continueOnFail: true,
		mockResponse: { trends: [{ name: '#AI' }] },
	});

	const [results] = await node.execute.call(context);
	assert.equal(results.length, 2);
	assert.deepEqual(results[0].pairedItem, { item: 0 });
	assert.match(String(results[0].json.error), /"query" is required/);
	assert.deepEqual(results[1], {
		json: { trends: [{ name: '#AI' }] },
		pairedItem: { item: 1 },
	});

	// With continueOnFail = false, upstream failure throws cleanly
	const failing = createExecutionContext({
		paramsByItem: [{ resource: 'trend', operation: 'getTrends', woeid: 1 }],
		continueOnFail: false,
		shouldReject: new Error('HTTP 401 Unauthorized'),
	});

	await assert.rejects(() => node.execute.call(failing.context), /HTTP 401 Unauthorized/);
});
