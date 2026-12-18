import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { TOKEN_KEY } from "../api/client.js";
import { authApi, festivalApi, notificationApi } from "../api/endpoints.js";

/** Session (user + token), festival settings and the unread-notice count. */
const AuthContext = createContext(null);
const USER_KEY = "festival_user";

const storedUser = () => {
  try {
    return JSON.parse(localStorage.getItem(USER_KEY) || "null");
  } catch {
    return null;
  }
};

export function AuthProvider({ children }) {
  const [user, setUser] = useState(storedUser);
  const [festival, setFestival] = useState(null);
  const [unreadCount, setUnreadCount] = useState(0);

  const saveUser = useCallback((next) => {
    localStorage.setItem(USER_KEY, JSON.stringify(next));
    setUser(next);
  }, []);

  const signIn = useCallback(({ token, user: next }) => {
    localStorage.setItem(TOKEN_KEY, token);
    saveUser(next);
  }, [saveUser]);

  const signOut = useCallback(() => {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(USER_KEY);
    setUser(null);
    setUnreadCount(0);
  }, []);

  const refreshFestival = useCallback(() => festivalApi.get().then((d) => setFestival(d.festival)).catch(() => {}), []);

  const refreshUnread = useCallback(() => {
    if (!localStorage.getItem(TOKEN_KEY)) return;
    notificationApi.unreadCount().then((d) => setUnreadCount(d.unreadCount)).catch(() => {});
  }, []);

  // Validate the stored session once; drop it if the token has expired.
  useEffect(() => {
    refreshFestival();
    if (localStorage.getItem(TOKEN_KEY)) authApi.me().then((d) => saveUser(d.user)).catch(signOut);
  }, [refreshFestival, saveUser, signOut]);

  const value = { user, festival, unreadCount, signIn, signOut, saveUser, refreshFestival, refreshUnread, setUnreadCount };
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export const useAuth = () => useContext(AuthContext);
