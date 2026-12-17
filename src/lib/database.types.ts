// Hand-written to match supabase/migrations. Once a Supabase project is linked,
// regenerate with: npm run db:types
export type UserRole = 'rider' | 'organiser';
export type KycStatus = 'pending' | 'approved' | 'rejected';
export type TripDifficulty = 'easy' | 'moderate' | 'advanced';
export type CancellationPolicy = 'standard' | 'flexible' | 'no_refunds';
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
  role: UserRole;
  created_at: string;
  updated_at: string;
}

export interface ItineraryDay {
  day: string;
  title: string;
  note?: string;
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
  distance_km: number | null;
  inclusions: string[];
  itinerary_outline: ItineraryDay[];
  end_point: string | null;
  /** Rental bike price; null when the organiser doesn't offer rentals. */
  rental_price_paise: number | null;
  cancellation_policy: CancellationPolicy;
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
  /** Approved riders must pay before this, or the seat is released. */
  payment_due_at: string | null;
  waiver_accepted_at: string | null;
}

export type PaymentStatus =
  | 'created'
  | 'captured'
  | 'failed'
  | 'refunded'
  | 'partially_refunded';

export interface Payment {
  id: string;
  registration_id: string;
  provider: string;
  provider_order_id: string;
  provider_payment_id: string | null;
  amount_paise: number;
  commission_paise: number;
  status: PaymentStatus;
  refund_amount_paise: number;
  provider_refund_id: string | null;
  created_at: string;
  updated_at: string;
}

export interface TripPrivateDetails {
  trip_id: string;
  itinerary: string | null;
  meeting_point_name: string | null;
  meeting_lat: number | null;
  meeting_lng: number | null;
  packing_list: string | null;
  contact_info: string | null;
}

export interface Organiser {
  profile_id: string;
  display_name: string;
  kyc_status: KycStatus;
  payout_account_id: string | null;
  commission_rate: number;
  created_at: string;
}

export type MessageKind = 'chat' | 'announcement';

/** A trip chat message. Announcements come from the organiser. */
export interface ChatMessage {
  id: number;
  trip_id: string;
  sender_id: string;
  body: string;
  kind: MessageKind;
  created_at: string;
}
