module.exports = (req, res) => {
  res.json({ handler: "settings", params: req.params });
};
