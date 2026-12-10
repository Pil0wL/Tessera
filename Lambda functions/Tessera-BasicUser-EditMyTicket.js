import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { DynamoDBDocumentClient, GetCommand, PutCommand, UpdateCommand } from "@aws-sdk/lib-dynamodb";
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

    const targetTicketID = requestBody.targetID;
    const newTitle = requestBody.title;
    const newDescription = requestBody.description;

    { // sanitation
      if (
          (typeof targetTicketID !== 'string') 
          || (typeof newTitle !== 'string') 
          || (typeof newDescription !== 'string')
      ) throw new Error("Invalid data type of description, targetTicketID, or title. Expected a string.");

      if (
        (newTitle.length > 20) 
        || (newDescription.length > 300)
      ) throw new Error("String is too long. Max 300 characters for description. Max 20 character for title");
    }

    const getResult = await docClient.send(new GetCommand({
      TableName: "Tessera-User-Data",
      Key: { ID: userId }
    }));

    let userData = getResult.Item;

    if (!userData) throw new Error("User has no data entry in the database");

    let basicSearch_result;
    for (const ticketData of userData.activeTickets) {
      if (ticketData.ID === targetTicketID) {
        basicSearch_result = ticketData;
        break;
      }
    }

    if (!basicSearch_result) throw new Error("Ticket ID was not found in your user database entry");

    const isAvailable = await docClient.send(new GetCommand({
      TableName: basicSearch_result.org,
      Key: { ID: basicSearch_result.ID }
    }));

    if (!isAvailable.Item) throw new Error("Ticket ID was not found in target organization");

    const updateResponse = await docClient.send(new UpdateCommand({
      TableName: targetOrganization,
      Key: {
        ID: targetTicketID
      },

      UpdateExpression: "SET #currentData.ti = :t, #currentData.des = :d",
      ExpressionAttributeValues: {
        ":t": newTitle,
        ":d": newDescription
      },
      ExpressionAttributeNames: {
        "#currentData": "data"
      },

      ReturnValues: "UPDATED_NEW"
    }));
    console.log(updateResponse.Attributes);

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