import WebSocket from "ws";
import { createHandler } from "./agent.ts";
import { makeHeaders, makeUrl } from "./utils.ts";

export interface ObserverHandler {
  onInit(): void;
  onClosed(): void;
  onTool(name: string, args: any, callId: string): void;
  onOutputAudioStarted(): void;
  onOutputAudioStopped(): void;
  onOutputAudioCleared(): void;
}

const observers = new Map<string, ObserverClient>();

export function attachObserver(sessionId: string) {
  const existing = observers.get(sessionId);
  if (existing) return existing;

  const client = new ObserverClient(sessionId, () => {
    if (observers.get(sessionId) === client) observers.delete(sessionId);
  });
  observers.set(sessionId, client);
  return client;
}

// ObserverClient attaches a sideband websocket to an existing GPT-Live session.
export class ObserverClient {
  private ws: WebSocket;
  private handler: ObserverHandler;

  constructor(sessionId: string, private readonly onClosed?: () => void) {
    const url = makeUrl(encodeURIComponent(sessionId));
    this.ws = new WebSocket(url, { headers: makeHeaders() });
    this.ws.on("open", () => this.handleOpen());
    this.ws.on("message", (data) => this.handleMessage(JSON.parse(data.toString())));
    this.ws.on("error", (err) => this.handleError(err));
    this.ws.on("close", (code) => this.handleClose(code));
    this.handler = createHandler(this, sessionId);
  }
  // Starts or continues delegated backend (Responses) work.
  createResponse() {
    this.sendMessage({ type: "response.create" });
  }
  // Returns a function call result to the delegated backend.
  sendToolResult(callId: string, output: string) {
    this.sendMessage({
      type: "response.item.create",
      item: { type: "function_call_output", call_id: callId, output },
    });
  }
  private sendMessage(message: any) {
    this.ws.send(JSON.stringify(message));
  }
  private handleOpen() {
    // The session is already running; do not send session.start.
    console.log("✅ websocket connected");
    this.handler.onInit();
  }
  private async handleMessage(message: any) {
    // Ignore verbose messages: top-level deltas, nested Responses deltas,
    // and reflected input audio.
    const isVerbose = message.type?.endsWith(".delta") ||
      message.event?.type?.endsWith(".delta") ||
      message.type === "session.input_audio.append";
    if (!isVerbose) {
      console.log(message);
    }
    switch (message.type) {
      case "response.event": {
        // Nested Responses events arrive wrapped in an envelope.
        const inner = message.event;
        if (
          inner?.type === "response.output_item.done" &&
          inner.item?.type === "function_call"
        ) {
          this.handler.onTool(
            inner.item.name,
            inner.item.arguments,
            inner.item.call_id,
          );
        }
        break;
      }
      case "session.closed":
        console.log(
          `session closed: reason=${message.reason} usage=${
            JSON.stringify(message.usage)
          }`,
        );
        break;
      case "error":
        console.error(`🔴 session error: ${JSON.stringify(message.error)}`);
        break;
    }
  }
  private handleError(err: Error) {
    console.error(`🔴 websocket failed: ${err.message}`);
  }
  private handleClose(code: number) {
    console.log(`websocket closed: ${code}`);
    this.handler.onClosed();
    this.onClosed?.();
  }
}
