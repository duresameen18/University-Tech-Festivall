import axios from "axios";

export const TOKEN_KEY = "festival_token";

/** Axios instance for the festival API; attaches the session token to every request. */
const client = axios.create({ baseURL: import.meta.env.VITE_API_URL || "http://localhost:5000/api" });

client.interceptors.request.use((config) => {
  const token = localStorage.getItem(TOKEN_KEY);
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

/** Readable message from an API error. */
export const errorMessage = (error, fallback = "Something went wrong. Please try again.") =>
  error?.response?.data?.message || (error?.response ? fallback : "Could not reach the server. Check your connection.");

export default client;
