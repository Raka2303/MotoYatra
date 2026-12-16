import type {
  CancellationPolicy,
  ItineraryDay,
  Trip,
  TripDifficulty,
  TripPrivateDetails,
  TripStatus,
} from '@/lib/database.types';

export const REGIONS = [
  'Himalaya',
  'North',
  'South',
  'West',
  'East',
  'North-East',
  'Central',
] as const;

/** The "What's included" chips on the Create trip screen. */
export const INCLUSION_OPTIONS = [
  'Stays',
  'Breakfast & dinner',
  'Backup vehicle',
  'Mechanic',
  'Permits',
  'Fuel',
];

export const CANCELLATION_OPTIONS: {
  value: CancellationPolicy;
  label: string;
  short: string;
}[] = [
  {
    value: 'standard',
    label: 'Free until 30 days before, then 50%',
    short: '30 days',
  },
  { value: 'flexible', label: 'Free until 15 days before', short: '15 days' },
  { value: 'no_refunds', label: 'No refunds', short: 'No refunds' },
];

/** The three steps of the Create trip flow. */
export const STEPS = ['Basics', 'Itinerary', 'Price & publish'] as const;
export type Step = 1 | 2 | 3;

export const MIN_SEATS = 2;
export const MAX_SEATS = 40;

export type TripFormValues = {
  title: string;
  startCity: string;
  endPoint: string;
  startDate: string;
  endDate: string;
  difficulty: TripDifficulty | null;
  region: string | null;
  seats: number;
  summary: string;
  itinerary: ItineraryDay[];
  meetingPoint: string;
  contactInfo: string;
  packingList: string;
  priceRupees: string;
  rentalOffered: boolean;
  rentalPriceRupees: string;
  inclusions: string[];
  cancellationPolicy: CancellationPolicy;
  autoApprove: boolean;
  // Kept from earlier trips; not on the form.
  routeSummary: string;
  distanceKm: number | null;
  minCc: number | null;
};

export const emptyTripForm: TripFormValues = {
  title: '',
  startCity: '',
  endPoint: '',
  startDate: '',
  endDate: '',
  difficulty: null,
  region: null,
  seats: 12,
  summary: '',
  itinerary: [{ day: 'D1', title: '', note: '' }],
  meetingPoint: '',
  contactInfo: '',
  packingList: '',
  priceRupees: '',
  rentalOffered: false,
  rentalPriceRupees: '',
  inclusions: [],
  cancellationPolicy: 'standard',
  autoApprove: false,
  routeSummary: '',
  distanceKm: null,
  minCc: null,
};

export function tripToForm(
  trip: Trip,
  priv: TripPrivateDetails | null,
): TripFormValues {
  return {
    title: trip.title,
    startCity: trip.start_city,
    endPoint: trip.end_point ?? '',
    startDate: trip.start_date,
    endDate: trip.end_date,
    difficulty: trip.difficulty,
    region: trip.region,
    seats: trip.seats,
    summary: trip.public_summary ?? '',
    itinerary: trip.itinerary_outline?.length
      ? trip.itinerary_outline
      : emptyTripForm.itinerary,
    meetingPoint: priv?.meeting_point_name ?? '',
    contactInfo: priv?.contact_info ?? '',
    packingList: priv?.packing_list ?? '',
    priceRupees: String(Math.round(trip.price_paise / 100)),
    rentalOffered: trip.rental_price_paise !== null,
    rentalPriceRupees:
      trip.rental_price_paise !== null
        ? String(Math.round(trip.rental_price_paise / 100))
        : '',
    inclusions: trip.inclusions ?? [],
    cancellationPolicy: trip.cancellation_policy ?? 'standard',
    autoApprove: trip.auto_approve,
    routeSummary: trip.route_summary ?? '',
    distanceKm: trip.distance_km,
    minCc: trip.min_cc,
  };
}

export type TripPayload = {
  trip: Omit<
    Trip,
    'id' | 'organiser_id' | 'status' | 'cover_url' | 'created_at' | 'updated_at'
  >;
  privateDetails: Pick<
    TripPrivateDetails,
    'meeting_point_name' | 'contact_info' | 'packing_list'
  >;
};

export type TripErrors = Partial<Record<keyof TripFormValues, string>>;

/** Which step each field is on, so a failed publish can jump to it. */
export const FIELD_STEP: Partial<Record<keyof TripFormValues, Step>> = {
  title: 1,
  startCity: 1,
  endPoint: 1,
  startDate: 1,
  endDate: 1,
  difficulty: 1,
  region: 1,
  seats: 1,
  itinerary: 2,
  priceRupees: 3,
  rentalPriceRupees: 3,
};

