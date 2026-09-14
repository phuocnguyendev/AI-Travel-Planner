import { TripEntity } from '../entities/trip.entity';

export const TRIP_REPOSITORY = 'TRIP_REPOSITORY';

export interface ICreateTripData {
  title: string;
  description?: string;
  userId: string;
  startDate: Date;
  endDate: Date;
  budget?: number;
  currency?: string;
}

export interface IUpdateTripData {
  title?: string;
  description?: string;
  startDate?: Date;
  endDate?: Date;
  budget?: number;
  status?: string;
}

export interface ITripRepository {
  create(data: ICreateTripData): Promise<TripEntity>;
  findAllByUser(userId: string): Promise<TripEntity[]>;
  findById(id: string): Promise<TripEntity | null>;
  update(id: string, data: IUpdateTripData): Promise<TripEntity>;
  delete(id: string): Promise<void>;
  saveItineraries(tripId: string, itineraries: any[]): Promise<TripEntity>;
  createVersion(tripId: string, data: any[], label?: string): Promise<any>;
  getVersions(tripId: string): Promise<any[]>;
  getVersion(tripId: string, versionId: string): Promise<any | null>;
  setShareId(tripId: string, shareId: string): Promise<any>;
  findByShareId(shareId: string): Promise<any | null>;
  setCities(tripId: string, cities: any[]): Promise<any[]>;
  createProposal(tripId: string, data: { reason?: string; createdBy?: string; diff: any; impact?: any }): Promise<any>;
  getProposals(tripId: string, status?: string): Promise<any[]>;
  getProposal(tripId: string, id: string): Promise<any | null>;
  decideProposal(id: string, status: string): Promise<any>;
}
