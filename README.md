# Hello Live

[Try the demo](https://hello-live.replit.app/) or run your own GPT-Live voice agent with optional camera input and SIP calling.

## Run locally

Use Node.js 22 or newer and an OpenAI project with access to the Live API and the models in [routes/agent.ts](routes/agent.ts). Set `OPENAI_API_KEY` in your server environment or in Replit Secrets. Keep the key out of browser code.

```sh
git clone https://github.com/juberti-oai/hello-live.git
cd hello-live
npm ci
npm start
```

Open [localhost on port 5000](http://localhost:5000), choose whether to enable video, wait for **Ready**, then press **Start**. Allow microphone access and, if enabled, camera access. Press **Stop** to disconnect. Set `PORT` to change the listening port or `SOURCE_URL` to point the source link at your fork.

## How startup works

[The browser](frontend/index.html) creates a peer connection, negotiates data channel ID 0, and sends its SDP offer to [`POST /rtc`](routes/rtc.ts) on page load. The server requests an Instant Connect ticket from OpenAI and returns the SDP answer. Pressing **Start** applies that answer and requests media. The event log measures elapsed time from Start, including the arrival of `session.started`.

Chrome origin trial tokens are specific to a deployment. If your browser requires a trial for SCTP SNAP, add your own token to the HTML head.

## Webhooks and SIP

Set `OPENAI_SIGNING_SECRET` on the server and register your HTTPS `/webhook` URL for `live.transport.connected` and, for SIP, `live.transport.incoming`. Configure your SIP provider to route calls to your OpenAI project. The [webhook handler](routes/webhook.ts) verifies signatures, accepts incoming SIP calls, and attaches a [sideband WebSocket](routes/observer.ts) for session control. The agent uses that connection for the hangup tool and three-minute call timer.

## Before deploying

The sample listens on all interfaces and issues tickets without user authentication. Restrict access and rate-limit `/rtc` to control API costs. Use HTTPS outside localhost. Review server logging before handling real calls, since events can include conversation content and phone numbers.

## License

[MIT](LICENSE) © 2026 OpenAI
