export default (req, res) => {
  res.json({ handler: "accounts", params: req.params });
};
