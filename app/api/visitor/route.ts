import {
  DynamoDBClient,
  GetItemCommand,
  UpdateItemCommand,
} from "@aws-sdk/client-dynamodb";
import { cookies } from "next/headers";

// The live visitor count behind "millions of people".
//
// One DynamoDB item holds one number. GET reads it; POST adds one atomically
// (UpdateItem returns the post-increment value, so concurrent visitors each
// get their own number) and sets a cookie so the same browser is never
// counted twice. The item doesn't need seeding: the first increment starts
// from SEED, the visits the RUM beacon logged before this counter existed.
//
// In production the SDK takes credentials from the Amplify compute role,
// which may only GetItem/UpdateItem this one table. `next dev` has no such
// role, so it counts in memory instead.
export const dynamic = "force-dynamic";

const TABLE = "thenathan-li-visitors";
const REGION = "us-east-1";
const KEY = { id: { S: "count" } };
const SEED = 666;

const COOKIE = "visited";
const YEAR_S = 60 * 60 * 24 * 365;

// The site's own origins. A POST from anywhere else is someone scripting the
// counter, not a visitor — cheap to stop, so stop it.
const ORIGINS = new Set([
  "https://thenathan.li",
  "https://www.thenathan.li",
  "https://main.d3gvbx9w7n4ar2.amplifyapp.com",
]);

const local = process.env.NODE_ENV === "development";
let localCount = SEED;

const client = local ? null : new DynamoDBClient({ region: REGION });

async function readCount(): Promise<number> {
  if (!client) return localCount;
  const { Item } = await client.send(
    new GetItemCommand({ TableName: TABLE, Key: KEY, ConsistentRead: true }),
  );
  return Item?.n?.N ? Number(Item.n.N) : SEED;
}

async function increment(): Promise<number> {
  if (!client) return ++localCount;
  const { Attributes } = await client.send(
    new UpdateItemCommand({
      TableName: TABLE,
      Key: KEY,
      UpdateExpression: "SET n = if_not_exists(n, :seed) + :one",
      ExpressionAttributeValues: {
        ":seed": { N: String(SEED) },
        ":one": { N: "1" },
      },
      ReturnValues: "UPDATED_NEW",
    }),
  );
  return Number(Attributes?.n?.N);
}

const json = (body: unknown, status = 200) =>
  Response.json(body, {
    status,
    headers: { "Cache-Control": "no-store" },
  });

export async function GET() {
  const joined = (await cookies()).has(COOKIE);
  try {
    return json({ count: await readCount(), joined });
  } catch (error) {
    console.error("visitor read failed", error);
    return json({ error: "unavailable" }, 503);
  }
}

export async function POST(request: Request) {
  const origin = request.headers.get("origin");
  if (!local && (!origin || !ORIGINS.has(origin))) {
    return json({ error: "forbidden" }, 403);
  }

  const jar = await cookies();
  try {
    // Already counted: hand back the current number, don't add another.
    if (jar.has(COOKIE)) {
      return json({ count: await readCount(), joined: true });
    }
    const count = await increment();
    jar.set(COOKIE, "1", {
      maxAge: 10 * YEAR_S,
      httpOnly: true,
      secure: !local,
      sameSite: "lax",
      path: "/",
    });
    return json({ count, joined: true });
  } catch (error) {
    console.error("visitor increment failed", error);
    return json({ error: "unavailable" }, 503);
  }
}
