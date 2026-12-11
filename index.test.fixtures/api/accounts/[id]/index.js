export default function account(req, res) {
  res.json({ handler: "account", params: req.params });
};
