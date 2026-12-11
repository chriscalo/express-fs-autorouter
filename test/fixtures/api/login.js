module.exports = (req, res) => {
  res.json({ handler: "login", method: req.method, params: req.params });
};
