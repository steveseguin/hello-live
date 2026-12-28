import { ObserverClient, ObserverHandler } from "./observer.ts";
import { getErrorText, makeHeaders, makeUrl } from "./utils.ts";

const MODEL = "gpt-live-1.2";
const BACKEND_MODEL = "gpt-6.1-terra";
const VOICE = "marin";
const DATE = new Date().toLocaleDateString();
const IDLE_TIMEOUT_S = 10;
const MAX_CALL_MS = 180 * 1000; // hard cap on call length to prevent abuse

// Instructions for the GPT-Live voice model: conversation style + when to delegate.
const INSTRUCTIONS = `
  As soon as the session starts, without waiting for the user to speak, greet the user in English
  and tell them that you're an AI assistant powered by GPT-Live 1.2, which now supports video.
  Then ask if there's anything you can help with.

  When the user says goodbye or you think the call is over, say a brief goodbye and then
  ask the backend to end the call.
  The current date is ${DATE}.
`;

// Instructions for the delegated Responses backend: business rules + tool use.
const BACKEND_INSTRUCTIONS = `
  You support a live voice conversation. Keep results short and factual.
  When asked to end the call, call the end_call function.
  The current date is ${DATE}.
`;

const HANGUP_TOOL = {
  type: "function",
  name: "end_call",
  description: `
    Use this function to hang up the call when the user says goodbye
    or otherwise indicates they are about to end the call.`,
  parameters: { type: "object", properties: {}, additionalProperties: false },
};

const SEARCH_TOOL = {
  type: "web_search",
};

const BACKEND = {
  type: "responses",
  responses: {
    model: BACKEND_MODEL,
    instructions: BACKEND_INSTRUCTIONS,
    tools: [HANGUP_TOOL, SEARCH_TOOL],
    tool_choice: "auto",
    parallel_tool_calls: false,
  },
};

// Builds session configuration and handles runtime events.
class AgentHandler implements ObserverHandler {
  static makeSession(videoEnabled = false) {
    return {
      model: MODEL,
      instructions: INSTRUCTIONS,
      audio: { output: { voice: VOICE } },
      delegation: BACKEND,
      wake_policy: { type: "speech" },
      ...(videoEnabled ? {} : { idle_timeout_s: IDLE_TIMEOUT_S }),
    };
  }

  private audioActive = false;
  private callEnding = false;
  private timeout?: ReturnType<typeof setTimeout>;
  constructor(
    private client: ObserverClient,
    private sessionId: string,
  ) {}
  onInit() {
    // The greeting is baked into the session instructions; just arm the
    // max-duration timer.
    this.timeout = setTimeout(() => {
      console.log(`⏰ call exceeded ${MAX_CALL_MS / 1000}s, hanging up`);
      this.hangup();
    }, MAX_CALL_MS);
  }
  onClosed() {
    clearTimeout(this.timeout);
  }
  async onTool(name: string, _args: any, callId: string) {
    if (name == HANGUP_TOOL.name) {
      // Return the tool result and let the backend response finish.
      this.client.sendToolResult(callId, JSON.stringify({ status: "ok" }));
      this.client.createResponse();
      // If audio is playing, defer the hangup until it finishes.
      // Otherwise, end the call now.
      if (this.audioActive) {
        this.callEnding = true;
      } else {
        await this.hangup();
      }
    }
  }
  async onOutputAudioStarted() {
    this.audioActive = true;
  }
  async onOutputAudioStopped() {
    // Shut down the call and websocket once audio has finished spooling.
    this.audioActive = false;
    if (this.callEnding) {
      await this.hangup();
    }
  }
  async onOutputAudioCleared() {
    this.audioActive = false;
  }
  private async hangup() {
    clearTimeout(this.timeout);
    const url = makeUrl(this.sessionId, "hangup");
    const resp = await fetch(url, { method: "POST", headers: makeHeaders() });
    if (!resp.ok) {
      console.error(`🔴 end call failed: ${await getErrorText(resp)}`);
      return;
    }

    console.log("✅ call ended");
  }
}

export const makeSession = AgentHandler.makeSession;

// Creates the runtime handler for the session.
export function createHandler(client: ObserverClient, sessionId: string) {
  return new AgentHandler(client, sessionId);
}
