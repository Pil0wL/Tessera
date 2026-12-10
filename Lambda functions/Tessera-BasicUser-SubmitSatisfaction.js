import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { DynamoDBDocumentClient, GetCommand, PutCommand, UpdateCommand } from "@aws-sdk/lib-dynamodb";
import { randomUUID } from "crypto";

const client = new DynamoDBClient({});
const docClient = DynamoDBDocumentClient.from(client);

const errorHeaders = {
  "Access-Control-Allow-Origin": "*"
}

const categoryConverter = [ // in conjunction with all other lamdas and in-website code
  "Technical",
  "Network",
  "Human Resource"
];

export const handler = async (event) => {
  try {
    const userId = event.requestContext.authorizer.claims.sub;
    const requestBody = JSON.parse(event.body); // i am letting it error if to see if its invalid
    const targetOrganization = "Tessera-Organization-Tickets.Pecunia";

    const targetTicketID = requestBody.targetID;
    const rating = requestBody.rating;

    const maximumActiveTickets = 20;

    { // sanitation
      if (
        (typeof targetTicketID !== 'string')
      ) throw new Error("Invalid data type of the target ID. Expected a string.");

      if ( // currently only 3 categories are here, and are 0 based
        (typeof rating !== 'number')
        || (rating < 1)
        || (rating > 5)
      ) throw new Error("Invalid rating");

    }

    const getResult = await docClient.send(new GetCommand({
      TableName: "Tessera-User-Data",
      Key: { ID: userId }
    }));

    let userData = getResult.Item;

    if (!userData) throw new Error("User has no data entry in the database");
    

    let basicSearch_index = 0;
    let basicSearch_result;
    for (const ticketData of userData.ticketHistory) {
      if (ticketData.ID === targetTicketID) {
        basicSearch_result = ticketData;
        break;
      } else {
        basicSearch_index++;
      }
    }

    if (!basicSearch_result) throw new Error("Ticket ID was not found in your user history");
    if (basicSearch_result.SatisfactionRating) throw new Error("You have already rated this ticket");

    const zerobase_rating = rating - 1;
    const updateResponse = await docClient.send(new UpdateCommand({
      TableName: "Tessera-User-Data",
      Key: {
        ID: userId
      },

      UpdateExpression: `
      SET #ticketHistory[${basicSearch_index}].#SatisfactionRating = :rating,
        #Statistics.#SatistfactionDistribution[${zerobase_rating}] = #Statistics.#SatistfactionDistribution[${zerobase_rating}] + :incr
        `,

      ExpressionAttributeNames: {
        "#ticketHistory": "ticketHistory",
        "#SatisfactionRating": "SatisfactionRating",

        "#Statistics": "Statistics",
        "#SatistfactionDistribution": "SatistfactionDistribution"
      },

      ExpressionAttributeValues: {
        ":incr": 1,
        ":rating": rating
      },
      ReturnValues: "UPDATED_NEW"
    }));
    console.log(updateResponse.Attributes);

    const DateToday = new Date();
    const StringDate = DateToday.toISOString();
    const consoleLogPrefix = [StringDate, userId, "Submitted Satisfaction"].join(" | ") + " | ";
    { // global statistical
      const targetOrganizationGlobalStats = "Tessera-Organization-GlobalStats.Pecunia";


      const statisticSubmittedSatisfaction_updateResponse = await docClient.send(new UpdateCommand({
        TableName: targetOrganizationGlobalStats,
        Key: { ID: "SubmittedSatisfaction" },

        UpdateExpression: `SET #data[${zerobase_rating}] = #data[${zerobase_rating}] + :incr`,

        ExpressionAttributeNames: {
          "#data": "data"
        },

        ExpressionAttributeValues: {
          ":incr": 1
        },

        ReturnValues: "UPDATED_NEW"
      }));
      console.log(consoleLogPrefix, statisticSubmittedSatisfaction_updateResponse.Attributes);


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
      headers: errorHeaders,
      body: JSON.stringify({
        message: error.message
      })
    };
  }
};