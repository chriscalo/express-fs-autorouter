export default (req, res) => {
  res.json({ handler: "account", params: req.params });
};
