import { api } from "../api/api";
import type {
  ChangePasswordRequest,
  ChangePasswordResponse,
  DeleteAccountRequest,
} from "@pipou/shared";
import { clearAuthToken, replaceAuthToken, setAuthToken } from "../api/authToken";

export const authService = {
  async login(email: string, password: string, rememberMe = false) {
    const res = await api.post("/auth/login", { email, password, rememberMe });

    // Repli pour les navigateurs qui bloquent le cookie tiers
    if (typeof res.data?.access_token === "string") {
      setAuthToken(res.data.access_token, rememberMe);
    }
    return res.data;
  },

  async register(username: string, email: string, password: string) {
    const res = await api.post("/auth/register", { username, email, password });
    return res.data;
  },

  async logout() {
    try {
      return await api.post("/auth/logout");
    } finally {
      clearAuthToken();
    }
  },

  async changePassword(currentPassword: string, newPassword: string) {
    const body: ChangePasswordRequest = { currentPassword, newPassword };
    const res = await api.patch<ChangePasswordResponse>(
      "/account/password",
      body,
    );
    // L'ancien jeton ne vaut plus rien : sans ça, cet appareil serait déconnecté.
    replaceAuthToken(res.data.access_token);
  },

  /** Le jeton local n'est effacé qu'après une suppression réussie. */
  async deleteAccount(password: string) {
    const body: DeleteAccountRequest = { password };
    await api.delete("/users/me", { data: body });
    clearAuthToken();
  },

  async checkAuth() {
    try {
      const res = await api.get("/auth/me");
      return !!res.data;
    } catch {
      return false;
    }
  },
};
