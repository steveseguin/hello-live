import { serve } from "@hono/node-server";
import handler from "./main.tsx";

const port = Number(process.env.PORT || 5000);
serve({ fetch: handler, hostname: "0.0.0.0", port }, () => {
  console.log("Listening on port", port);
});
