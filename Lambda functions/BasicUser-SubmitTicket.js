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

    const newTitle = requestBody.title;
    const newDescription = requestBody.description;
    const newCategory = requestBody.category;

    const maximumActiveTickets = 20;

    { // sanitation
      if (
        (typeof newTitle !== 'string')
        || (typeof newDescription !== 'string')
      ) throw new Error("Invalid data type of description, or title. Expected a string.");

      if ( // currently only 3 categories are here, and are 0 based
        (typeof newCategory !== 'number')
        || (newCategory < 0)
        || (newCategory > 2)
      ) throw new Error("Invalid Category");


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
    if (!(userData.activeTickets.length < maximumActiveTickets)) throw new Error(`Exceeded maximum amount of active tickets available for your account ${maximumActiveTickets}`);

    const ticketID = randomUUID();
    // cool epic uuid
    // is used to refer to the respective ticket in the target organization

    // UpdateCommand | to basically log the active ticket in the user
    // disclaimer the log.org attribute across different logs may refer to the same organization
    // I recommend to add an index referral instead of just the organization name
    // the index points to an array index wherein it hold that name
    // this array may be in like another table or the user's own data
    const updateResponse = await docClient.send(new UpdateCommand({
      TableName: "Tessera-User-Data",
      Key: {
        ID: userId
      },

      UpdateExpression: `
      SET #targetArray = list_append(#targetArray, :toAppendtoTarget),
        #StatisticsSubmittedTickets = #StatisticsSubmittedTickets + :incr,
        #Statistics.#CategoryDistribution.#targetCategory = #Statistics.#CategoryDistribution.#targetCategory + :incr
      `,

      ExpressionAttributeNames: {
        "#targetArray": "activeTickets",

        "#Statistics": "Statistics",
        "#StatisticsSubmittedTickets": "StatisticsSubmittedTickets",

        "#CategoryDistribution": "CategoryDistribution",
        "#targetCategory": categoryConverter[newCategory]
      },

      ExpressionAttributeValues: {
        ":toAppendtoTarget": [{
          org: targetOrganization,
          ID: ticketID
        }],
        ":incr": 1
      },
      ReturnValues: "UPDATED_NEW"
    }));
    console.log(updateResponse.Attributes);

    const DateToday = new Date();
    const StringDate = DateToday.toISOString();
    const consoleLogPrefix = [StringDate, userId, "Ticket Submission"].join(" | ") + " | ";
    { // global statistical
      const targetOrganizationGlobalStats = "Tessera-Organization-GlobalStats.Pecunia";


      const statisticNumerics_updateResponse = await docClient.send(new UpdateCommand({
        TableName: targetOrganizationGlobalStats,
        Key: { ID: "Numerics" },

        UpdateExpression: "SET #data.#TotalCreatedTickets = #data.#TotalCreatedTickets + :incr",

        ExpressionAttributeNames: {
          "#TotalCreatedTickets": "TotalCreatedTickets",
          "#data": "data"
        },

        ExpressionAttributeValues: {
          ":incr": 1
        },

        ReturnValues: "UPDATED_NEW"
      }));
      console.log(consoleLogPrefix, statisticNumerics_updateResponse.Attributes);



      const statisticCategory_updateResponse = await docClient.send(new UpdateCommand({
        TableName: targetOrganizationGlobalStats,
        Key: { ID: "MonthlyCategorySubmissions" },

        UpdateExpression: "SET #data.#targetCategory = #data.#targetCategory + :incr",

        ExpressionAttributeNames: {
          "#data": "data",

          "#targetCategory": categoryConverter[newCategory]
        },

        ExpressionAttributeValues: {
          ":incr": 1
        },

        ReturnValues: "UPDATED_NEW"
      }));
      console.log(consoleLogPrefix, statisticCategory_updateResponse.Attributes);

      const targetYearAndMonth = StringDate.slice(0, 7); // YYYY-MM-DDT
      const statisticMonthlyDailySubmission_updateResponse = await docClient.send(new UpdateCommand({
        TableName: targetOrganizationGlobalStats,
        Key: { ID: "MonthlyTicketSubmissionDayDistribution" },

        UpdateExpression: "SET #data.#targetMonth = if_not_exists(#data.#targetMonth, :emptyMap)",

        ExpressionAttributeNames: {
          "#data": "data",

          "#targetMonth": targetYearAndMonth
        },

        ExpressionAttributeValues: {
          ":emptyMap": {}
        },

        ReturnValues: "UPDATED_NEW"
      }));

      console.log(consoleLogPrefix, statisticMonthlyDailySubmission_updateResponse.Attributes);


      const statisticMonthlyDailySubmission_updateResponse2 = await docClient.send(new UpdateCommand({
        TableName: targetOrganizationGlobalStats,
        Key: { ID: "MonthlyTicketSubmissionDayDistribution" },

        UpdateExpression: "SET #data.#targetMonth.#targetDay = if_not_exists(#data.#targetMonth.#targetDay, :zero) + :incr",

        ExpressionAttributeNames: {
          "#data": "data",

          "#targetMonth": targetYearAndMonth,
          "#targetDay": String(DateToday.getUTCDate())
        },

        ExpressionAttributeValues: {
          ":zero": 0,
          ":incr": 1
        },

        ReturnValues: "UPDATED_NEW"
      }));

      console.log(consoleLogPrefix, statisticMonthlyDailySubmission_updateResponse2.Attributes);
      const currentHour = DateToday.getUTCHours(); // 0 - 23
      const statisticByTimeSubmission_updateResponse = await docClient.send(new UpdateCommand({
        TableName: targetOrganizationGlobalStats,
        Key: { ID: "TimelyTicketSubmissionDistribution" },

        UpdateExpression: `SET #data[${currentHour}] = #data[${currentHour}] + :incr`,

        ExpressionAttributeNames: {
          "#data": "data"
        },

        ExpressionAttributeValues: {
          ":incr": 1
        },

        ReturnValues: "UPDATED_NEW"
      }));

      console.log(consoleLogPrefix, statisticByTimeSubmission_updateResponse.Attributes);

    }

    await docClient.send(new PutCommand({
      TableName: targetOrganization,
      Item: {
        ID: ticketID,
        ownerID: userId,
        data: {
          ti: newTitle,
          des: newDescription
        },
        timestamp: new Date().toISOString(),
        category: newCategory,
        state: 0,
      }
    }));



    return {
      statusCode: 200,
      headers: {
        "Access-Control-Allow-Origin": "*",
        "Access-Control-Allow-Headers": "Content-Type,X-Amz-Date,Authorization,X-Api-Key,X-Amz-Security-Token",
        "Access-Control-Allow-Methods": "OPTIONS,POST",
        "Access-Control-Allow-Credentials": true
      },
      body: JSON.stringify({
        message: "ticket submitted",
        ID: ticketID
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