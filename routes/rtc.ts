import { Hono } from "hono";
import { makeSession } from "./agent.ts";
import { getErrorText, makeHeaders } from "./utils.ts";

const rtc = new Hono();
const LIVE_CONNECTIONS_URL = "https://api.openai.com/v1/live/connections";

// Exchange a page-load SDP offer for an Instant Connect ticket.
rtc.post("/", async (c) => {
  if (!process.env.OPENAI_API_KEY) return c.text("OpenAI API key is not configured", 503);
  const offer = await c.req.text();
  if (!offer.trim()) return c.text("SDP offer is required", 400);
  const videoEnabled = /^m=video\s+[1-9]\d*\s/m.test(offer);

  const response = await fetch(LIVE_CONNECTIONS_URL, {
    method: "POST",
    headers: makeHeaders("application/json"),
    body: JSON.stringify({
      session: makeSession(videoEnabled),
      transport: { type: "webrtc", sdp: offer, dcid: 0 },
    }),
  });
  if (!response.ok) {
    console.error(`🔴 instant connection ticket failed: ${await getErrorText(response)}`);
    return c.text("Internal error", 500);
  }

  const ticket = await response.json();
  const answer = ticket?.transport?.sdp;
  if (typeof answer !== "string" || !answer) {
    return c.text("Missing SDP answer in connection ticket", 502);
  }

  console.log("✅ Instant Connect ticket prepared");
  return new Response(answer, {
    status: 201,
    headers: {
      "Content-Type": "application/sdp",
      "Cache-Control": "private, no-store",
    },
  });
});

export default rtc;
