import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { DynamoDBDocumentClient, QueryCommand } from "@aws-sdk/lib-dynamodb";
import { randomUUID } from "crypto"; // Built-in UUID generator

const client = new DynamoDBClient({});
const docClient = DynamoDBDocumentClient.from(client);

const errorHeaders = {
  "Access-Control-Allow-Origin": "*"
}

const indexByKeyNames = [
  "SortByTotalSubmitted",
  "SortByDateCreated"
]

export const handler = async (event) => {
  try {
    const userId = event.requestContext.authorizer.claims.sub;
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

    const ascending = requestBody.ascending;
    const indexBy = requestBody.indexBy;
    const startKey = requestBody.startKey;

    const maximumActiveTickets = 20;

    { // sanitation even toh its not needed since the user is privileged
      if (
        (typeof ascending !== 'boolean')
      ) throw new Error("Invalid ascending data type");

      if ( // currently only 3 categories are here, and are 0 based
        (typeof indexBy !== 'number')
        || (indexBy < 0)
        || (indexBy > 1)
      ) throw new Error("Invalid indexBy");
    }

    const queried = await docClient.send(new QueryCommand({
      TableName: "Tessera-User-Data",
      IndexName: indexByKeyNames[indexBy],

      KeyConditionExpression: "#currentStatus = :activeNumber",
      ExpressionAttributeNames: {
        "#currentStatus": "currentStatus"
      },
      ExpressionAttributeValues: {
        ":activeNumber": 1
      },

      ScanIndexForward: ascending,
      Limit: 10,
      ExclusiveStartKey: startKey
    }));

    return {
      statusCode: 200,
      headers: {
        "Access-Control-Allow-Origin": "*",
        "Access-Control-Allow-Headers": "Content-Type,X-Amz-Date,Authorization,X-Api-Key,X-Amz-Security-Token",
        "Access-Control-Allow-Methods": "OPTIONS,POST",
        "Access-Control-Allow-Credentials": true
      },
      body: JSON.stringify({
        users: queried.Items,
        nextPageKey: queried.LastEvaluatedKey
      })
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