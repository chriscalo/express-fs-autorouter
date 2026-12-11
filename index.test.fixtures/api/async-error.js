export default async function asyncError(req, res) {
  throw new Error("async handler failed");
};
