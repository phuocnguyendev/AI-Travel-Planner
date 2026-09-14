import { Injectable, Inject, NotFoundException, ForbiddenException, BadRequestException } from '@nestjs/common';
import { ITripRepository, TRIP_REPOSITORY } from '../../../domain/repositories/trip.repository.interface';
import { RealtimeGateway } from '../../../infrastructure/realtime/realtime.gateway';

@Injectable()
export class ProposalsUseCase {
  constructor(
    @Inject(TRIP_REPOSITORY) private tripRepo: ITripRepository,
    private realtime: RealtimeGateway,
  ) {}

  private async assertOwner(tripId: string, userId: string) {
    const trip = await this.tripRepo.findById(tripId);
    if (!trip) throw new NotFoundException('Trip not found');
    if ((trip as any).userId !== userId) throw new ForbiddenException();
    return trip;
  }

  private sumCost(days: any[]): number {
    return (days || []).reduce((s, d) => s + (d.items || []).reduce((a: number, it: any) => a + (Number(it.estimatedCost) || 0), 0), 0);
  }

  /** Create a proposed change (PROPOSE — never auto-apply). Impact computed deterministically. */
  async create(tripId: string, userId: string, input: { after: any[]; reason?: string; createdBy?: string }) {
    const trip: any = await this.assertOwner(tripId, userId);
    if (!Array.isArray(input.after) || input.after.length === 0) throw new BadRequestException('after (days) is required');
    const before = (trip.itineraries || []).map((it: any) => ({ day: it.day, date: it.date, items: it.items }));

    const impact = {
      costDelta: this.sumCost(input.after) - this.sumCost(before),
      activityDelta:
        input.after.reduce((s: number, d: any) => s + (d.items?.length || 0), 0) -
        before.reduce((s: number, d: any) => s + (d.items?.length || 0), 0),
    };

    const proposal = await this.tripRepo.createProposal(tripId, {
      reason: input.reason,
      createdBy: input.createdBy || 'assistant',
      diff: { before, after: input.after },
      impact,
    });
    // Notify the owner in real time so they can review.
    this.realtime.emitToUser(userId, 'notification', {
      title: '🔀 Đề xuất thay đổi lịch trình',
      body: input.reason || 'Có đề xuất chỉnh sửa cần bạn duyệt.',
      type: 'proposal',
      data: { tripId, proposalId: proposal.id },
      createdAt: new Date().toISOString(),
    });
    return proposal;
  }

  async list(tripId: string, userId: string) {
    await this.assertOwner(tripId, userId);
    return this.tripRepo.getProposals(tripId);
  }

  /** APPROVE → apply the proposed itinerary and snapshot a new version. */
  async approve(tripId: string, userId: string, proposalId: string) {
    await this.assertOwner(tripId, userId);
    const proposal: any = await this.tripRepo.getProposal(tripId, proposalId);
    if (!proposal) throw new NotFoundException('Proposal not found');
    if (proposal.status !== 'pending') throw new BadRequestException('Proposal already decided');

    const after = proposal.diff?.after || [];
    const trip = await this.tripRepo.saveItineraries(tripId, after);
    await this.tripRepo.createVersion(tripId, after, `Đề xuất (${proposal.createdBy}) đã duyệt`);
    await this.tripRepo.decideProposal(proposalId, 'approved');
    return { trip, status: 'approved' };
  }

  async reject(tripId: string, userId: string, proposalId: string) {
    await this.assertOwner(tripId, userId);
    const proposal: any = await this.tripRepo.getProposal(tripId, proposalId);
    if (!proposal) throw new NotFoundException('Proposal not found');
    await this.tripRepo.decideProposal(proposalId, 'rejected');
    return { status: 'rejected' };
  }
}
