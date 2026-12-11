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

// Express 5 route paths (path-to-regexp v8) give these characters a meaning
// and reject some of them outright, so a file named `odd(name).js` would throw
// when the route is added.
const ROUTE_PATH_SYNTAX_CHARS = /[:*?+!(){}[\]\\]/g;

export default function autoRouter(dir = process.cwd(), options) {
  
  options = {
    ...defaults,
    ...options,
  };
  
  const pattern = join(dir, options.pattern);
  
  // FIXME: make this async
  const filePaths = globby.sync(pattern);
  
  const app = express();
  const router = express.Router();
  
  // Handler files load with import(), which is asynchronous, so requests that
  // arrive before every handler has loaded wait for them.
  const routesLoaded = addRoutes(router, filePaths);
  app.use(async function waitForRoutes(req, res, next) {
    await routesLoaded;
    next();
  });
  app.use(router);
  
  return app;
  
  async function addRoutes(router, filePaths) {
    const routes = await Promise.all(filePaths.map(async (filePath) => ({
      filePath,
      browserPath: toBrowserPath(filePath, dir),
      handler: await importHandler(filePath),
    })));
    
    for (const { browserPath, handler } of routes) {
      router.all(browserPath, handler);
    }
  }
}

export { autoRouter };

// Handler files can be ES modules (`export default`) or CommonJS
// (`module.exports`); either way, import() puts the handler on `default`.
async function importHandler(filePath) {
  const handlerModule = await import(pathToFileURL(filePath).href);
  return handlerModule.default;
}

function toBrowserPath(filePath, dir) {
  let browserPath = fileSystemToBrowserPath(filePath, dir);
  browserPath = toForwardSlashes(browserPath);
  browserPath = addRouteParams(browserPath);
  browserPath = removeIndexAndExtension(browserPath);
  
  return browserPath;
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

function removeIndexAndExtension(path) {
  const parsed = parse(path);
  
  if (parsed.base === "index.js") {
    return join(parsed.dir, "/");
  } else {
    return join(parsed.dir, parsed.name);
  }
}

function addRouteParams(path) {
  const parsed = parse(path);
  
  parsed.dir = parsed.dir
    .split("/")
    .map(withRouteParams)
    .join("/");
  parsed.base = escapePathSyntax(parsed.base);
  
  return unparse(parsed);
}

function unparse(pathObject) {
  return join(pathObject.dir, pathObject.base);
}

function withRouteParams(dir) {
  const match = ROUTE_PARAM_FOLDER.exec(dir);
  if (match) {
    const { name } = match.groups;
    return `:${name}`;
  } else {
    return escapePathSyntax(dir);
  }
}

// Escape route path syntax so file and folder names are matched literally;
// only `[name]` folders become route parameters.
function escapePathSyntax(name) {
  return name.replace(ROUTE_PATH_SYNTAX_CHARS, "\\$&");
}
