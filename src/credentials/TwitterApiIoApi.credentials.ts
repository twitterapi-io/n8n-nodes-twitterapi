import type {
	IAuthenticateGeneric,
	ICredentialTestRequest,
	ICredentialType,
	INodeProperties,
} from 'n8n-workflow';

export class TwitterApiIoApi implements ICredentialType {
	name = 'twitterApiIoApi';

	displayName = 'TwitterAPI.io API';

	documentationUrl = 'https://docs.twitterapi.io/authentication';

	properties: INodeProperties[] = [
		{
			displayName: 'API Key',
			name: 'apiKey',
			type: 'string',
			typeOptions: {
				password: true,
			},
			default: '',
			required: true,
			description: 'Your TwitterAPI.io API key from https://twitterapi.io',
		},
	];

	authenticate: IAuthenticateGeneric = {
		type: 'generic',
		properties: {
			headers: {
				'X-API-Key': '={{$credentials.apiKey}}',
			},
		},
	};

	test: ICredentialTestRequest = {
		request: {
			baseURL: 'https://api.twitterapi.io',
			url: '/twitter/user/info',
			method: 'GET',
			qs: {
				userName: 'elonmusk',
			},
		},
	};
}
