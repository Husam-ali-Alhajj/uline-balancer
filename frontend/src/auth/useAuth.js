import { createContext, useContext } from "react";

// { user, ready, enabled }: user is null for a guest; ready is false until the stored session has been read;
// enabled is false when sign-in is off.
export const AuthContext = createContext({ user: null, ready: true, enabled: false });

export const useAuth = () => useContext(AuthContext);
