import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { DynamoDBDocumentClient, GetCommand, PutCommand, UpdateCommand, DeleteCommand } from "@aws-sdk/lib-dynamodb";
import { CognitoIdentityProviderClient, AdminAddUserToGroupCommand, AdminRemoveUserFromGroupCommand } from "@aws-sdk/client-cognito-identity-provider";
import { randomUUID } from "crypto";

const client = new DynamoDBClient({});
const docClient = DynamoDBDocumentClient.from(client);
const cognitoClient = new CognitoIdentityProviderClient();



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

    const targetID = requestBody.targetID;
    const modificationType = requestBody.modificationType;
    const data = requestBody.data;

    //modificationType 0:
    //  jsut send an empty table
    //
    //modificationType 0:
    //  data.ID = string
    //


    const user_GetResult = await docClient.send(new GetCommand({
      TableName: "Tessera-User-Data",
      Key: { ID: targetID }
    }));

    let toModifyUser = user_GetResult.Item;

    if (!toModifyUser) throw new Error("User has no data entry");

    switch (modificationType) {
      case 0: // Give moderator role
        await cognitoClient.send(new AdminAddUserToGroupCommand({
          UserPoolId: "ap-southeast-1_cdZf5ewMs",
          GroupName: "Moderator",
          Username: targetID
        }));

        console.log(`Successfully added user id: [${targetID}] to the Moderator group!`);

        break;
      case 1: // Remove moderator role
        await cognitoClient.send(new AdminRemoveUserFromGroupCommand({
          UserPoolId: "ap-southeast-1_cdZf5ewMs",
          GroupName: "Moderator",
          Username: targetID
        }));

        console.log(`Successfully REMOVED user id: [${targetID}] from the Moderator group!`);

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

          moderationType: 1, // 0 is for ticket modification, 1 is for user modification

          data: {
            targetID: targetID,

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