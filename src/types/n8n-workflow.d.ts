declare module 'n8n-workflow' {
	export type IDataObject = {
		[key: string]: unknown;
	};

	export type IHttpRequestMethods =
		| 'GET'
		| 'POST'
		| 'PUT'
		| 'PATCH'
		| 'DELETE'
		| 'HEAD'
		| 'OPTIONS';

	export interface IHttpRequestOptions {
		url: string;
		baseURL?: string;
		headers?: IDataObject;
		method?: IHttpRequestMethods;
		body?: unknown;
		qs?: IDataObject;
		json?: boolean;
		timeout?: number;
		returnFullResponse?: boolean;
		ignoreHttpStatusErrors?: boolean;
	}

	export type NodePropertyTypes =
		| 'string'
		| 'number'
		| 'boolean'
		| 'options'
		| 'multiOptions'
		| 'collection'
		| 'fixedCollection'
		| 'json'
		| 'notice'
		| 'hidden';

	export interface IDisplayOptions {
		show?: Record<string, Array<string | number | boolean>>;
		hide?: Record<string, Array<string | number | boolean>>;
	}

	export interface INodePropertyOptions {
		name: string;
		value: string | number | boolean;
		description?: string;
		action?: string;
	}

	export interface INodeProperties {
		displayName: string;
		name: string;
		type: NodePropertyTypes;
		default: unknown;
		description?: string;
		placeholder?: string;
		required?: boolean;
		noDataExpression?: boolean;
		typeOptions?: IDataObject;
		options?: Array<INodePropertyOptions | INodeProperties>;
		displayOptions?: IDisplayOptions;
	}

	export interface IAuthenticateGeneric {
		type: 'generic';
		properties: {
			headers?: IDataObject;
			qs?: IDataObject;
			body?: IDataObject;
		};
	}

	export interface ICredentialTestRequest {
		request: {
			baseURL?: string;
			url?: string;
			method?: IHttpRequestMethods;
			headers?: IDataObject;
			qs?: IDataObject;
		};
	}

	export interface ICredentialType {
		name: string;
		displayName: string;
		documentationUrl?: string;
		properties: INodeProperties[];
		authenticate?: IAuthenticateGeneric;
		test?: ICredentialTestRequest;
	}

	export interface INodeCredentialDescription {
		name: string;
		required?: boolean;
		displayOptions?: IDisplayOptions;
	}

	export type NodeConnectionType = 'main';

	export interface INodeTypeDescription {
		displayName: string;
		name: string;
		icon?: string;
		group: string[];
		version: number | number[];
		subtitle?: string;
		description: string;
		defaults: {
			name: string;
			color?: string;
		};
		inputs: NodeConnectionType[];
		outputs: NodeConnectionType[];
		usableAsTool?: boolean;
		credentials?: INodeCredentialDescription[];
		properties: INodeProperties[];
	}

	export interface IPairedItemData {
		item: number;
		input?: number;
	}

	export interface INodeExecutionData {
		json: IDataObject;
		pairedItem?: IPairedItemData | IPairedItemData[] | number;
	}

	export interface IExecuteFunctions {
		getInputData(inputIndex?: number): INodeExecutionData[];
		getNodeParameter(
			parameterName: string,
			itemIndex: number,
			fallbackValue?: unknown,
		): unknown;
		continueOnFail(): boolean;
		helpers: {
			httpRequestWithAuthentication(
				this: IExecuteFunctions,
				credentialsType: string,
				requestOptions: IHttpRequestOptions,
			): Promise<unknown>;
		};
	}

	export interface INodeType {
		description: INodeTypeDescription;
		execute?(this: IExecuteFunctions): Promise<INodeExecutionData[][]>;
	}
}
