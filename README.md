# express-fs-autorouter
File-based auto routing for Express

Given a project directory of `.js` files like the following:

``` text
/project
└── api
    ├── index.js
    ├── login.js
    └── accounts
        └── index.js
        └── [id]
            └── index.js
```

Passing the `api` directory to `express-fs-autorouter` will create an Express
router to automatically map URL paths to corresponding files:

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
yarn add express-fs-autorouter
# OR
npm install express-fs-autorouter
```

`express-fs-autorouter` uses Express 5, which needs Node.js 18 or later. Use it
in an Express 5 app.

## Usage

In your Express app, use `autoRouter()`, passing in an absolute path to the
directory to search for `.js` handler files. (If you pass no path, it will use
`process.cwd()`.)

``` js
const { resolve } = require("path");
const express = require("express");
const autoRouter = require("express-fs-autorouter");

const app = express();

// auto-routing
const apiDir = resolve(__dirname, "api");
app.use(autoRouter(apiDir));

// start server
app.listen(8080);
```

In each handler file, export a connect-/Express-style handler function:

``` js
module.exports = (req, res) => {
  res.send("Hello, World!");
};
```

Handlers can be `async`. As in any Express 5 app, if an `async` handler throws
or returns a rejected promise, the error goes to your error-handling middleware.

You can also export an `express()` subapp instance, which has the same
`(req, res, next)` signature, but due to [how Express works][express-bug], this
will not work with parameterized folders like in `/accounts/[id]/index.js`:

[express-bug]: https://github.com/expressjs/express/issues/696

``` js
const express = require("express");

const handler = express();
module.exports = handler;

handler
  // match every path, including the sub-app's own root
  .route("/{*splat}")
  // this example only handles GET requests
  .get((req, res) => {
    res.send("Hello, World!");
  });
```
