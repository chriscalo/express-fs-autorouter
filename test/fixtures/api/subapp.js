// The sub-app example from the README.
const express = require("express");

const handler = express();
module.exports = handler;

handler
  .route("/{*splat}")
  .get((req, res) => {
    res.json({ handler: "subapp" });
  });
