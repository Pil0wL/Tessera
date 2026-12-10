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
    const userId = event.requestContext.authorizer.claims.sub;
    const requestBody = JSON.parse(event.body); // i am letting it error if to see if its invalid
    const targetOrganization = "Tessera-Organization-Tickets.Pecunia";

    const targetTicketID = requestBody.targetID;

    { // sanitation
      if (
        (typeof targetTicketID !== 'string')
      ) throw new Error("Invalid data type of targetTicketID. Expected a string.");
    }

    // getting user data...
    const getResult = await docClient.send(new GetCommand({
      TableName: "Tessera-User-Data",
      Key: { ID: userId }
    }));

    let userData = getResult.Item;

    if (!userData) throw new Error("User has no data entry in the database");

    // getting ticket data
    let basicSearch_result;
    let basicSearch_atIndex = 0;
    for (const ticketData of userData.activeTickets) {
      if (ticketData.ID === targetTicketID) {
        basicSearch_result = ticketData;
        break;
      } else {
        basicSearch_atIndex++;
      }
    }

    if (!basicSearch_result) throw new Error("Ticket ID was not found in your user database entry");

    const toArchiveTicket = await docClient.send(new GetCommand({
      TableName: basicSearch_result.org,
      Key: { ID: basicSearch_result.ID }
    }));

    if (!toArchiveTicket.Item) throw new Error("Ticket ID was not found in target organization");

    const archiveResponse = await docClient.send(new DeleteCommand({ // remove the entry from the organization
      TableName: basicSearch_result.org,
      Key: { ID: basicSearch_result.ID }
    }));

    const updateResponse = await docClient.send(new UpdateCommand({ // remove the entry from the user and append the entry to its history
      TableName: "Tessera-User-Data",
      Key: {
        ID: userId
      },

      UpdateExpression: `REMOVE #activeTickets[${basicSearch_atIndex}] SET #ticketHistory = list_append(#ticketHistory, :toAppendtoHistory)`, 

      ExpressionAttributeNames: {
        "#activeTickets": "activeTickets",
        "#ticketHistory": "ticketHistory"
      },

      ExpressionAttributeValues: {
        ":toAppendtoHistory": [toArchiveTicket.Item] 
      },

      ReturnValues: "UPDATED_NEW"
    }));


    console.log(archiveResponse.Attributes);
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