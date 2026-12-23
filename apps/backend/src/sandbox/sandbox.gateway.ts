import {
  ConnectedSocket,
  MessageBody,
  OnGatewayConnection,
  OnGatewayDisconnect,
  OnGatewayInit,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import { HttpException } from '@nestjs/common';
import type {
  PuzzleSaveBody,
  SandboxActionPayload,
  SandboxCreatePayload,
  SandboxLoadPayload,
  SandboxSavePayload,
  SandboxSetupCommand,
} from '@pipou/shared';
import { socketAuthMiddleware } from '../fights/socket-auth';
import { DeletedUsersCache } from '../users/deleted-users.cache';
import { UserSockets, userRoom } from '../users/user-sockets';
import { PuzzlesAdminService } from '../puzzles/puzzles-admin.service';
import { SandboxService, type SandboxAdmin } from './sandbox.service';
import type { SandboxServer, SandboxSocket } from './sandbox-socket.types';

@WebSocketGateway({
  cors: {
    origin: ['https://pipoutcg.netlify.app', 'http://localhost:5173'],
    credentials: true,
  },
  namespace: 'sandbox',
})
export class SandboxGateway
  implements OnGatewayInit, OnGatewayConnection, OnGatewayDisconnect
{
  @WebSocketServer() server!: SandboxServer;

  constructor(
    private readonly sandbox: SandboxService,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
    private readonly puzzlesAdmin: PuzzlesAdminService,
    private readonly deletedUsers: DeletedUsersCache,
    private readonly userSockets: UserSockets,
  ) {}

  afterInit(server: SandboxServer): void {
    // Réservé aux admins dès le handshake : aucun handler ne revérifie.
    server.use(
      socketAuthMiddleware(
        this.jwtService,
        this.configService,
        this.deletedUsers,
        { rejectMessage: 'Sandbox réservé aux admins', adminOnly: true },
      ),
    );
    this.userSockets.register(server);
  }

  /** Identité (admin) déjà vérifiée par le middleware d'authentification. */
  handleConnection(client: SandboxSocket): void {
    const { userId } = client.data;
    void client.join(userRoom(userId));
    this.sandbox.resume(userId, client.id, this.server);
  }

  handleDisconnect(client: SandboxSocket): void {
    if (client.data.userId)
      this.sandbox.disconnect(client.data.userId, client.id);
  }

  @SubscribeMessage('sandbox:create')
  async create(
    @ConnectedSocket() client: SandboxSocket,
    @MessageBody() payload: SandboxCreatePayload,
  ): Promise<void> {
    this.reply(
      client,
      await this.sandbox.create(this.adminOf(client), payload, this.server),
    );
  }

  @SubscribeMessage('sandbox:action')
  action(
    @ConnectedSocket() client: SandboxSocket,
    @MessageBody() payload: SandboxActionPayload,
  ): void {
    this.reply(
      client,
      this.sandbox.act(
        client.data.userId,
        payload.seat,
        payload.action,
        this.server,
      ),
    );
  }

  @SubscribeMessage('sandbox:setup')
  setup(
    @ConnectedSocket() client: SandboxSocket,
    @MessageBody() command: SandboxSetupCommand,
  ): void {
    this.reply(
      client,
      this.sandbox.setup(client.data.userId, command, this.server),
    );
  }

  @SubscribeMessage('sandbox:undo')
  undo(@ConnectedSocket() client: SandboxSocket): void {
    this.reply(client, this.sandbox.undo(client.data.userId, this.server));
  }

  @SubscribeMessage('sandbox:redo')
  redo(@ConnectedSocket() client: SandboxSocket): void {
    this.reply(client, this.sandbox.redo(client.data.userId, this.server));
  }

  @SubscribeMessage('sandbox:save')
  async save(
    @ConnectedSocket() client: SandboxSocket,
    @MessageBody() payload: SandboxSavePayload,
  ): Promise<void> {
    const result = await this.sandbox.save(client.data.userId, payload);
    if (result.scenarioId !== undefined)
      client.emit('sandbox:saved', { scenarioId: result.scenarioId });
    else this.reply(client, result);
  }

  @SubscribeMessage('sandbox:save_puzzle')
  async savePuzzle(
    @ConnectedSocket() client: SandboxSocket,
    @MessageBody() payload: PuzzleSaveBody,
  ): Promise<void> {
    const state = this.sandbox.snapshot(client.data.userId);
    if (!state) return this.reply(client, { error: 'Aucun sandbox ouvert' });
    try {
      const puzzleId = await this.puzzlesAdmin.createFromSandbox(
        { userId: client.data.userId, username: client.data.username },
        state,
        payload,
      );
      client.emit('sandbox:puzzle_saved', { puzzleId });
    } catch (e) {
      // Toute erreur est renvoyée au client (jamais relancée vers le socket).
      // Message technique (BDD, etc.) non exposé : texte générique hors HttpException.
      const error = e instanceof HttpException ? e.message : 'Erreur interne.';
      this.reply(client, { error });
    }
  }

  @SubscribeMessage('sandbox:load')
  async load(
    @ConnectedSocket() client: SandboxSocket,
    @MessageBody() payload: SandboxLoadPayload,
  ): Promise<void> {
    this.reply(
      client,
      await this.sandbox.load(
        this.adminOf(client),
        payload.scenarioId,
        this.server,
      ),
    );
  }

  @SubscribeMessage('sandbox:close')
  close(@ConnectedSocket() client: SandboxSocket): void {
    this.sandbox.close(client.data.userId);
    client.emit('sandbox:closed');
  }

  private adminOf(client: SandboxSocket): SandboxAdmin {
    return {
      userId: client.data.userId,
      username: client.data.username,
      socketId: client.id,
    };
  }

  private reply(client: SandboxSocket, result: { error?: string }): void {
    if (result.error) client.emit('sandbox:error', { message: result.error });
  }
}
