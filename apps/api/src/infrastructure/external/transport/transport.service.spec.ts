import { TransportService } from './transport.service';

describe('TransportService', () => {
  const svc = new TransportService();
  const daNang = { lat: 16.05, lng: 108.22, name: 'Đà Nẵng' };
  const hue = { lat: 16.46, lng: 107.59, name: 'Huế' };

  it('offers short-range modes (not flight/train) for a nearby trip', () => {
    const near = { lat: 16.05, lng: 108.22 };
    const near2 = { lat: 16.06, lng: 108.23 }; // ~1.5km
    const modes = svc.options(near, near2).map((o) => o.mode);
    expect(modes).toContain('walking');
    expect(modes).not.toContain('flight');
    expect(modes).not.toContain('train');
  });

  it('offers intercity modes (bus/train, maybe flight) for a long trip', () => {
    const opts = svc.options(daNang, hue); // ~90km
    const modes = opts.map((o) => o.mode);
    expect(modes).toContain('bus');
    expect(modes).toContain('train');
    expect(modes).not.toContain('walking');
    // sorted by travel time ascending
    for (let i = 1; i < opts.length; i++) expect(opts[i].travelMin).toBeGreaterThanOrEqual(opts[i - 1].travelMin);
  });

  it('labels everything as estimated with positive costs', () => {
    svc.options(daNang, hue).forEach((o) => {
      expect(o.status).toBe('estimated');
      expect(o.estimatedCost).toBeGreaterThanOrEqual(0);
      expect(o.travelMin).toBeGreaterThan(0);
    });
  });
});
