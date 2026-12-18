import jwt from "jsonwebtoken";
import User from "../models/User.js";
import { env } from "../config/env.js";

async function userFromRequest(req) {
  const token = (req.headers.authorization || "").replace(/^Bearer\s+/i, "");
  if (!token) return null;
  const { id } = jwt.verify(token, env.jwtSecret);
  return User.findById(id);
}

/** Requires a valid session; sets req.user. */
export async function protect(req, res, next) {
  try {
    req.user = await userFromRequest(req);
    if (!req.user) return res.status(401).json({ message: "Please sign in first." });
    next();
  } catch {
    res.status(401).json({ message: "Your session is invalid or expired. Please sign in again." });
  }
}

/** Sets req.user when a valid token is sent; otherwise continues as a guest. */
export async function optionalAuth(req, _res, next) {
  try {
    req.user = await userFromRequest(req);
  } catch {
    req.user = null;
  }
  next();
}

/** Restricts a route to the given roles (use after protect). */
export const allow = (...roles) => (req, res, next) =>
  roles.includes(req.user?.role)
    ? next()
    : res.status(403).json({ message: "You are not allowed to perform this action." });
