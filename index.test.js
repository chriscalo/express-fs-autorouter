import { after, describe, test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import express from "express";
import defaultExport, { autoRouter } from "./index.js";

// The folder this file is in. `import.meta.dirname` says the same thing more
// simply, but it needs Node.js 20.11, and this package supports Node.js 18.
const HERE = dirname(fileURLToPath(import.meta.url));
const API_DIR = join(HERE, "fixtures", "api");
const SLOW_API_DIR = join(HERE, "fixtures", "slow-api");
const BROKEN_API_SCRIPT = join(HERE, "fixtures", "serve-broken-api.js");

const JSON_CONTENT_TYPE = /json/;
const ERROR_MESSAGE_LINE = /^Error: (?<message>.+)$/m;

describe("exports", () => {
  test("exports required functions", () => {
    assert.strictEqual(typeof defaultExport, "function");
    assert.strictEqual(typeof autoRouter, "function");
  });
  
  test("exports the same function by default and by name", () => {
    const expected = autoRouter;
    const actual = defaultExport;
    assert.strictEqual(actual, expected);
  });
});

describe("autoRouter function", () => {
  test("has correct name", () => {
    const expected = "autoRouter";
    const actual = autoRouter.name;
    assert.strictEqual(actual, expected);
  });
  
  test("returns an Express app", () => {
    const app = autoRouter(API_DIR);
    assert.ok(isExpressApp(app));
  });
});

describe("routes from handler files", async () => {
  const server = await listen(appWithErrorHandler(autoRouter(API_DIR)));
  after(() => server.close());
  const origin = originOf(server);
  
  test("maps index.js to its folder's path", async () => {
    const expected = [
      { status: 200, body: { handler: "index", params: {} } },
      { status: 200, body: { handler: "accounts", params: {} } },
    ];
    const actual = [
      await request(origin, "GET", "/"),
      await request(origin, "GET", "/accounts"),
    ];
    assert.deepStrictEqual(actual, expected);
  });
  
  test("maps any other file to its name", async () => {
    const expected = {
      status: 200,
      body: { handler: "login", method: "GET", params: {} },
    };
    const actual = await request(origin, "GET", "/login");
    assert.deepStrictEqual(actual, expected);
  });
  
  test("matches a path with or without a trailing slash", async () => {
    const expected = [
      { status: 200, body: { handler: "login", method: "GET", params: {} } },
      { status: 200, body: { handler: "accounts", params: {} } },
    ];
    const actual = [
      await request(origin, "GET", "/login/"),
      await request(origin, "GET", "/accounts/"),
    ];
    assert.deepStrictEqual(actual, expected);
  });
  
  test("routes every HTTP method to the file", async () => {
    const expected = {
      status: 200,
      body: { handler: "login", method: "POST", params: {} },
    };
    const actual = await request(origin, "POST", "/login");
    assert.deepStrictEqual(actual, expected);
  });
  
  test("turns a [name] folder into a route parameter", async () => {
    const expected = [
      { status: 200, body: { handler: "account", params: { id: "42" } } },
      { status: 200, body: { handler: "account", params: { id: "42" } } },
      { status: 200, body: { handler: "settings", params: { id: "42" } } },
    ];
    const actual = [
      await request(origin, "GET", "/accounts/42"),
      await request(origin, "GET", "/accounts/42/"),
      await request(origin, "GET", "/accounts/42/settings"),
    ];
    assert.deepStrictEqual(actual, expected);
  });
  
  test("decodes a route parameter", async () => {
    const expected = {
      status: 200,
      body: { handler: "account", params: { id: "a b" } },
    };
    const actual = await request(origin, "GET", "/accounts/a%20b/");
    assert.deepStrictEqual(actual, expected);
  });
  
  test("matches paths case-insensitively, as Express does", async () => {
    const expected = {
      status: 200,
      body: { handler: "login", method: "GET", params: {} },
    };
    const actual = await request(origin, "GET", "/LOGIN");
    assert.deepStrictEqual(actual, expected);
  });
  
  test("matches a file name with route path syntax literally", async () => {
    const expected = { status: 200, body: { handler: "odd(name)" } };
    const actual = await request(origin, "GET", "/odd(name)");
    assert.deepStrictEqual(actual, expected);
  });
  
  test("returns 404 for paths with no file", async () => {
    const expected = [404, 404, 404, 404];
    const actual = [
      await statusOf(origin, "/nope"),
      await statusOf(origin, "/index"),
      await statusOf(origin, "/accounts/42/extra"),
      // Only the literal path `/odd(name)` should reach `odd(name).js`.
      await statusOf(origin, "/oddname"),
    ];
    assert.deepStrictEqual(actual, expected);
  });
  
  test("serves the README's sub-app example", async () => {
    const expected = [
      { status: 200, body: { handler: "subapp" } },
      { status: 200, body: { handler: "subapp" } },
    ];
    const actual = [
      await request(origin, "GET", "/subapp"),
      await request(origin, "GET", "/subapp/"),
    ];
    assert.deepStrictEqual(actual, expected);
  });
  
  test("loads CommonJS handler files", async () => {
    const expected = { status: 200, body: { handler: "legacy" } };
    const actual = await request(origin, "GET", "/legacy/");
    assert.deepStrictEqual(actual, expected);
  });
  
  test("passes requests on when a file exports an error handler", async () => {
    const expected = 404;
    const actual = await statusOf(origin, "/error-handler");
    assert.strictEqual(actual, expected);
  });
  
  test("sends an async handler's error to error middleware", async () => {
    const expected = {
      status: 500,
      body: { error: "async handler failed" },
    };
    const actual = await request(origin, "GET", "/async-error");
    assert.deepStrictEqual(actual, expected);
  });
});

describe("the app autoRouter() returns", () => {
  test("runs param() callbacks for [name] folder routes", async (context) => {
    const api = autoRouter(API_DIR);
    api.param("id", (req, res, next, id) => {
      res.set("X-Account-Id", id);
      next();
    });
    const server = await listen(api);
    context.after(() => server.close());
    const origin = originOf(server);
    
    const expected = { status: 200, accountId: "42" };
    const response = await fetch(new URL("/accounts/42/", origin));
    const actual = {
      status: response.status,
      accountId: response.headers.get("X-Account-Id"),
    };
    assert.deepStrictEqual(actual, expected);
  });
  
  test("runs routes before middleware added afterward", async (context) => {
    const api = autoRouter(API_DIR);
    api.use((req, res) => {
      res.status(418).send("caller fallback");
    });
    const server = await listen(api);
    context.after(() => server.close());
    const origin = originOf(server);
    
    const expected = [200, 418];
    const actual = [
      await statusOf(origin, "/login"),
      await statusOf(origin, "/nope"),
    ];
    assert.deepStrictEqual(actual, expected);
  });
});

describe("a handler file that is still loading", () => {
  test("makes a request wait for it, then handles it", async (context) => {
    const server = await listen(autoRouter(SLOW_API_DIR));
    context.after(() => server.close());
    const origin = originOf(server);
    
    const expected = { status: 200, body: { handler: "slow" } };
    const actual = await request(origin, "GET", "/slow");
    assert.deepStrictEqual(actual, expected);
  });
});

describe("a handler file that fails to load", () => {
  test("stops Node, even when a request is waiting on it", () => {
    const { status, stderr } = spawnSync(
      process.execPath,
      [BROKEN_API_SCRIPT],
      { encoding: "utf8" },
    );
    
    const expected = { status: 1, error: "broken handler file" };
    const actual = {
      status,
      error: ERROR_MESSAGE_LINE.exec(stderr)?.groups.message,
    };
    assert.deepStrictEqual(actual, expected);
  });
});

function isExpressApp(value) {
  return (
    typeof value === "function" &&
    typeof value.listen === "function" &&
    typeof value.param === "function"
  );
}

function appWithErrorHandler(router) {
  const app = express();
  app.use(router);
  app.use(function sendErrorAsJson(error, req, res, next) {
    res.status(500).json({ error: error.message });
  });
  return app;
}

async function listen(app) {
  const server = app.listen(0, "127.0.0.1");
  await new Promise((done) => server.once("listening", done));
  return server;
}

function originOf(server) {
  const { port } = server.address();
  return `http://127.0.0.1:${port}`;
}

async function request(origin, method, path) {
  const response = await fetch(new URL(path, origin), { method });
  const contentType = response.headers.get("Content-Type");
  const body = JSON_CONTENT_TYPE.test(contentType) ?
    await response.json() :
    await response.text();
  return { status: response.status, body };
}

async function statusOf(origin, path) {
  const response = await fetch(new URL(path, origin));
  return response.status;
}
