import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { DynamoDBDocumentClient, GetCommand, PutCommand, UpdateCommand } from "@aws-sdk/lib-dynamodb";

const client = new DynamoDBClient({});
const docClient = DynamoDBDocumentClient.from(client);

export const handler = async (event) => {
  try {
    const userId = event.requestContext.authorizer.claims.sub;

    const getResult = await docClient.send(new GetCommand({
      TableName: "Tessera-User-Data",
      Key: { ID: userId }
    }));

    let userData = getResult.Item;

    if (!userData) { // create the user
      userData = {
        ID: userId,
        email: event.requestContext.authorizer.claims.email,
        createdAt: new Date().toISOString(),
        activeTickets: [],
        ticketHistory: [],

        currentStatus: 1,

        StatisticsSubmittedTickets: 0,
        Statistics: {
          Logins: {},
          SatistfactionDistribution: [0, 0, 0, 0, 0],
          CategoryDistribution: {
            ["Human Resource"]: 0,
            Network: 0,
            Technical: 0
          },
          ResponseTime: {
            "<30min": 0,
            "<4hour": 0,
            "<12hour": 0,
            ">Day": 0,
            ">Week": 0
          }
        }

      };

      await docClient.send(new PutCommand({
        TableName: "Tessera-User-Data",
        Item: userData
      }));


      const statisticsUpdateResponse = await docClient.send(new UpdateCommand({
        TableName: "Tessera-Organization-GlobalStats.Pecunia",
        Key: { ID: "Numerics" },

        UpdateExpression: "SET #data.#TotalCreatedUsers = #data.#TotalCreatedUsers + :incr",

        ExpressionAttributeNames: {
          "#TotalCreatedUsers": "TotalCreatedUsers",
          "#data": "data"
        },

        ExpressionAttributeValues: {
          ":incr": 1
        },

        ReturnValues: "UPDATED_NEW"
      }));

      console.log(statisticsUpdateResponse.Attributes);
    }
    return {
      statusCode: 200,
      headers: {
        "Access-Control-Allow-Origin": "*",
        "Access-Control-Allow-Headers": "Content-Type,X-Amz-Date,Authorization,X-Api-Key,X-Amz-Security-Token",
        "Access-Control-Allow-Methods": "OPTIONS,POST",
        "Access-Control-Allow-Credentials": true
      },
      body: "{}"
    };

  } catch (error) {
    return {
      statusCode: 500,
      headers: {
        "Access-Control-Allow-Origin": "*"
      },
      body: JSON.stringify({
        message: error.message
      })
    };
  }
};