// Hand-written to match supabase/migrations. Once a Supabase project is linked,
// regenerate with: npm run db:types
export type KycStatus = 'pending' | 'approved' | 'rejected';
export type TripDifficulty = 'easy' | 'moderate' | 'advanced';
export type TripStatus =
  | 'draft'
  | 'published'
  | 'full'
  | 'completed'
  | 'cancelled';
export type RegistrationStatus =
  | 'requested'
  | 'approved'
  | 'rejected'
  | 'waitlisted'
  | 'paid'
  | 'cancelled'
  | 'refunded';

export interface Profile {
  id: string;
  name: string;
  phone: string | null;
  city: string | null;
  bike_make: string | null;
  bike_model: string | null;
  bike_cc: number | null;
  emergency_contact_name: string | null;
  emergency_contact_phone: string | null;
  created_at: string;
  updated_at: string;
}

export interface Trip {
  id: string;
  organiser_id: string;
  title: string;
  start_date: string;
  end_date: string;
  start_city: string;
  price_paise: number;
  seats: number;
  min_cc: number | null;
  status: TripStatus;
  cover_url: string | null;
  public_summary: string | null;
  auto_approve: boolean;
  region: string | null;
  route_summary: string | null;
  difficulty: TripDifficulty;
  created_at: string;
  updated_at: string;
}

/** A trip as the Discover list loads it, with the computed seats_left column. */
export interface TripCardData extends Trip {
  seats_left: number;
}

export interface Registration {
  id: string;
  trip_id: string;
  rider_id: string;
  status: RegistrationStatus;
  requested_at: string;
  decided_at: string | null;
  paid_at: string | null;
}
