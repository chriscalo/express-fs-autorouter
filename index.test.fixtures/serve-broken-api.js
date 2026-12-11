// Serves broken-api/, whose one handler file fails to load, and sends a request
// while that file is still loading. If Node keeps running anyway, this prints
// `still running` after 2 seconds and exits without an error.
import { join } from "node:path";
import express from "express";
import autoRouter from "../index.js";

const dir = join(import.meta.dirname, "broken-api");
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
