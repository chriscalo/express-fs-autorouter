// A CommonJS handler file, in a folder whose package.json sets "type":
// "commonjs", to show that handler files don't have to be ES modules.
module.exports = (req, res) => {
  res.json({ handler: "legacy" });
};
