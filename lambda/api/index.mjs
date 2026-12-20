// The site's only server code. The site itself is a static export; Amplify
// rewrite rules forward three paths to this function's URL:
//
//   /api/visitor   the live visitor count
//   /api/rum       the navigation-timing beacon
//   /<slug>        a private file, forwarded here as /f/<slug>
//
// Runs on the Node.js Lambda runtime, which ships the AWS SDK, so there is no
// bundling: scripts/deploy-api.sh zips this directory as is. Nothing secret
// lives in this file — the slug and the file's location are env vars.
import {
  DynamoDBClient,
  GetItemCommand,
  UpdateItemCommand,
} from "@aws-sdk/client-dynamodb";

const text = (statusCode, body = "") => ({
  statusCode,
  headers: { "Content-Type": "text/plain", "Cache-Control": "no-store" },
  body,
});
const json = (body, statusCode = 200, cookies) => ({
  statusCode,
  headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
  body: JSON.stringify(body),
  ...(cookies ? { cookies } : {}),
});

// --- /api/visitor -----------------------------------------------------------
//
// One DynamoDB item holds one number. GET reads it; POST adds one atomically
// (UpdateItem returns the post-increment value, so concurrent visitors each
// get their own number) and sets a cookie so the same browser is never
// counted twice. The item doesn't need seeding: the first increment starts
// from SEED, the visits the RUM beacon logged before this counter existed.

const TABLE = "thenathan-li-visitors";
const KEY = { id: { S: "count" } };
const SEED = 666;
const COOKIE = "visited";
const TEN_YEARS_S = 60 * 60 * 24 * 365 * 10;

// The site's own origins. A POST from anywhere else is someone scripting the
// counter, not a visitor — cheap to stop, so stop it. EXTRA_ORIGIN lets a
// test deployment in without a code change.
const ORIGINS = new Set(
  [
    "https://thenathan.li",
    "https://www.thenathan.li",
    "https://main.d3gvbx9w7n4ar2.amplifyapp.com",
    process.env.EXTRA_ORIGIN,
  ].filter(Boolean),
);

const dynamo = new DynamoDBClient({});

async function readCount() {
  const { Item } = await dynamo.send(
    new GetItemCommand({ TableName: TABLE, Key: KEY, ConsistentRead: true }),
  );
  return Item?.n?.N ? Number(Item.n.N) : SEED;
}

