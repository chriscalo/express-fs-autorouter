module.exports = (req, res) => {
  res.json({ handler: "account", params: req.params });
};
