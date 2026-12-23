import { Injectable } from '@nestjs/common';

/** Room Socket.io qui regroupe tous les sockets d'un joueur, par namespace. */
export const userRoom = (userId: number): string => `user:${userId}`;

/** Ce qu'il faut d'un serveur (ou namespace) Socket.io pour le vider. */
export interface DisconnectableServer {
  in(room: string): { disconnectSockets(close?: boolean): void };
}

/**
 * Registre des namespaces Socket.io (fight, puzzle, sandbox). Chaque gateway
 * y inscrit son serveur ; la suppression de compte s'en sert pour fermer
 * les sockets déjà ouverts sur d'autres onglets ou appareils, sans que le
 * module `account` dépende des modules de jeu.
 */
@Injectable()
export class UserSockets {
  private readonly servers = new Set<DisconnectableServer>();

  register(server: DisconnectableServer): void {
    this.servers.add(server);
  }

  /** Ferme tous les sockets du joueur, dans tous les namespaces inscrits. */
  disconnectUser(userId: number): void {
    for (const server of this.servers) {
      server.in(userRoom(userId)).disconnectSockets(true);
    }
  }
}
