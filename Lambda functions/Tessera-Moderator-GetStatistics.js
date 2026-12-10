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
      if (!groups || !(groups.includes("Admin") || groups.includes("Moderator"))) {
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


    {
      const getResult = await docClient.send(new GetCommand({
        TableName: "Tessera-Organization-GlobalStats.Pecunia",
        Key: { ID: "TimelyTicketSubmissionDistribution" }
      }));

      toReturn.TimelyTicketSubmissionDistribution = getResult.Item.data;
    }
    {
      const getResult = await docClient.send(new GetCommand({
        TableName: "Tessera-Organization-GlobalStats.Pecunia",
        Key: { ID: "SubmittedSatisfaction" }
      }));

      toReturn.SubmittedSatisfaction = getResult.Item.data;
    }
    {
      const getResult = await docClient.send(new GetCommand({
        TableName: "Tessera-Organization-GlobalStats.Pecunia",
        Key: { ID: "Numerics" }
      }));

      toReturn.Numerics = getResult.Item.data;
    }
    {
      const getResult = await docClient.send(new GetCommand({
        TableName: "Tessera-Organization-GlobalStats.Pecunia",
        Key: { ID: "MonthlyCategorySubmissions" }
      }));

      toReturn.MonthlyCategorySubmissions = getResult.Item.data;
    }
    {
      const getResult = await docClient.send(new GetCommand({
        TableName: "Tessera-Organization-GlobalStats.Pecunia",
        Key: { ID: "LoginsByDay" }
      }));

      toReturn.LoginsByDay = getResult.Item.data;
    }




    
    return {
      statusCode: 200,
      headers: {
        "Access-Control-Allow-Origin": "*",
        "Access-Control-Allow-Headers": "Authorization",
        "Access-Control-Allow-Methods": "OPTIONS,POST",
        "Access-Control-Allow-Credentials": true
      },
      body: JSON.stringify(toReturn)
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