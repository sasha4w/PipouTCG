/** Réponse de `GET /version` : commit du backend déployé (« dev » en local). */
export interface VersionResponse {
  sha: string;
}
