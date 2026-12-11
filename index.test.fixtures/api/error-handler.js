// An error handler. Express never runs one that is a route’s only handler, so
// this file’s route passes every request on.
export default function errorHandler(error, req, res, next) {
  res.status(500).json({ handler: "error-handler" });
};
