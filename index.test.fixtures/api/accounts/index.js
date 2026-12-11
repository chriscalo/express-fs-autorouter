export default function accounts(req, res) {
  res.json({ handler: "accounts", params: req.params });
};
