export default function settings(req, res) {
  res.json({ handler: "settings", params: req.params });
};
