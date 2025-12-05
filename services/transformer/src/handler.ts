import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient, GetCommand } from '@aws-sdk/lib-dynamodb';
import Mustache from 'mustache';
import { APIGatewayProxyEvent, APIGatewayProxyResult } from 'aws-lambda';

const client = new DynamoDBClient();
const docClient = DynamoDBDocumentClient.from(client);

const TEMPLATES_TABLE_NAME = process.env.TEMPLATES_TABLE_NAME!;

type TemplateType = 'request' | 'response';

// Get the template
export async function getTemplate(serviceId: string, templateType: TemplateType) {
	const result = await docClient.send(
		new GetCommand({
			TableName: TEMPLATES_TABLE_NAME,
			Key: {
				serviceId,
				templateType
			}
		})
	);

	if (!result.Item || !result.Item.template) {
		throw new Error(`Template not found for ServiceId: ${serviceId}, Template: ${templateType}`);
	}

	return result.Item.template as string;
}

export const handler = async (event: APIGatewayProxyEvent): Promise<APIGatewayProxyResult> => {
	try {
		const serviceId = 'service A'; // actual project: {service}-{type}-{version}
		const body = event.body ? JSON.parse(event.body) : {};

		// first we did a Get request template (SOAP to backend)
		const requestTemplate = await getTemplate(serviceId, 'request');
		const renderedRequest = Mustache.render(requestTemplate, body);

		// actual project: we call downstream JSON service here (using axios)
		const backendResponse = {
			status: 'SUCCESS',
			message: 'Process done by modern service',
			originalPayload: body,
			renderedRequest,
		}

		// second - get the response template (build a SOPA like response back to legacy)
		const responseTemplate = await getTemplate(serviceId, 'response');
		const renderedResponse = Mustache.render(responseTemplate, backendResponse);

		return {
			statusCode: 200,
			headers: {
				'Content-Type': 'application/xml',
			},
			body: renderedResponse,
		}
	} catch (err: any) {
		console.log('Error in transformer: ', err);

		return {
			statusCode: 500,
			body: JSON.stringify({
				message: 'Internal error', error: err.message
			})
		}
	}
}


