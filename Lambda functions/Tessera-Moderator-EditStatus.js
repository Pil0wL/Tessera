import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { DynamoDBDocumentClient, GetCommand, PutCommand, UpdateCommand, DeleteCommand } from "@aws-sdk/lib-dynamodb";
import { randomUUID } from "crypto"; // Built-in UUID generator

const client = new DynamoDBClient({});
const docClient = DynamoDBDocumentClient.from(client);

const errorHeaders = {
  "Access-Control-Allow-Origin": "*"
}

export const handler = async (event) => {
  try {
    const requestBody = JSON.parse(event.body); // i am letting it error if to see if its invalid


    { // privilege access ( make this read from a module or so )
      const claims = event.requestContext.authorizer.claims;

      const groups = claims["cognito:groups"];

      // !groups ; user has no groups attached
      // not an admin nor moderator
      if (!groups || !(groups.includes("Admin") || groups.includes("Moderator"))) {
        throw new Error("Requester is not privileged");
      }
    }

    const targetTicketID = requestBody.targetID;
    const targetOrg = requestBody.targetOrg;
    const note = requestBody.note;

    const toArchiveTicket = await docClient.send(new GetCommand({
      TableName: targetOrg,
      Key: { ID: targetTicketID }
    }));

    if (!toArchiveTicket.Item) throw new Error("Ticket ID was not found in target organization");
    
    const updateResponse2 = await docClient.send(new UpdateCommand({
      TableName: targetOrganization,
      Key: {
        ID: targetTicketID
      },

      UpdateExpression: "SET #notes = list_append(#notes, :toAppend)",
      ExpressionAttributeNames: {
        "#notes": "notes"
      },
      ExpressionAttributeValues: {
        ":toAppend": [note]
      },

      ReturnValues: "UPDATED_NEW"
    }));

    console.log(updateResponse.Attributes);
    console.log(updateResponse2.Attributes);

    return {
      statusCode: 200,
      headers: {
        "Access-Control-Allow-Origin": "*",
        "Access-Control-Allow-Headers": "Authorization",
        "Access-Control-Allow-Methods": "OPTIONS,POST",
        "Access-Control-Allow-Credentials": true
      },
      body: "{}"
    };

  } catch (error) {
    return {
      statusCode: 500,
      headers: errorHeaders,
      body: JSON.stringify({
        message: error.message
      })
    };
  }
};