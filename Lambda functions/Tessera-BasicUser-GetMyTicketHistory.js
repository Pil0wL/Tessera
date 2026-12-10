import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { DynamoDBDocumentClient, GetCommand } from "@aws-sdk/lib-dynamodb";
import { randomUUID } from "crypto"; // Built-in UUID generator

const client = new DynamoDBClient({});
const docClient = DynamoDBDocumentClient.from(client);

const errorHeaders = {
  "Access-Control-Allow-Origin": "*"
}

export const handler = async (event) => {
  try {
    const userId = event.requestContext.authorizer.claims.sub;
    const requestBody = JSON.parse(event.body); // i am letting it error if to see if its invalid
    const targetOrganization = "Tessera-Organization-Tickets.Pecunia";

    const getResult = await docClient.send(new GetCommand({
      TableName: "Tessera-User-Data",
      Key: { ID: userId }
    }));

    let userData = getResult.Item;
    if (!userData) throw new Error("User has no data entry in the database");

    return {
      statusCode: 200,
      headers: {
        "Access-Control-Allow-Origin": "*", 
        "Access-Control-Allow-Headers": "Content-Type,X-Amz-Date,Authorization,X-Api-Key,X-Amz-Security-Token",
        "Access-Control-Allow-Methods": "OPTIONS,POST",
        "Access-Control-Allow-Credentials": true
      },
      body: JSON.stringify({ 
        items: userData.ticketHistory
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