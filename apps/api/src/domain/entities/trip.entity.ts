export class TripEntity {
  constructor(
    public readonly id: string,
    public readonly title: string,
    public readonly description: string | null,
    public readonly userId: string,
    public readonly startDate: Date,
    public readonly endDate: Date,
    public readonly budget: number | null,
    public readonly status: string,
    public readonly createdAt: Date,
    public readonly updatedAt: Date,
    public readonly itineraries?: any[],
  ) {}

  get durationDays(): number {
    return Math.ceil((this.endDate.getTime() - this.startDate.getTime()) / (1000 * 60 * 60 * 24)) + 1;
  }
}
