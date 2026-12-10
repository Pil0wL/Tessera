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


    { // privilege access ( make this read from a module or so )
      const claims = event.requestContext.authorizer.claims;

      const groups = claims["cognito:groups"];

      // !groups ; user has no groups attached
      // not an admin nor moderator
      if (!groups || !(groups.includes("Admin") || groups.includes("Moderator"))) {
        throw new Error("Requester is not privileged");
      }
    }

    const targetOrg = "Tessera-Organization-Tickets.Pecunia";
    const targetTicketID = requestBody.targetID;
    const modificationType = requestBody.modificationType;
    const data = requestBody.data;

    //modificationType 0:
    //  data.note = string
    //
    //modificationType 1:
    //  data.state = number
    //
    //modificationType 2:
    //  data.userId = string


    const ToModifyTicket = await docClient.send(new GetCommand({
      TableName: targetOrg,
      Key: { ID: targetTicketID }
    }));

    if (!ToModifyTicket.Item) throw new Error("Ticket ID was not found in target organization");

    switch (modificationType) {
      case 0: // to note
        if (!ToModifyTicket.Item.notes) {
          const noteResponse = await docClient.send(new UpdateCommand({
            TableName: targetOrg,
            Key: {
              ID: targetTicketID
            },

            UpdateExpression: "SET #notes = if_not_exists(#notes, :emptyArray)",
            ExpressionAttributeNames: {
              "#notes": "notes"
            },
            ExpressionAttributeValues: {
              ":emptyArray": []
            },

            ReturnValues: "UPDATED_NEW"
          }));
          console.log(noteResponse.Attributes);
        }
        const noteResponse2 = await docClient.send(new UpdateCommand({
          TableName: targetOrg,
          Key: {
            ID: targetTicketID
          },

          UpdateExpression: "SET #notes = list_append(#notes, :toAppend)",
          ExpressionAttributeNames: {
            "#notes": "notes"
          },
          ExpressionAttributeValues: {
            ":toAppend": [data.note]
          },

          ReturnValues: "UPDATED_NEW"
        }));

        console.log(noteResponse2.Attributes);
        break;

      case 1: // to modify state
        const modifyStateResponse = await docClient.send(new UpdateCommand({
          TableName: targetOrg,
          Key: {
            ID: targetTicketID
          },

          UpdateExpression: "SET #state = :newState",
          ExpressionAttributeNames: {
            "#state": "state"
          },
          ExpressionAttributeValues: {
            ":newState": [data.state]
          },

          ReturnValues: "UPDATED_NEW"
        }));

        console.log(modifyStateResponse.Attributes);
        break;

      case 2: // to archive

        const acrhive_getUser = await docClient.send(new GetCommand({
          TableName: "Tessera-User-Data",
          Key: { ID: data.userId }
        }));

        let acrhive_userData = acrhive_getUser.Item;

        if (!acrhive_userData) throw new Error("User has no data entry in the database");

        // getting ticket data
        let acrhive_basicSearch_result;
        let acrhive_basicSearch_atIndex = 0;
        for (const ticketData of acrhive_userData.activeTickets) {
          if (ticketData.ID === targetTicketID) {
            acrhive_basicSearch_result = ticketData;
            break;
          } else {
            acrhive_basicSearch_atIndex++;
          }
        }

        if (!acrhive_basicSearch_result) throw new Error("the Ticket ID was not found their database entry");


        const acrhive_deleteResponse = await docClient.send(new DeleteCommand({ // remove the entry from the organization
          TableName: acrhive_basicSearch_result.org,
          Key: { ID: acrhive_basicSearch_result.ID }
        }));

        const archive_updateResponse = await docClient.send(new UpdateCommand({ // remove the entry from the user and append the entry to its history
          TableName: "Tessera-User-Data",
          Key: {
            ID: data.userId
          },

          UpdateExpression: `REMOVE #activeTickets[${acrhive_basicSearch_atIndex}] SET #ticketHistory = list_append(#ticketHistory, :toAppendtoHistory)`,

          ExpressionAttributeNames: {
            "#activeTickets": "activeTickets",
            "#ticketHistory": "ticketHistory"
          },

          ExpressionAttributeValues: {
            ":toAppendtoHistory": [ToModifyTicket.Item]
          },

          ReturnValues: "UPDATED_NEW"
        }));


        console.log(acrhive_deleteResponse.Attributes);
        console.log(archive_updateResponse.Attributes);
        break;
    }

    { // Statistics
      const targetOrganizationGlobalStats = "Tessera-Organization-GlobalStats.Pecunia";

      const modificationsByPriveleged_updateResponse = await docClient.send(new UpdateCommand({
        TableName: targetOrganizationGlobalStats,
        Key: { ID: "ModificationsByPriveleged" },

        UpdateExpression: "SET #data.#userId = if_not_exists(#data.#userId, :zero) + :incr",

        ExpressionAttributeNames: {
          "#data": "data",
          "#userId": userId,
        },

        ExpressionAttributeValues: {
          ":incr": 1,
          ":zero": 0
        },

        ReturnValues: "UPDATED_NEW"
      }));

      console.log(modificationsByPriveleged_updateResponse.Attributes);


      const targetOrganizationModerationLogs = "Tessera-Organization-ModerationLogs.Pecunia";
      await docClient.send(new PutCommand({
        TableName: targetOrganizationModerationLogs,
        Item: {
          ID: randomUUID(),
          fromUserId: userId,
          timestamp: new Date().toISOString(),

          moderationType: 0, // 0 is for ticket modification

          data: {
            targetOrg: targetOrg,
            targetTicketID: targetTicketID,
            
            modificationType: modificationType,
            data: data,
          }

        }
      }));
    }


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