export class PlaceEntity {
  constructor(
    public readonly id: string,
    public readonly name: string,
    public readonly description: string | null,
    public readonly type: string,
    public readonly address: string | null,
    public readonly lat: number | null,
    public readonly lng: number | null,
    public readonly rating: number | null,
    public readonly priceRange: string | null,
    public readonly openingHours: string | null,
    public readonly destinationId: string,
  ) {}
}
