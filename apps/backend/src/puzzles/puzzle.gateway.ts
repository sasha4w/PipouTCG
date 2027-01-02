import {
  ConnectedSocket,
  MessageBody,
  OnGatewayConnection,
  OnGatewayDisconnect,
  OnGatewayInit,
  SubscribeMessage,
  WebSocketGateway,
} from '@nestjs/websockets';
import type { GameAction, PuzzleStartPayload } from '@pipou/shared';
import { SessionService } from '../auth/session.service';
import { UserSockets, userRoom } from '../users/user-sockets';
import { PuzzleSessionService } from './puzzle-session.service';
import type { PuzzleServer, PuzzleSocket } from './puzzle-socket.types';

@WebSocketGateway({
  cors: {
    origin: ['https://pipoutcg.netlify.app', 'http://localhost:5173'],
    credentials: true,
  },
  namespace: 'puzzle',
})
export class PuzzleGateway
  implements OnGatewayInit, OnGatewayConnection, OnGatewayDisconnect
{
  constructor(
    private readonly sessions: PuzzleSessionService,
    private readonly sessionAuth: SessionService,
    private readonly userSockets: UserSockets,
  ) {}

  afterInit(server: PuzzleServer): void {
    this.sessionAuth.authenticateSockets(server, {
      rejectMessage: 'Non authentifié.',
    });
    this.sessions.bind(server);
    this.userSockets.register(server);
  }

  /** Identité déjà posée par le middleware d'authentification (afterInit). */
  handleConnection(client: PuzzleSocket): void {
    void client.join(userRoom(client.data.userId));
  }

  handleDisconnect(client: PuzzleSocket): void {
    if (client.data.userId)
      this.sessions.disconnect(client.data.userId, client.id);
  }

  @SubscribeMessage('puzzle:start')
  start(
    @ConnectedSocket() client: PuzzleSocket,
    @MessageBody() payload: PuzzleStartPayload | undefined,
  ): Promise<void> {
    return this.guard(client, () =>
      this.sessions.start(
        {
          userId: client.data.userId,
          username: client.data.username,
          isAdmin: client.data.isAdmin,
        },
        client.id,
        payload ?? {},
      ),
    );
  }

  @SubscribeMessage('puzzle:action')
  action(
    @ConnectedSocket() client: PuzzleSocket,
    @MessageBody() action: GameAction,
  ): Promise<void> {
    return this.guard(client, () =>
      this.sessions.act(client.data.userId, action, client.id),
    );
  }

  @SubscribeMessage('puzzle:restart')
  restart(@ConnectedSocket() client: PuzzleSocket): Promise<void> {
    return this.guard(client, () =>
      this.sessions.restart(client.data.userId, client.id),
    );
  }

  @SubscribeMessage('puzzle:close')
  close(@ConnectedSocket() client: PuzzleSocket): Promise<void> {
    return this.guard(client, () => this.sessions.close(client.data.userId));
  }

  /** Toute erreur de service revient au seul client concerné. */
  private async guard(
    client: PuzzleSocket,
    run: () => void | Promise<void>,
  ): Promise<void> {
    if (!client.data.userId) return;
    try {
      await run();
    } catch (e) {
      client.emit('puzzle:error', {
        message: e instanceof Error ? e.message : 'Erreur inattendue.',
      });
    }
  }
}
