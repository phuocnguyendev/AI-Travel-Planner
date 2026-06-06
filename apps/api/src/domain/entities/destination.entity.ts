export class DestinationEntity {
  constructor(
    public readonly id: string,
    public readonly name: string,
    public readonly slug: string,
    public readonly description: string,
    public readonly province: string,
    public readonly region: string,
    public readonly imageUrl: string | null,
    public readonly rating: number,
    public readonly reviewCount: number,
    public readonly tags: string[],
    public readonly places?: any[],
  ) {}
}
