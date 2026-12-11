import { join, parse, relative } from "node:path";
import { pathToFileURL } from "node:url";
import globby from "globby";
import express from "express";

const defaults = {
  // rename to filePattern?
  pattern: "**/*.js",
};

// A folder named in square brackets, like `[id]`, is a route parameter.
const ROUTE_PARAM_FOLDER = /\[(?<name>.*)\]/;

const BACKSLASHES = /\\/g;

// Characters that an Express route path reads as syntax instead of as text: `:`
// starts a parameter, `*` starts a wildcard, `{` and `}` mark an optional part,
// `\` escapes the next character, and Express throws on the rest, which it
// reserves for future use.
const ROUTE_PATH_SYNTAX = /[:*?+!(){}[\]\\]/g;

export default function autoRouter(dir = process.cwd(), options) {
  
  options = {
    ...defaults,
    ...options,
  };
  
  const pattern = join(dir, options.pattern);
  
  // FIXME: make this async
  const filePaths = globby.sync(pattern);
  
  const app = express();
  
  // Each route goes on the app now, in file order, without waiting for its
  // file to load. That keeps the routes ahead of any middleware the caller adds
  // to the returned app, and lets the app’s param() callbacks run for them.
  for (const filePath of filePaths) {
    const handlerLoaded = importHandler(filePath);
    stopNodeIfRejected(handlerLoaded);
    const routePath = toRoutePath(filePath, dir);
    app.all(routePath, async function handleOnceLoaded(req, res, next) {
      const handler = await handlerLoaded;
      if (isErrorHandler(handler)) {
        return next();
      }
      return handler(req, res, next);
    });
  }
  
  return app;
}

export { autoRouter };

// Handler files can be ES modules (`export default`) or CommonJS
// (`module.exports`); either way, import() puts the handler on `default`.
async function importHandler(filePath) {
  const handlerModule = await import(pathToFileURL(filePath).href);
  const handler = handlerModule.default;
  if (typeof handler !== "function") {
    throw new TypeError(`${filePath} must export a handler function`);
  }
  return handler;
}

// Express tells an error handler from a request handler by how many parameters
// it takes: `(error, req, res, next)` takes 4. Express never runs an error
// handler that is a route’s only handler, so a file that exports one gets a
// route that passes every request on. The route above takes 3 parameters so it
// can wait for the file, so it has to check the handler itself.
function isErrorHandler(handler) {
  return handler.length > 3;
}

// A handler file that fails to load should stop the server at startup, like
// any other startup error. Without this, a request waiting on the file would
// catch the error, and the server would keep running with a route that always
// fails. Throwing again from catch() leaves a rejected promise that nothing
// handles, and Node exits on an unhandled rejection.
function stopNodeIfRejected(promise) {
  promise.catch((error) => {
    throw error;
  });
}

function toRoutePath(filePath, dir) {
  const browserPath = toForwardSlashes(fileSystemToBrowserPath(filePath, dir));
  const routePath = toRouteSyntax(browserPath);
  return removeIndexAndExtension(routePath);
}

function fileSystemToBrowserPath(filePath, root) {
  const pathFromRootDirToFile = relative(root, filePath);
  const absoluteBrowserPath = join("/", pathFromRootDirToFile);
  return absoluteBrowserPath;
}

// force forward slashes because this is for a browser context
function toForwardSlashes(path) {
  return String(path).replace(BACKSLASHES, "/");
}

// Turns each `[name]` folder into a `:name` route parameter, and escapes every
// other folder and file name so it matches only itself.
function toRouteSyntax(path) {
  const { dir, base } = parse(path);
  const folders = dir.split("/").map(folderToRouteSyntax);
  return join(folders.join("/"), escapeRouteSyntax(base));
}

function folderToRouteSyntax(folder) {
  const match = ROUTE_PARAM_FOLDER.exec(folder);
  if (match) {
    return `:${match.groups.name}`;
  } else {
    return escapeRouteSyntax(folder);
  }
}

// Puts a backslash before each character Express would read as syntax, so the
// file `odd(name).js` gets the route path `/odd\(name\)`, which Express matches
// to the URL `/odd(name)`.
function escapeRouteSyntax(name) {
  return name.replace(ROUTE_PATH_SYNTAX, (character) => `\\${character}`);
}

function removeIndexAndExtension(path) {
  const parsed = parse(path);
  
  if (parsed.base === "index.js") {
    return join(parsed.dir, "/");
  } else {
    return join(parsed.dir, parsed.name);
  }
}
