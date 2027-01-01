/** Contenu du JWT signé par AuthService.login. */
export interface JwtPayload {
  sub: number;
  username: string;
  is_admin: boolean;
  /** Empreinte du mot de passe au moment de la connexion (SessionService). */
  pwd: string;
}

/** Utilisateur injecté dans req.user par JwtStrategy.validate. */
export interface AuthUser {
  userId: number;
  isAdmin: boolean;
}

/** AuthUser complet, pour les routes qui émettent un nouveau jeton. */
export interface SessionUser extends AuthUser {
  pwd: string;
  /** Expiration du jeton courant, en secondes Unix. */
  exp: number;
}

/** Utilisateur authentifié d'une connexion Socket.io. */
export interface SocketUser {
  userId: number;
  username: string;
  isAdmin: boolean;
}

/** Requête d'une route protégée par JwtAuthGuard. */
export interface AuthenticatedRequest {
  user: AuthUser;
}

/** Même requête, pour les routes de session. */
export interface SessionRequest {
  user: SessionUser;
}
