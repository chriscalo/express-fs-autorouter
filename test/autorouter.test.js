import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import express from "express";
import autoRouter from "../index.js";

const apiDir = fileURLToPath(new URL("fixtures/api", import.meta.url));

const JSON_CONTENT_TYPE = /json/;
const BROKEN_HANDLER_ERROR = /broken handler file/;
const STILL_RUNNING = /still running/;

function requestFrom(port, method, path) {
  return new Promise((done, fail) => {
    const req = http.request({ host: "127.0.0.1", port, method, path });
    req.on("response", (res) => {
      let body = "";
      res.setEncoding("utf8");
      res.on("data", (chunk) => body += chunk);
      res.on("end", () => {
        const isJson = JSON_CONTENT_TYPE.test(res.headers["content-type"]);
        done({
          status: res.statusCode,
          headers: res.headers,
          body: isJson ? JSON.parse(body) : body,
        });
      });
    });
    req.on("error", fail);
    req.end();
  });
}

async function listen(app) {
  const server = app.listen(0);
  await new Promise((done) => server.once("listening", done));
  return server;
}

describe("autoRouter() on Express 5", () => {
  let server;
  let port;
  
  before(async () => {
    const app = express();
    app.use(autoRouter(apiDir));
    app.use((err, req, res, next) => {
      res.status(500).json({ error: err.message });
    });
    server = await listen(app);
    port = server.address().port;
  });
  
  after(() => {
    server.close();
  });
  
  function request(method, path) {
    return requestFrom(port, method, path);
  }
  
  it("maps index.js to the folder path", async () => {
    const res = await request("GET", "/");
    assert.equal(res.status, 200);
    assert.deepEqual(res.body, { handler: "index", params: {} });
  });
  
  it("maps a file to its name, for every method, with or without a trailing slash", async () => {
    for (const method of ["GET", "POST"]) {
      for (const path of ["/login", "/login/"]) {
        const res = await request(method, path);
        assert.equal(res.status, 200, `${method} ${path}`);
        assert.equal(res.body.handler, "login");
        assert.equal(res.body.method, method);
      }
    }
  });
  
  it("maps a nested index.js with or without a trailing slash", async () => {
    for (const path of ["/accounts", "/accounts/"]) {
      const res = await request("GET", path);
      assert.equal(res.status, 200, path);
      assert.equal(res.body.handler, "accounts");
    }
  });
  
  it("turns a [name] folder into a route parameter", async () => {
    for (const path of ["/accounts/42", "/accounts/42/"]) {
      const res = await request("GET", path);
      assert.equal(res.status, 200, path);
      assert.deepEqual(res.body, { handler: "account", params: { id: "42" } });
    }
    const settings = await request("GET", "/accounts/42/settings");
    assert.deepEqual(settings.body, { handler: "settings", params: { id: "42" } });
    const decoded = await request("GET", "/accounts/a%20b/");
    assert.deepEqual(decoded.body.params, { id: "a b" });
  });
  
  it("matches paths case-insensitively, as Express does by default", async () => {
    const res = await request("GET", "/LOGIN");
    assert.equal(res.status, 200);
    assert.equal(res.body.handler, "login");
  });
  
  it("returns 404 for paths with no file", async () => {
    for (const path of ["/nope", "/index", "/accounts/42/extra"]) {
      const res = await request("GET", path);
      assert.equal(res.status, 404, path);
    }
  });
  
  it("matches file names with route path syntax in them literally", async () => {
    const res = await request("GET", "/odd(name)");
    assert.equal(res.status, 200);
    assert.equal(res.body.handler, "odd(name)");
    const other = await request("GET", "/oddname");
    assert.equal(other.status, 404);
  });
  
  it("serves the README's sub-app example", async () => {
    for (const path of ["/subapp", "/subapp/"]) {
      const res = await request("GET", path);
      assert.equal(res.status, 200, path);
      assert.equal(res.body.handler, "subapp");
    }
  });
  
  it("loads CommonJS handler files too", async () => {
    const res = await request("GET", "/legacy/");
    assert.equal(res.status, 200);
    assert.deepEqual(res.body, { handler: "legacy" });
  });
  
  it("passes a rejected promise from an async handler to the error handler", async () => {
    const res = await request("GET", "/async-error");
    assert.equal(res.status, 500);
    assert.deepEqual(res.body, { error: "async handler failed" });
  });
});

describe("the app autoRouter() returns", () => {
  it("runs its param() callbacks for [name] folder routes", async () => {
    const api = autoRouter(apiDir);
    api.param("id", (req, res, next, id) => {
      res.set("X-Account-Id", id);
      next();
    });
    const server = await listen(api);
    try {
      const res = await requestFrom(server.address().port, "GET", "/accounts/42/");
      assert.equal(res.status, 200);
      assert.equal(res.headers["x-account-id"], "42");
      assert.equal(res.body.handler, "account");
    } finally {
      server.close();
    }
  });
  
  it("runs its routes before middleware added to it afterward", async () => {
    const api = autoRouter(apiDir);
    api.use((req, res) => {
      res.status(418).send("caller fallback");
    });
    const server = await listen(api);
    try {
      const { port } = server.address();
      const login = await requestFrom(port, "GET", "/login");
      assert.equal(login.status, 200);
      assert.equal(login.body.handler, "login");
      const nope = await requestFrom(port, "GET", "/nope");
      assert.equal(nope.status, 418);
    } finally {
      server.close();
    }
  });
});

describe("a handler file that fails to load", () => {
  it("stops Node, even when a request is waiting on it", () => {
    const script = fileURLToPath(
      new URL("fixtures/serve-broken-api.js", import.meta.url),
    );
    const result = spawnSync(process.execPath, [script], { encoding: "utf8" });
    assert.notEqual(result.status, 0);
    assert.doesNotMatch(result.stdout, STILL_RUNNING);
    assert.match(result.stderr, BROKEN_HANDLER_ERROR);
  });
});
