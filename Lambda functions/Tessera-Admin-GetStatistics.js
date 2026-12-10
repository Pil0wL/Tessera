import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { DynamoDBDocumentClient, GetCommand, QueryCommand } from "@aws-sdk/lib-dynamodb";

const client = new DynamoDBClient({});
const docClient = DynamoDBDocumentClient.from(client);



const errorHeaders = {
  "Access-Control-Allow-Origin": "*"
}

export const handler = async (event) => {
  try {
    const userId = event.requestContext.authorizer.claims.sub;
    const requestBody = JSON.parse(event.body); // i am letting it error if to see if its invalid


    { // privilege access ( make this read from a module or so )
      const claims = event.requestContext.authorizer.claims;

      const groups = claims["cognito:groups"];

      // !groups ; user has no groups attached
      // not an admin
      if (!groups || !(groups.includes("Admin"))) {
        throw new Error("Requester is not privileged");
      }
    }

    const dataType = requestBody.dataType;
    const data = requestBody.data;

    //dataType 0:
    //  data.moderationType = number
    //  data.ascending = bool
    //  data.startKey = string
    //
    //dataType 1:
    //  send an empty data table
    //

    let toReturn = {};
    switch (dataType) {
      case 0: // Give moderator role

        const queried = await docClient.send(new QueryCommand({
          TableName: "Tessera-Organization-ModerationLogs.Pecunia",
          IndexName: "SortByDateCreated",

          KeyConditionExpression: "#moderationType = :numberType",
          ExpressionAttributeNames: {
            "#moderationType": "moderationType"
          },
          ExpressionAttributeValues: {
            ":numberType": data.moderationType
          },

          ScanIndexForward: data.ascending,
          Limit: 10,
          ExclusiveStartKey: data.startKey
        }));

        toReturn.data = queried.Items

        break;
      case 1:

        const getResult = await docClient.send(new GetCommand({
          TableName: "Tessera-Organization-GlobalStats.Pecunia",
          Key: { ID: "ModificationsByPriveleged" }
        }));

        const retrieved_getResultData = getResult.Item.data;

        const ModificationsByPriveleged = {};
        for (const indexedUserId in retrieved_getResultData) {

          const indexedGetResult = await docClient.send(new GetCommand({
            TableName: "Tessera-User-Data",
            Key: { ID: indexedUserId }
          }));

          if (!indexedGetResult.Item) continue;

          ModificationsByPriveleged[indexedGetResult.Item.email] = retrieved_getResultData[indexedUserId]

        }

        toReturn.ModificationsByPriveleged = ModificationsByPriveleged;

        break;
    }



    return {
      statusCode: 200,
      headers: {
        "Access-Control-Allow-Origin": "*",
        "Access-Control-Allow-Headers": "Authorization",
        "Access-Control-Allow-Methods": "OPTIONS,POST",
        "Access-Control-Allow-Credentials": true
      },
      body: JSON.stringify({
        items: toReturn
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