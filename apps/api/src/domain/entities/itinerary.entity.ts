export class ItineraryEntity {
  constructor(
    public readonly id: string,
    public readonly tripId: string,
    public readonly day: number,
    public readonly date: Date,
    public readonly items: any[],
    public readonly aiGenerated: boolean,
    public readonly createdAt: Date,
  ) {}
}
