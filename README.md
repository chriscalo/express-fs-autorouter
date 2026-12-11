# express-fs-autorouter

File-based auto routing for Express

Given a project directory of `.js` files like the following:

``` text
/project
└── api
    ├── index.js
    ├── login.js
    └── accounts
        ├── index.js
        └── [id]
            └── index.js
```

Passing the `api` directory to `autoRouter()` returns an Express app that maps
each URL path to its file:

``` text
/               =>  api/index.js
/login          =>  api/login.js
/accounts/      =>  api/accounts/index.js
/accounts/:id/  =>  api/accounts/[id]/index.js
```

Folder names in square brackets become route parameters. Every other file and
folder name is matched literally, even if it contains characters that Express
route paths treat as syntax, such as `(`, `)`, `*` or `:`.

## Installation

``` sh
npm install express-fs-autorouter
```

`express-fs-autorouter` is an ES module for Express 5 apps. It needs Node.js
22.12 or later, or Node.js 20 from 20.19 on.

## Usage

In your Express app, use `autoRouter()`, passing in an absolute path to the
directory to search for `.js` handler files. (If you pass no path, it will use
`process.cwd()`.)

``` js
import { join } from "node:path";
import express from "express";
import autoRouter from "express-fs-autorouter";

const app = express();
const apiDir = join(import.meta.dirname, "api");
app.use(autoRouter(apiDir));
app.listen(8080);
```

`import.meta.dirname` is the folder the current file is in.

In each handler file, export a connect-/Express-style handler function as the
default export:

``` js
export default function sayHello(req, res) {
  res.send("Hello, World!");
};
```

Handler files load in the background after `autoRouter()` returns. A request
that arrives before its file has loaded waits for it. If a handler file fails to
load, Node stops with that file’s error.

Handlers can be `async`. As in any Express 5 app, if an `async` handler throws
or returns a rejected promise, the error goes to your error-handling middleware.

You can also export an `express()` sub-app, which is itself a `(req, res, next)`
handler. Because of [how Express works][express-bug], a sub-app doesn’t work in
a parameterized folder like `/accounts/[id]/index.js`:

[express-bug]: https://github.com/expressjs/express/issues/696

``` js
import express from "express";

const handler = express();
export default handler;

handler
  // match every path, including the sub-app’s own root
  .route("/{*splat}")
  .get((req, res) => {
    res.send("Hello, World!");
  });
```

**Project tier:** owner-reviewed. See [Project Tiers][project-tiers].

**Repository rules:** agents never turn off, weaken or bypass this repository’s
rules or settings. Only the owner turns a rule off, by hand, as the escape
hatch.

[project-tiers]: https://chriscalo.github.io/dev-skills/skills/dev-workflow/project-tiers
