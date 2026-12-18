import cors from "cors";
import express from "express";
import { env } from "./config/env.js";
import { ensureDb } from "./middleware/ensureDb.js";
import { errorHandler, notFoundHandler } from "./middleware/errorHandler.js";
import apiRoutes from "./routes/index.js";

/** The Express application, shared by the local server, Vercel and the tests. */
const app = express();

app.disable("x-powered-by");
app.use(cors({ origin: env.clientOrigins }));
app.use(express.json({ limit: "100kb" }));
app.get("/", (_req, res) => res.json({ name: "University Technology Festival API", health: "/api/health" }));
app.use("/api", ensureDb, apiRoutes);
app.use(notFoundHandler);
app.use(errorHandler);

export default app;