export function firstStepWithError(errors: TripErrors): Step | null {
  const steps = Object.keys(errors).map(
    k => FIELD_STEP[k as keyof TripFormValues] ?? 3,
  );
  return steps.length ? (Math.min(...steps) as Step) : null;
}

function rupees(text: string): number | null {
  const t = text.replace(/[,\s₹]/g, '');
  return /^\d+$/.test(t) ? Number(t) : null;
}

/** What the organiser gets per rider after MotoYatra's commission, in rupees. */
export function payoutPerRider(
  priceRupees: string,
  commissionRate: number,
): number | null {
  const price = rupees(priceRupees);
  return price === null ? null : Math.round(price * (1 - commissionRate));
}

/**
 * Checks the form. Drafts need only a name and dates; publishing needs
 * everything riders see. `bookedSeats` is the floor for seats when editing.
 */
export function validateTrip(
  v: TripFormValues,
  target: TripStatus,
  today: string,
  bookedSeats = 0,
): { errors: TripErrors; payload: TripPayload | null } {
  const errors: TripErrors = {};
  const publishing = target !== 'draft';
  const need = (key: keyof TripFormValues, ok: boolean, message: string) => {
    if (!ok && !errors[key]) {
      errors[key] = message;
    }
  };

  need(
    'title',
    v.title.trim().length >= 3,
    'Give the trip a name (at least 3 letters)',
  );
  need(
    'startCity',
    !publishing || !!v.startCity.trim(),
    'Where does the ride start?',
  );
  need('startDate', !!v.startDate, 'Pick a start date');
  need('endDate', !!v.endDate, 'Pick an end date');
  if (v.startDate && v.endDate && v.endDate < v.startDate) {
    errors.endDate = 'The trip has to end on or after the start date';
  }
  if (publishing && v.startDate && v.startDate < today) {
    errors.startDate = 'The start date has passed';
  }
  need('difficulty', !publishing || !!v.difficulty, 'Pick a difficulty');
  need(
    'region',
    !publishing || !!v.region,
    'Pick a region so riders can find the trip',
  );
  if (v.seats < Math.max(MIN_SEATS, bookedSeats) || v.seats > MAX_SEATS) {
    errors.seats =
      bookedSeats > MIN_SEATS
        ? `Seats can't go below the ${bookedSeats} already booked`
        : `Seats must be between ${MIN_SEATS} and ${MAX_SEATS}`;
  }

  const itinerary = v.itinerary
    .map(d => ({
      day: d.day.trim(),
      title: d.title.trim(),
      note: d.note?.trim() || undefined,
    }))
    .filter(d => d.title);
  need(
    'itinerary',
    !publishing || itinerary.length > 0,
    'Add at least one day to the itinerary',
  );

  const price = v.priceRupees.trim() ? rupees(v.priceRupees) : null;
  if (v.priceRupees.trim() && (price === null || price > 10_000_000)) {
    errors.priceRupees = 'Enter the price per rider in rupees';
  }
  need(
    'priceRupees',
    !publishing || price !== null,
    'Enter the price per rider in rupees',
  );
  const rental = v.rentalOffered ? rupees(v.rentalPriceRupees) : null;
  need(
    'rentalPriceRupees',
    !v.rentalOffered || rental !== null,
    'Enter the rental bike price in rupees',
  );

  if (Object.keys(errors).length) {
    return { errors, payload: null };
  }

  const start = v.startCity.trim();
  const end = v.endPoint.trim();
  return {
    errors,
    payload: {
      trip: {
        title: v.title.trim(),
        start_city: start,
        end_point: end || null,
        route_summary:
          v.routeSummary.trim() || (start && end ? `${start} → ${end}` : null),
        start_date: v.startDate,
        end_date: v.endDate,
        difficulty: v.difficulty ?? 'moderate',
        region: v.region,
        seats: v.seats,
        public_summary: v.summary.trim() || null,
        itinerary_outline: itinerary.map((d, i) => ({
          ...d,
          day: d.day || `D${i + 1}`,
        })),
        price_paise: (price ?? 0) * 100,
        rental_price_paise: rental === null ? null : rental * 100,
        inclusions: v.inclusions,
        cancellation_policy: v.cancellationPolicy,
        auto_approve: v.autoApprove,
        distance_km: v.distanceKm,
        min_cc: v.minCc,
      },
      privateDetails: {
        meeting_point_name: v.meetingPoint.trim() || null,
        contact_info: v.contactInfo.trim() || null,
        packing_list: v.packingList.trim() || null,
      },
    },
  };
}
