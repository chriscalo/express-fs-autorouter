// A handler file that takes a moment to load, so a request can arrive first.
import { setTimeout as delay } from "node:timers/promises";

await delay(200);

export default function slow(req, res) {
  res.json({ handler: "slow" });
};
