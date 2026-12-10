
import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { DynamoDBDocumentClient, GetCommand} from "@aws-sdk/lib-dynamodb";

const client = new DynamoDBClient({});
const docClient = DynamoDBDocumentClient.from(client);

export const handler = async (event) => {
  try {
    const queryParams = event.queryStringParameters;

    if (!queryParams) throw new Error("No Parameters were given");
    const userId = queryParams.userId;

    const result = await docClient.send(new GetCommand({
      TableName: "Tessera-User-Data",
      Key: { ID: userId }
    }));
    
    if (result.Item) {
      return {
        statusCode: 200,
      }
    } else {
      console.log("User not found in Tessera-User-Data, userId = " + userId);

      return {
        statusCode: 404,
        body: JSON.stringify({ message: "User profile does not exist." })
      };
    }
    
    // Now it's safe to use
    const userName = result.Item.name;

    // 3. Return the response

  } catch (error) {
    return {
      statusCode: 500,
      body: JSON.stringify({ 
        message: error.message
      })
    };
  }
};