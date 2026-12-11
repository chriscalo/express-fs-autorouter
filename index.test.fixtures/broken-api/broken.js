// A handler file that fails to load a moment after the server has started, so
// a request can arrive and wait on it first.
import { setTimeout as delay } from "node:timers/promises";

await delay(200);
throw new Error("broken handler file");