async function increment() {
  const { Attributes } = await dynamo.send(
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

async function visitor(event, method) {
  const joined = (event.cookies ?? []).some((c) => c.startsWith(`${COOKIE}=`));

  if (method === "GET") {
    try {
      return json({ count: await readCount(), joined });
    } catch (error) {
      console.error("visitor read failed", error);
      return json({ error: "unavailable" }, 503);
    }
  }

  if (method !== "POST") return text(405);
  if (!ORIGINS.has(event.headers?.origin)) {
    return json({ error: "forbidden" }, 403);
  }
  try {
    // Already counted: hand back the current number, don't add another.
    if (joined) return json({ count: await readCount(), joined: true });
    const count = await increment();
    return json({ count, joined: true }, 200, [
      `${COOKIE}=1; Max-Age=${TEN_YEARS_S}; Path=/; HttpOnly; Secure; SameSite=Lax`,
    ]);
  } catch (error) {
    console.error("visitor increment failed", error);
    return json({ error: "unavailable" }, 503);
  }
}

// --- /api/rum ---------------------------------------------------------------
//
// Receives a one-shot navigation-timing beacon from the layout's inline
// script and echoes it into this function's log, which lands in CloudWatch
// (/aws/lambda/<function name>). No storage of its own — filter the log group
// for "RUM" to read real-visitor timings.

const NUMBER_FIELDS = ["dns", "tcp", "tls", "ttfb", "dcl", "load", "transfer"];
const STRING_FIELDS = ["proto", "type", "path", "ua"];

// Clamp to a day in ms so a garbage payload can't flood the log.
const num = (v) => {
  const n = Number(v);
  return Number.isFinite(n) ? Math.min(Math.max(n, 0), 86_400_000) : -1;
};

function rum(event, method) {
  if (method !== "POST") return text(405);

  let body;
  try {
    const raw = event.isBase64Encoded
      ? Buffer.from(event.body ?? "", "base64").toString("utf8")
      : (event.body ?? "");
    body = JSON.parse(raw);
  } catch {
    return text(400);
  }
  if (!body || typeof body !== "object") return text(400);

  const record = {};
  for (const f of NUMBER_FIELDS) record[f] = num(body[f]);
  for (const f of STRING_FIELDS) record[f] = String(body[f] ?? "").slice(0, 120);

  // Slow loads attach their worst subresources: path, start, duration,
  // protocol, transfer bytes.
  if (Array.isArray(body.slow)) {
    record.slow = body.slow.slice(0, 5).map((e) => {
      const item = e ?? {};
      return {
        p: String(item.p ?? "").slice(0, 120),
        s: num(item.s),
        d: num(item.d),
        // Wait (start → first byte) vs download (first byte → done): -1 when
        // the browser withholds responseStart.
        w: item.w === -1 ? -1 : num(item.w),
        dl: item.dl === -1 ? -1 : num(item.dl),
        pr: String(item.pr ?? "").slice(0, 20),
        b: num(item.b),
      };
    });
  }

  console.log("RUM", JSON.stringify(record));
  return { statusCode: 204 };
}

// --- /f/<slug> --------------------------------------------------------------
//
// Returns a private S3 object inline. The hosting rule maps the discreet
// public path /<slug> to /f/<slug> here, so the object's location never
// leaves the server and the browser URL is unchanged. The slug is checked
// again here because this function's own URL is public.

// A function URL response tops out at 6 MB, and base64 adds a third.
const MAX_FILE_BYTES = 4 * 1024 * 1024;

async function file(method) {
  if (method !== "GET") return text(405);

  const bucket = process.env.FILE_S3_BUCKET;
  const key = process.env.FILE_S3_KEY;
  if (!bucket || !key) return text(500, "Not configured");

  // Loaded here, not at the top: only this route needs the S3 client, and
  // the other two shouldn't pay for it on a cold start.
  const { GetObjectCommand, S3Client } = await import("@aws-sdk/client-s3");
  const client = new S3Client({
    region: process.env.FILE_S3_REGION || undefined,
  });

  let bytes;
  try {
    const obj = await client.send(
      new GetObjectCommand({ Bucket: bucket, Key: key }),
    );
    if (!obj.Body) return text(404, "Not Found");
    if ((obj.ContentLength ?? 0) > MAX_FILE_BYTES) {
      console.error("file too large for a function URL response");
      return text(500, "Unavailable");
    }
    bytes = await obj.Body.transformToByteArray();
  } catch (error) {
    console.error("file read failed", error);
    return text(500, "Unavailable");
  }

  const downloadName = process.env.FILE_DOWNLOAD_NAME;
  return {
    statusCode: 200,
    headers: {
      "Content-Type": "application/pdf",
      // Open in the browser rather than force a download.
      "Content-Disposition": downloadName
        ? `inline; filename="${downloadName}"`
        : "inline",
      "Cache-Control": "no-store",
      "X-Robots-Tag": "noindex",
    },
    body: Buffer.from(bytes).toString("base64"),
    isBase64Encoded: true,
  };
}

// --- router -----------------------------------------------------------------

export async function handler(event) {
  const method = event.requestContext?.http?.method ?? "";
  const path = event.rawPath ?? "";

  if (path === "/api/visitor") return visitor(event, method);
  if (path === "/api/rum") return rum(event, method);

  const slug = process.env.FILE_SLUG;
  if (slug && path === `/f/${slug}`) return file(method);

  return text(404, "Not Found");
}
