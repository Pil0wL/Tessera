import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { DynamoDBDocumentClient, GetCommand, UpdateCommand } from "@aws-sdk/lib-dynamodb";

const client = new DynamoDBClient({});
const docClient = DynamoDBDocumentClient.from(client);

export const handler = async (event) => {

  try {
    const userId = event.requestContext.authorizer.claims.sub;
    const targetOrganization = "Tessera-Organization-GlobalStats.Pecunia";

    const getResult = await docClient.send(new GetCommand({
      TableName: "Tessera-User-Data",
      Key: { ID: userId }
    }));

    let userData = getResult.Item;

    if (!userData) throw new Error("User has no data entry in the database");

    const todayDate = new Date().toISOString().split("T")[0]; // "2026-07-01T08:51:23.343Z" splits by the T

    { // user statistical
      const updateResponse = await docClient.send(new UpdateCommand({
        TableName: "Tessera-User-Data",
        Key: { ID: userId },

        UpdateExpression: "SET #Statistics.#Logins.#date = :trueVal",

        ExpressionAttributeNames: {
          "#Statistics": "Statistics",
          "#Logins": "Logins",

          "#date": todayDate
        },

        ExpressionAttributeValues: {
          ":trueVal": true,
        },
        ReturnValues: "UPDATED_NEW"
      }));
    }

    { // global statistical

      const updateResponse = await docClient.send(new UpdateCommand({
        TableName: targetOrganization,
        Key: { ID: "LoginsByDay" },

        UpdateExpression: "SET #data.#date = if_not_exists(#data.#date, :emptyMap)",

        ExpressionAttributeNames: {
          "#data": "data",
          "#date": todayDate
        },

        ExpressionAttributeValues: {
          ":emptyMap": {}
        },

        ReturnValues: "UPDATED_NEW"
      }));
      console.log(updateResponse.Attributes);


      const updateResponse2 = await docClient.send(new UpdateCommand({
        TableName: targetOrganization,
        Key: { ID: "LoginsByDay" },

        UpdateExpression: "SET #data.#date.#userId = :trueVal",

        ExpressionAttributeNames: {
          "#data": "data",
          "#date": todayDate,
          "#userId": userId
        },

        ExpressionAttributeValues: {
          ":trueVal": true,
        },

        ReturnValues: "UPDATED_NEW"
      }));
      console.log(updateResponse2.Attributes);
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