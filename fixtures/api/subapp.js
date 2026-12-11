// The sub-app example from the README.
import express from "express";

const handler = express();
export default handler;

handler
  .route("/{*splat}")
  .get((req, res) => {
    res.json({ handler: "subapp" });
  });
