import type { DefaultEventsMap, Server, Socket } from 'socket.io';
import type { ClientToServerEvents, ServerToClientEvents } from '@pipou/shared';
import type { SocketUser } from '../auth/auth-user';

/** Renseigné par FightsGateway.handleConnection à partir de `session`. */
export interface FightSocketData {
  /** Posé par SessionService.authenticateSockets, avant la connexion. */
  session?: SocketUser | null;
  userId: number;
  username: string;
  isAdmin?: boolean;
}

/** Serveur du namespace /fight : événements typés par le contrat partagé. */
export type FightServer = Server<
  ClientToServerEvents,
  ServerToClientEvents,
  DefaultEventsMap,
  FightSocketData
>;

export type FightSocket = Socket<
  ClientToServerEvents,
  ServerToClientEvents,
  DefaultEventsMap,
  FightSocketData
>;
