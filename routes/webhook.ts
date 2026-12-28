import { attachObserver } from "./observer.ts";
import { Hono } from "hono";
import type { Context } from "hono";
import { Webhook } from "svix";
import { makeSession } from "./agent.ts";
import { getErrorText, makeHeaders, makeUrl } from "./utils.ts";

const webhook = new Hono();
const INCOMING_EVENT = "live.transport.incoming";
const CONNECTED_EVENT = "live.transport.connected";

webhook.post("/", async (c) => {
  const signingSecret = process.env.OPENAI_SIGNING_SECRET;
  if (!signingSecret) {
    console.error("🔴 webhook secret not configured");
    return c.text("Webhook signing secret is not configured", 503);
  }

  const body = await c.req.text();
  try {
    new Webhook(signingSecret).verify(
      body,
      Object.fromEntries(c.req.raw.headers.entries()),
    );
  } catch (error) {
    console.error(`🔴 webhook verification failed: ${error}`);
    return c.text("Invalid signature", 401);
  }

  let payload: any;
  try {
    payload = JSON.parse(body);
  } catch {
    return c.text("Invalid webhook payload", 400);
  }

  if (payload?.type === CONNECTED_EVENT) {
    return handleConnected(c, payload.data);
  } else if (payload?.type === INCOMING_EVENT) {
    return handleIncoming(c, payload?.data);
  }

  console.log("ℹ️ ignoring webhook event:", payload?.type);
  return c.newResponse(null, 204);
});

function handleConnected(c: Context, data: any) {
  const sessionId = data?.session_id;
  if (typeof sessionId !== "string" || !sessionId) {
    return c.text("Missing session ID", 400);
  }

  console.log("✅ connected webhook session:", sessionId);
  attachObserver(sessionId);
  return c.newResponse(null, 204);
}

async function handleIncoming(c: Context, data: any) {
  const { type, session_id: sessionId, sip_headers: sipHeaders } = data ?? {};
  if (type && type !== "sip") {
    console.log("ℹ️ ignoring non-SIP transport:", type);
    return c.newResponse(null, 204);
  }
  if (typeof sessionId !== "string" || !sessionId) {
    return c.text("Missing session ID", 400);
  }

  const toNumber = getNumberFromSipHeader(sipHeaders, "to");
  const fromNumber = getNumberFromSipHeader(sipHeaders, "from");
  console.log("✅ verified incoming webhook:", sessionId, fromNumber, toNumber);

  if (!process.env.OPENAI_API_KEY) {
    return c.text("OpenAI API key is not configured", 503);
  }

  const response = await fetch(makeUrl(sessionId, "accept"), {
    method: "POST",
    headers: makeHeaders("application/json"),
    body: JSON.stringify({ session: makeSession(false) }),
  });
  if (!response.ok) {
    console.error(`🔴 accept failed: ${await getErrorText(response)}`);
    return c.text("Internal error", 500);
  }

  console.log("✅ call accepted:", sessionId);
  attachObserver(sessionId);
  return c.newResponse(null, 204);
}

function getNumberFromSipHeader(headers: any, name: string) {
  const header = headers?.find(
    (item: any) => item.name.toLowerCase() === name,
  )?.value;
  const match = header?.match(/sip:\+?(\d+)@/);
  return match ? `+${match[1]}` : undefined;
}

export default webhook;
