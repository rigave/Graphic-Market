// Never send password hashes or Google IDs to the client
export const sanitizeUser = (user) => {
  if (!user) return user;
  const { password, googleId, ...safe } = user;
  return safe;
};
