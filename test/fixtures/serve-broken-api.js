// Serves broken-api/ and sends a request that waits on the broken handler
// file while it loads. Prints "still running" if Node doesn't stop.
import express from "express";
import { fileURLToPath } from "node:url";
import autoRouter from "../../index.js";

const dir = fileURLToPath(new URL("broken-api", import.meta.url));
const app = express();
app.use(autoRouter(dir));

const server = app.listen(0, "127.0.0.1", () => {
  const { port } = server.address();
  fetch(`http://127.0.0.1:${port}/broken`).catch(() => {});
});

setTimeout(() => {
  console.log("still running");
  process.exit(0);
}, 2000);
