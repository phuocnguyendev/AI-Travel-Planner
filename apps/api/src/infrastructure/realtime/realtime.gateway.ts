import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { OnGatewayConnection, WebSocketGateway, WebSocketServer } from '@nestjs/websockets';
import { Server, Socket } from 'socket.io';

/**
 * Socket.IO gateway for real-time notifications. Clients authenticate with their
 * JWT access token (handshake auth) and join a private room `user:<id>`. With the
 * Redis adapter (see redis-io.adapter.ts) emits fan out across API instances.
 */
@WebSocketGateway({
  namespace: '/realtime',
  cors: { origin: true, credentials: true },
})
export class RealtimeGateway implements OnGatewayConnection {
  private readonly logger = new Logger(RealtimeGateway.name);

  @WebSocketServer()
  server: Server;

  constructor(private jwt: JwtService, private config: ConfigService) {}

  handleConnection(client: Socket) {
    const token =
      (client.handshake.auth?.token as string) ||
      (client.handshake.headers.authorization || '').replace(/^Bearer\s+/, '');
    try {
      const payload = this.jwt.verify(token, { secret: this.config.get('JWT_ACCESS_SECRET') });
      client.data.userId = payload.sub;
      client.join(`user:${payload.sub}`);
    } catch {
      // Reject unauthenticated sockets.
      client.disconnect(true);
    }
  }

  /** Push an event to a single user's room (all their connected devices/tabs). */
  emitToUser(userId: string, event: string, data: any) {
    if (!this.server) return;
    this.server.to(`user:${userId}`).emit(event, data);
  }

  /** Broadcast an event to every connected client. */
  broadcast(event: string, data: any) {
    if (!this.server) return;
    this.server.emit(event, data);
  }
}
