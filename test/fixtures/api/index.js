export default (req, res) => {
  res.json({ handler: "index", params: req.params });
};
