const LIVE_BASE_URL = "https://api.openai.com/v1/live/sessions";
const LIVE_WS_URL = "wss://api.openai.com/v1/live/sessions";
const OPENAI_API_KEY = process.env.OPENAI_API_KEY;

// Builds the URL for a GPT-Live API endpoint.
export function makeUrl(sessionId?: string, action?: string) {
  if (!sessionId) {
    // create session (POST, WebRTC)
    return LIVE_BASE_URL;
  }
  if (action) {
    // accept, reject, hangup, refer (POST)
    return `${LIVE_BASE_URL}/${encodeURIComponent(sessionId)}/${action}`;
  }
  // sideband observer (web socket)
  return `${LIVE_WS_URL}/${sessionId}/attach`;
}

// Builds the headers for a GPT-Live API endpoint.
export function makeHeaders(contentType?: string) {
  if (!OPENAI_API_KEY) throw new Error("OpenAI API key is not configured");
  const obj: Record<string, string> = {
    Authorization: `Bearer ${OPENAI_API_KEY}`,
  };
  if (contentType) obj["Content-Type"] = contentType;
  return obj;
}

// Debug helper for printing GPT-Live API errors.
export async function getErrorText(resp: Response) {
  const errBody = await resp.text().catch(() => "<no body>");
  return `${resp.status} ${resp.statusText}: ${errBody}`;
}
