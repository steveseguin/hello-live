import { serveHtml } from "./static.ts";
import { Hono } from "hono";
import rtc from "./routes/rtc.ts";
import webhook from "./routes/webhook.ts";

const SOURCE_URL = process.env.SOURCE_URL || "https://github.com/juberti-oai/hello-live";

const app = new Hono();
app.route("/rtc", rtc);
app.route("/webhook", webhook);
app.get("/source", (c) => c.redirect(SOURCE_URL));

app.get("/", () => serveHtml("index.html"));

export default app.fetch;
