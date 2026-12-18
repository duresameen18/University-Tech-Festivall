/** Converts thrown errors into consistent JSON responses: { message }. */
// eslint-disable-next-line no-unused-vars
export function errorHandler(err, _req, res, _next) {
  if (err.name === "ValidationError") {
    const message = Object.values(err.errors).map((e) => e.message).join(" ");
    return res.status(400).json({ message });
  }
  if (err.name === "CastError") return res.status(404).json({ message: "Record not found." });
  if (err.code === 11000) return res.status(409).json({ message: "That record already exists." });

  const status = err.status || 500;
  if (status >= 500) console.error(err);
  res.status(status).json({ message: status >= 500 ? "Something went wrong. Please try again." : err.message });
}

export function notFoundHandler(_req, res) {
  res.status(404).json({ message: "API route not found." });
}
