// Serves broken-api/, whose one handler file fails to load, and sends a request
// while that file is still loading. If Node keeps running anyway, this prints
// `still running` after 2 seconds and exits without an error.
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import express from "express";
import autoRouter from "../index.js";

// The folder this file is in, in a way that works on Node.js 18, which has no
// `import.meta.dirname`.
const HERE = dirname(fileURLToPath(import.meta.url));
const dir = join(HERE, "broken-api");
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
