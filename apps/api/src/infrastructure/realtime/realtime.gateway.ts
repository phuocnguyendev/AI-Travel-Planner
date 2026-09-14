import { Logger, Inject } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import {
  OnGatewayConnection,
  OnGatewayDisconnect,
  SubscribeMessage,
  MessageBody,
  ConnectedSocket,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';
import { Server, Socket } from 'socket.io';
import { ITripRepository, TRIP_REPOSITORY } from '../../domain/repositories/trip.repository.interface';

const tripRoom = (tripId: string) => `trip:${tripId}`;

/**
 * Socket.IO gateway for real-time notifications. Clients authenticate with their
 * JWT access token (handshake auth) and join a private room `user:<id>`. With the
 * Redis adapter (see redis-io.adapter.ts) emits fan out across API instances.
 */
@WebSocketGateway({
  namespace: '/realtime',
  cors: { origin: true, credentials: true },
})
export class RealtimeGateway implements OnGatewayConnection, OnGatewayDisconnect {
  private readonly logger = new Logger(RealtimeGateway.name);

  @WebSocketServer()
  server: Server;

  constructor(
    private jwt: JwtService,
    private config: ConfigService,
    @Inject(TRIP_REPOSITORY) private tripRepo: ITripRepository,
  ) {}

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

  handleDisconnect(client: Socket) {
    // Notify any trip rooms this socket was collaborating in.
    for (const room of client.rooms) {
      if (room.startsWith('trip:')) {
        client.to(room).emit('trip:peer-left', { userId: client.data.userId });
      }
    }
  }

  // ---- Collaborative trip editing -----------------------------------------

  @SubscribeMessage('trip:join')
  async onTripJoin(@ConnectedSocket() client: Socket, @MessageBody() body: { tripId: string }) {
    const tripId = body?.tripId;
    if (!tripId) return { ok: false };
    // Only sessions that own the trip may join its collaboration room.
    const trip: any = await this.tripRepo.findById(tripId);
    if (!trip || trip.userId !== client.data.userId) return { ok: false, error: 'forbidden' };

    client.join(tripRoom(tripId));
    client.to(tripRoom(tripId)).emit('trip:peer-joined', { userId: client.data.userId });
    const peers = this.server?.sockets?.adapter?.rooms?.get(tripRoom(tripId))?.size ?? 1;
    return { ok: true, peers };
  }

  @SubscribeMessage('trip:leave')
  onTripLeave(@ConnectedSocket() client: Socket, @MessageBody() body: { tripId: string }) {
    if (!body?.tripId) return;
    client.leave(tripRoom(body.tripId));
    client.to(tripRoom(body.tripId)).emit('trip:peer-left', { userId: client.data.userId });
  }

  @SubscribeMessage('trip:edit')
  onTripEdit(@ConnectedSocket() client: Socket, @MessageBody() body: { tripId: string; days: any[] }) {
    if (!body?.tripId || !client.rooms.has(tripRoom(body.tripId))) return;
    // Relay the new itinerary to the other collaborators in the room.
    client.to(tripRoom(body.tripId)).emit('trip:days', { days: body.days, by: client.data.userId });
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
