// A CommonJS handler file, to test that handler files don’t have to be ES
// modules. The package.json beside it sets `"type"` to `"commonjs"`, so Node
// reads this file as CommonJS.
module.exports = function legacy(req, res) {
  res.json({ handler: "legacy" });
};
