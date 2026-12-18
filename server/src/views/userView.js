/** Public shape of a user — never includes the password hash. */
export const userView = (user) => ({
  id: String(user._id),
  name: user.name,
  email: user.email,
  university: user.university,
  division: user.division,
  role: user.role,
});

/** Minimal shape for people listed inside other records. */
export const personView = (user) =>
  user && user._id ? { id: String(user._id), name: user.name, email: user.email } : null;
