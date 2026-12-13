import type {
	IDataObject,
	IExecuteFunctions,
	IHttpRequestOptions,
	INodeExecutionData,
	INodeType,
	INodeTypeDescription,
} from 'n8n-workflow';

const API_BASE_URL = 'https://api.twitterapi.io';
const CLIENT_SOURCE = 'n8n-nodes-twitterapi/1.1.0';
const MAX_BATCH_TWEET_IDS = 50;

function normalizeUserName(raw: string): string {
	const trimmed = raw.trim();
	if (!trimmed) {
		throw new Error('TwitterAPI.io: "userName" is required and cannot be empty.');
	}

	const urlMatch = trimmed.match(
		/^https?:\/\/(?:www\.)?(?:x|twitter)\.com\/([A-Za-z0-9_]{1,15})(?:[/?#]|$)/i,
	);
	if (urlMatch && urlMatch[1]) {
		return urlMatch[1];
	}

	const cleaned = trimmed.replace(/^@+/, '').trim();
	if (!cleaned) {
		throw new Error('TwitterAPI.io: "userName" must include a valid X handle.');
	}
	return cleaned;
}

function normalizeSingleTweetId(raw: string): string {
	const trimmed = raw.trim();
	if (!trimmed) {
		throw new Error('TwitterAPI.io: Tweet ID cannot be empty.');
	}

	const statusMatch = trimmed.match(/\/status(?:es)?\/(\d+)/i);
	if (statusMatch && statusMatch[1]) {
		return statusMatch[1];
	}

	return trimmed;
}

function normalizeTweetIds(raw: string): string {
	const tokens = raw
		.split(/[\s,]+/)
		.map((part) => part.trim())
		.filter(Boolean)
		.map((part) => normalizeSingleTweetId(part));

	if (tokens.length === 0) {
		throw new Error(
			'TwitterAPI.io: "tweet_ids" requires at least one tweet ID (comma-separated, up to 50).',
		);
	}
	if (tokens.length > MAX_BATCH_TWEET_IDS) {
		throw new Error(
			`TwitterAPI.io: "tweet_ids" supports at most ${MAX_BATCH_TWEET_IDS} IDs per request (received ${tokens.length}).`,
		);
	}

	return tokens.join(',');
}

function appendCursor(qs: IDataObject, rawCursor: unknown): void {
	if (typeof rawCursor === 'string') {
		const trimmed = rawCursor.trim();
		if (trimmed.length > 0) {
			qs.cursor = trimmed;
		}
	}
}

export class TwitterApiIo implements INodeType {
	description: INodeTypeDescription = {
		displayName: 'TwitterAPI.io',
		name: 'twitterApiIo',
		icon: 'file:twitterapi.svg',
		group: ['transform'],
		version: 1,
		subtitle: '={{$parameter["resource"] + ": " + $parameter["operation"]}}',
		description:
			'Query real-time X/Twitter advanced search, user profiles, timelines, followers, replies, and trends via TwitterAPI.io (<200ms avg latency)',
		defaults: {
			name: 'TwitterAPI.io',
		},
		inputs: ['main'],
		outputs: ['main'],
		usableAsTool: true,
		credentials: [
			{
				name: 'twitterApiIoApi',
				required: true,
			},
		],
		properties: [
			{
				displayName: 'Resource',
				name: 'resource',
				type: 'options',
				noDataExpression: true,
				options: [
					{
						name: 'Tweet',
						value: 'tweet',
						description: 'Search tweets, retrieve tweets by IDs, or fetch tweet replies',
					},
					{
						name: 'User',
						value: 'user',
						description: 'Fetch user profiles, latest tweets, followers, or followings',
					},
					{
						name: 'Trend',
						value: 'trend',
						description: 'Retrieve trending X topics for a location (WOEID)',
					},
				],
				default: 'tweet',
			},
			// -----------------------------------------------------------------
			// Operations: Tweet
			// -----------------------------------------------------------------
			{
				displayName: 'Operation',
				name: 'operation',
				type: 'options',
				noDataExpression: true,
				displayOptions: {
					show: {
						resource: ['tweet'],
					},
				},
				options: [
					{
						name: 'Advanced Search',
						value: 'advancedSearch',
						action: 'Advanced search tweets',
						description:
							'Search tweets using keywords, boolean operators, and filters (/twitter/tweet/advanced_search)',
					},
					{
						name: 'Get Tweets by IDs',
						value: 'getByIds',
						action: 'Get tweets by IDs',
						description:
							'Fetch up to 50 tweets by comma-separated IDs (/twitter/tweets)',
					},
					{
						name: 'Get Tweet Replies',
						value: 'getReplies',
						action: 'Get tweet replies',
						description:
							'Fetch replies to an original tweet with cursor pagination (/twitter/tweet/replies)',
					},
				],
				default: 'advancedSearch',
			},
			// -----------------------------------------------------------------
			// Operations: User
			// -----------------------------------------------------------------
			{
				displayName: 'Operation',
				name: 'operation',
				type: 'options',
				noDataExpression: true,
				displayOptions: {
					show: {
						resource: ['user'],
					},
				},
				options: [
					{
						name: 'Get Profile by Username',
						value: 'getProfile',
						action: 'Get user profile by username',
						description:
							'Fetch an X user profile including bio, follower counts, and verification (/twitter/user/info)',
					},
					{
						name: 'Get User Last Tweets',
						value: 'getLastTweets',
						action: 'Get user last tweets',
						description:
							'Fetch the newest tweets from an X user (/twitter/user/last_tweets)',
					},
					{
						name: 'Get Followers',
						value: 'getFollowers',
						action: 'Get user followers',
						description:
							'Fetch followers of an X user with full profile objects (/twitter/user/followers)',
					},
					{
						name: 'Get Followings',
						value: 'getFollowings',
						action: 'Get user followings',
						description:
							'Fetch accounts followed by an X user with full profile objects (/twitter/user/followings)',
					},
				],
				default: 'getProfile',
			},
			// -----------------------------------------------------------------
			// Operations: Trend
			// -----------------------------------------------------------------
			{
				displayName: 'Operation',
				name: 'operation',
				type: 'options',
				noDataExpression: true,
				displayOptions: {
					show: {
						resource: ['trend'],
					},
				},
				options: [
					{
						name: 'Get Trends',
						value: 'getTrends',
						action: 'Get trends by WOEID',
						description:
							'Retrieve current X trending topics by Where On Earth ID (/twitter/trends)',
					},
				],
				default: 'getTrends',
			},
			// -----------------------------------------------------------------
			// Parameters: Tweet -> Advanced Search
			// -----------------------------------------------------------------
			{
				displayName: 'Search Query',
				name: 'query',
				type: 'string',
				required: true,
				default: '',
				placeholder: 'e.g. "AI agents" -filter:replies',
				description:
					'X search query (max 512 chars). Supports operators such as from:username, -filter:replies, since_id:ID, since_time:UNIX_SECONDS, and until_time:UNIX_SECONDS.',
				displayOptions: {
					show: {
						resource: ['tweet'],
						operation: ['advancedSearch'],
					},
				},
			},
			{
				displayName: 'Query Type',
				name: 'queryType',
				type: 'options',
				options: [
					{
						name: 'Latest',
						value: 'Latest',
						description: 'Order matching tweets chronologically (newest first)',
					},
					{
						name: 'Top',
						value: 'Top',
						description: 'Order matching tweets by relevance and engagement',
					},
				],
				default: 'Latest',
				description: 'Sort order for tweet search results',
				displayOptions: {
					show: {
						resource: ['tweet'],
						operation: ['advancedSearch'],
					},
				},
			},
			// -----------------------------------------------------------------
			// Parameters: Tweet -> Get Tweets by IDs
			// -----------------------------------------------------------------
			{
				displayName: 'Tweet IDs',
				name: 'tweet_ids',
				type: 'string',
				required: true,
				default: '',
				placeholder: 'e.g. 1846987139428634858,1866332309399781537',
				description:
					'Comma-separated list of tweet IDs (or status URLs) to retrieve, up to 50 IDs per request',
				displayOptions: {
					show: {
						resource: ['tweet'],
						operation: ['getByIds'],
					},
				},
			},
			// -----------------------------------------------------------------
			// Parameters: Tweet -> Get Tweet Replies
			// -----------------------------------------------------------------
			{
				displayName: 'Tweet ID',
				name: 'tweetId',
				type: 'string',
				required: true,
				default: '',
				placeholder: 'e.g. 1846987139428634858',
				description:
					'Numeric tweet ID (or full status URL) of the original tweet to retrieve replies for',
				displayOptions: {
					show: {
						resource: ['tweet'],
						operation: ['getReplies'],
					},
				},
			},
			// -----------------------------------------------------------------
			// Parameters: User -> Profile / Last Tweets / Followers / Followings
			// -----------------------------------------------------------------
			{
				displayName: 'Username',
				name: 'userName',
				type: 'string',
				required: true,
				default: '',
				placeholder: 'e.g. elonmusk',
				description:
					'X screen name / handle (leading @ or profile URL is stripped automatically)',
				displayOptions: {
					show: {
						resource: ['user'],
						operation: ['getProfile', 'getLastTweets', 'getFollowers', 'getFollowings'],
					},
				},
			},
			{
				displayName: 'Include Replies',
				name: 'includeReplies',
				type: 'boolean',
				default: false,
				description: 'Whether to include reply tweets in the user timeline',
				displayOptions: {
					show: {
						resource: ['user'],
						operation: ['getLastTweets'],
					},
				},
			},
			// -----------------------------------------------------------------
			// Parameters: Shared Cursor Pagination
			// -----------------------------------------------------------------
			{
				displayName: 'Cursor',
				name: 'cursor',
				type: 'string',
				default: '',
				placeholder: 'Leave empty for first page',
				description:
					'Pagination cursor token returned as next_cursor from a previous response',
				displayOptions: {
					show: {
						resource: ['tweet', 'user'],
						operation: [
							'advancedSearch',
							'getReplies',
							'getLastTweets',
							'getFollowers',
							'getFollowings',
						],
					},
				},
			},
			// -----------------------------------------------------------------
			// Parameters: Trend -> Get Trends
			// -----------------------------------------------------------------
			{
				displayName: 'WOEID',
				name: 'woeid',
				type: 'number',
				required: true,
				default: 1,
				typeOptions: {
					minValue: 1,
					numberPrecision: 0,
				},
				description:
					'Where On Earth ID for trending topics (1 = Worldwide, 23424977 = United States, 23424975 = United Kingdom, 23424856 = Japan)',
				displayOptions: {
					show: {
						resource: ['trend'],
						operation: ['getTrends'],
					},
				},
			},
		],
	};

	async execute(this: IExecuteFunctions): Promise<INodeExecutionData[][]> {
		const items = this.getInputData();
		const returnData: INodeExecutionData[] = [];

		for (let i = 0; i < items.length; i++) {
			try {
				const resource = String(this.getNodeParameter('resource', i));
				const operation = String(this.getNodeParameter('operation', i));

				let endpointPath = '';
				const qs: IDataObject = {};

				if (resource === 'tweet') {
					if (operation === 'advancedSearch') {
						const query = String(this.getNodeParameter('query', i, '')).trim();
						if (!query) {
							throw new Error(
								'TwitterAPI.io: "query" is required for Tweet -> Advanced Search.',
							);
						}
						const queryType = String(this.getNodeParameter('queryType', i, 'Latest'));
						const cursor = this.getNodeParameter('cursor', i, '');

						endpointPath = '/twitter/tweet/advanced_search';
						qs.query = query;
						qs.queryType = queryType;
						appendCursor(qs, cursor);
					} else if (operation === 'getByIds') {
						const rawIds = String(this.getNodeParameter('tweet_ids', i, ''));
						endpointPath = '/twitter/tweets';
						qs.tweet_ids = normalizeTweetIds(rawIds);
					} else if (operation === 'getReplies') {
						const rawTweetId = String(this.getNodeParameter('tweetId', i, ''));
						const cursor = this.getNodeParameter('cursor', i, '');

						endpointPath = '/twitter/tweet/replies';
						qs.tweetId = normalizeSingleTweetId(rawTweetId);
						appendCursor(qs, cursor);
					} else {
						throw new Error(`TwitterAPI.io: Unsupported tweet operation "${operation}".`);
					}
				} else if (resource === 'user') {
					const rawUserName = String(this.getNodeParameter('userName', i, ''));
					const userName = normalizeUserName(rawUserName);

					if (operation === 'getProfile') {
						endpointPath = '/twitter/user/info';
						qs.userName = userName;
					} else if (operation === 'getLastTweets') {
						const includeReplies = Boolean(
							this.getNodeParameter('includeReplies', i, false),
						);
						const cursor = this.getNodeParameter('cursor', i, '');

						endpointPath = '/twitter/user/last_tweets';
						qs.userName = userName;
						qs.includeReplies = includeReplies;
						appendCursor(qs, cursor);
					} else if (operation === 'getFollowers') {
						const cursor = this.getNodeParameter('cursor', i, '');

						endpointPath = '/twitter/user/followers';
						qs.userName = userName;
						appendCursor(qs, cursor);
					} else if (operation === 'getFollowings') {
						const cursor = this.getNodeParameter('cursor', i, '');

						endpointPath = '/twitter/user/followings';
						qs.userName = userName;
						appendCursor(qs, cursor);
					} else {
						throw new Error(`TwitterAPI.io: Unsupported user operation "${operation}".`);
					}
				} else if (resource === 'trend') {
					if (operation === 'getTrends') {
						const rawWoeid = Number(this.getNodeParameter('woeid', i, 1));
						if (!Number.isInteger(rawWoeid) || rawWoeid < 1) {
							throw new Error(
								'TwitterAPI.io: "woeid" must be a positive integer (e.g. 1 for Worldwide).',
							);
						}
						endpointPath = '/twitter/trends';
						qs.woeid = rawWoeid;
					} else {
						throw new Error(`TwitterAPI.io: Unsupported trend operation "${operation}".`);
					}
				} else {
					throw new Error(`TwitterAPI.io: Unsupported resource "${resource}".`);
				}

				const requestOptions: IHttpRequestOptions = {
					method: 'GET',
					url: `${API_BASE_URL}${endpointPath}`,
					qs,
					headers: {
						Accept: 'application/json',
						'X-Client-Source': CLIENT_SOURCE,
					},
					json: true,
				};

				const response = await this.helpers.httpRequestWithAuthentication.call(
					this,
					'twitterApiIoApi',
					requestOptions,
				);

				const payload: IDataObject = Array.isArray(response)
					? { items: response }
					: ((response ?? {}) as IDataObject);

				returnData.push({
					json: payload,
					pairedItem: { item: i },
				});
			} catch (error) {
				const message = error instanceof Error ? error.message : String(error);
				if (this.continueOnFail()) {
					returnData.push({
						json: { error: message },
						pairedItem: { item: i },
					});
					continue;
				}
				throw error instanceof Error ? error : new Error(message);
			}
		}

		return [returnData];
	}
}
