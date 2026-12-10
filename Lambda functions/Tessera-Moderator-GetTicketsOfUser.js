import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { DynamoDBDocumentClient, GetCommand } from "@aws-sdk/lib-dynamodb";
import { randomUUID } from "crypto";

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

    const targetOrganization = "Tessera-Organization-Tickets.Pecunia";
    const targetUserID = requestBody.targetUserID;

    // no sanitation checks for the privileged


    const getResult = await docClient.send(new GetCommand({
      TableName: "Tessera-User-Data",
      Key: { ID: targetUserID }
    }));

    let userData = getResult.Item;

    if (!userData) throw new Error("User has no data entry in the database");

    var currentActiveTicketTable = [];
    for (const ticketData of userData.activeTickets) {
      const ticketResult = await docClient.send(new GetCommand({
        TableName: ticketData.org,
        Key: { ID: ticketData.ID }
      }));

      if (ticketResult.Item) {
        currentActiveTicketTable.push(ticketResult.Item);
      }
    }

    return {
      statusCode: 200,
      headers: {
        "Access-Control-Allow-Origin": "*",
        "Access-Control-Allow-Headers": "Content-Type,X-Amz-Date,Authorization,X-Api-Key,X-Amz-Security-Token",
        "Access-Control-Allow-Methods": "OPTIONS,POST",
        "Access-Control-Allow-Credentials": true
      },
      body: JSON.stringify({
        items: currentActiveTicketTable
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