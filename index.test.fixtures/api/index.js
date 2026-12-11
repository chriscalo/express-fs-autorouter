export default function index(req, res) {
  res.json({ handler: "index", params: req.params });
};
