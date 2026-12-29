# MotoYatra

Group motorcycle trips in India: organisers list trips, riders pay to register, and paid riders get the full trip details and the group chat.

- **App:** React Native 0.89 (CLI) + TypeScript, one app for riders and organisers
- **Backend:** Supabase (Postgres, phone OTP auth, Storage, Realtime, Edge Functions)
- **Bundle ID:** `com.motoyatra.app` · **Deep links:** `motoyatra://`

## Getting started

You need Node 22.11+, JDK 17, Android Studio, Xcode with CocoaPods, and Docker (for local Supabase).

```sh
npm install
cp .env.example .env.dev          # fill in after starting Supabase
npm run db:start                  # local Supabase; prints the API URL and anon key
cd ios && bundle install && bundle exec pod install && cd ..
npm run ios                       # or: npm run android
```

Put the `API URL` and `anon key` from `npm run db:start` into `.env.dev`. The same file works on both simulators: the app turns `127.0.0.1` into `10.0.2.2` on the Android emulator and back on the iOS simulator. On a real phone, use your computer's Wi-Fi IP address instead (for example `http://192.168.1.20:54321`). After changing `.env.dev`, rebuild the app (`npm run ios` / `npm run android`), because a Metro reload doesn't pick it up.

**Sample trips:** the four trips from the mockups load automatically when local Supabase starts (`supabase/seed.sql`). `npm run db:reset` puts them back.

**Signing in locally:** no SMS is sent. Every test number uses the code `123456` (set in `supabase/config.jsonc`):

| Number                          | Who                                                                 |
| ------------------------------- | ------------------------------------------------------------------- |
| `99999 00001`, `99999 00002`    | New users: try sign-up, pick rider or organiser                     |
| `99999 00009`                   | Demo Organiser (verified), runs the sample trips, requests on Spiti |
| `99999 00003`, `00004`, `00005` | Priya, Vikram, Ananya: riders who asked to join Spiti               |

**Rider and organiser modes:** at sign-up each user picks "I want to ride" or "I organise trips", and can switch from their profile. Riders get Discover, My trips and Profile. Organisers get Trips (Live, Drafts, Past), Payouts and an organiser Profile, and can create, edit and manage trips. New organisers start unverified: they can save drafts but not publish. To approve one locally, open Studio (http://127.0.0.1:54323), table `organisers`, and set `kyc_status` to `approved`.

## Project layout

```
src/
  components/      shared UI (Button, TextField, Screen, DateField, chips, tabs, stepper)
  features/
    auth/          phone OTP sign-in
    profile/       profile screen, profile setup and edit
    organiser/     organiser app: trips home, create/edit trip, manage trip, payouts, profile
    trips/         Discover (search, region filters, trip cards) and My trips
  lib/             Supabase client, env, formatting, types
  navigation/      auth gate → profile setup → main tabs
  store/           Redux Toolkit store and the RTK Query API (`api.ts`)
  theme/           colours and fonts from the UI mockups (Royal purple)
assets/fonts/      Inter and Space Grotesk (SIL Open Font License)
supabase/
  config.jsonc     local Supabase settings
  migrations/      database schema and access rules
  tests/           access-rule checks
```

## State management

Redux Toolkit and RTK Query are the only state management.

- `src/store/index.ts` is the Redux store. Slices hold app state, such as the signed-in session (`features/auth/authSlice.ts`).
- `src/store/api.ts` is the one RTK Query API for everything loaded from Supabase. Each feature adds its endpoints with `api.injectEndpoints` in its own `api.ts`, and screens use the generated hooks (`useTripQuery`, `useSendMessageMutation`, …).
- Endpoints call Supabase in `queryFn` and return errors as plain `{ message, code? }` objects. Cache tags (`Trip`, `MyTrips`, `Inbox`, …) refresh related data after a change. Chats stay live through Supabase Realtime in `onCacheEntryAdded`.
- Signing out clears the cached data.

## Database and access rules

The schema lives in `supabase/migrations`. The important rules are enforced in the database, not in the app:

- Trip details (itinerary, meeting point, contacts) and the trip chat are visible only to the organiser and riders whose registration is **paid**.
- The app can't write to `payments` or change a registration's status directly. Joining, approving and cancelling go through database functions (`request_to_join`, `respond_to_request`, `cancel_registration`); `paid` is set only by the payment webhook using the service role.
- Only organisers with approved KYC can publish a trip. KYC status, payout account and commission can't be set from the app.

Run the access checks after any schema change, and before every release:

```sh
npm run db:test
```

## Payments (Razorpay)

Approved riders pay from the trip page: **Pay ₹X** → review the cancellation policy and accept the rider waiver → Razorpay checkout (UPI, cards, netbanking) → receipt. The seat is held for 24 hours after approval; after that it frees up and the rider can ask again.

The app never marks itself paid. Supabase Edge Functions in `supabase/functions/` do the money work with the service role:

| Function           | What it does                                                                                            |
| ------------------ | ------------------------------------------------------------------------------------------------------- |
| `create-order`     | Checks the seat is approved and still held, records the waiver, creates the Razorpay order              |
| `verify-payment`   | Checks Razorpay's signature with the key secret, then marks the registration paid                       |
| `razorpay-webhook` | Same, for payments that finish after the app closed (Razorpay Dashboard → Webhooks, `payment.captured`) |
| `cancel-booking`   | Rider cancels a paid seat; refund follows the trip's policy (`refund_for_policy` in the database)       |
| `cancel-trip`      | Organiser cancels; every paid rider is refunded in full                                                 |

**Run them locally:**

1. `cp supabase/functions/.env.example supabase/functions/.env`
2. `npm run functions` (with local Supabase already running)

With `PAYMENTS_SIMULATE=true` (the default in the example) no Razorpay account is needed: orders and payments are fake and no money moves. To use Razorpay test mode, put your test Key ID and Key Secret in that file and set `PAYMENTS_SIMULATE=false`. The native checkout needs a rebuild after installing: `cd ios && pod install`, then `npm run ios` / `npm run android`.

Payouts to organisers' bank accounts (Razorpay Route) are not wired yet: they need MotoYatra's business KYC on Razorpay first.

## Trip chat

Each trip has a group chat in `messages`, with live updates through Supabase Realtime.

- Only the organiser and paid riders can read and post. Riders who haven't paid (including approved ones) see nothing in it.
- Riders see the chat icon on My trips, Your trip and Trip details. If they haven't paid, tapping it shows a pop-up with their next step: book a seat, wait for approval, or pay.
- Organisers open it from Manage trip. To reach a rider who hasn't paid, they message them privately.
- Only the organiser can post an announcement ("New announcement" on Manage trip). The latest one is pinned at the top of the chat.
- `chat_reads` stores when each person last opened a chat. `chat_unread_counts()` powers the unread badges on My trips, Trip details and the organiser's trip cards.

The rules live in `supabase/migrations/20261217100000_trip_chat.sql` and `20261222100000_paid_only_group_chat.sql`, and `npm run db:test` checks them.

## One-to-one chats

Private chats between two people on a trip live in `direct_chats` and `direct_messages`.

- The organiser and any rider who has asked to join their trip can message each other.
- Two riders can message each other only when both have paid for the same trip, and only after a message request is accepted: the first message (`send_chat_request`) arrives as a request, the sender can't send more until the other rider accepts (`respond_chat_request`), and a declined request still looks "sent" to the sender. Chats with the organiser skip the request.
- Either person can block the other (`blocks`), which stops new messages both ways. The blocked person isn't told.
- When someone leaves the trip or is blocked, the chat stays readable but closes for new messages. The database checks the rules on every message.
- Chats start through `open_direct_chat(trip, person)`. The Messages inbox (the chat icon on My trips and Trips) comes from `my_direct_chats()`.

Riders reach fellow riders on **Your trip**, which opens when a rider taps a trip in Discover or My trips. It shows the trip at a glance (status, dates, distance, riders going, meet-up point for paid riders), the organiser, message requests and the other riders. Full itinerary and booking stay on Trip details. The rider list comes from `trip_riders(trip)`, appears once the rider is approved, and shows only first name, city and bike.

The rules live in `supabase/migrations/20261217110000_direct_messages.sql` and `20261217120000_chat_requests.sql`, and `npm run db:test` checks them.

## Push notifications

Push goes through Firebase Cloud Messaging (`@react-native-firebase/messaging`).

| Who        | Gets a notification when                                                                                                                             |
| ---------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| Organisers | a rider asks to join, pays, or cancels a paid seat                                                                                                   |
| Riders     | their request is approved, declined or waitlisted, 3 hours before the 24-hour payment window ends, booking confirmed, trip cancelled, refund started |
| Both       | group chat messages and announcements (organiser and paid riders only), private messages, chat requests, accepted requests                           |

How it works:

- Database triggers in `supabase/migrations/20261229100000_push_notifications.sql` add rows to `notifications`, a queue nobody can read from the app. Messages from one chat replace each other on the phone instead of piling up.
- Each new row pings the `send-push` Edge Function (through `pg_net`), which sends it to every phone in `device_tokens` and drops tokens Firebase says are dead. A `pg_cron` job pings it every minute as a safety net and queues the pay-soon reminders every 10 minutes.
- The app asks for permission after sign-in, registers the phone with `register_device_token()`, and removes it on log out. While the app is open, notifications show as a banner at the top (not for the chat already on screen). Tapping one opens Manage trip, Payment, Your trip or the chat.

- **Profile → Notifications** lets each person mute trip updates, payment reminders, announcements, group chat or private messages (`notification_prefs`, everything on by default). A muted notification is dropped before it is queued, and the app still shows messages and unread badges. The screen warns when the phone itself blocks notifications, with a button to its settings.

**Run it locally:** `npm run functions` as for payments. Without `FIREBASE_SERVICE_ACCOUNT` in `supabase/functions/.env`, `send-push` only logs each notification (`[push simulated]`), so you can check the triggers without Firebase.

**Real notifications on a phone (Android first):**

1. Create a free project in the [Firebase console](https://console.firebase.google.com) and add an Android app with package `com.motoyatra.app`.
2. Download `google-services.json` into `android/app/` (git-ignored), then rebuild with `npm run android`. Use a device or an emulator image with Google Play.
3. In Firebase → Project settings → Service accounts, generate a private key and put it in `supabase/functions/.env` as `FIREBASE_SERVICE_ACCOUNT` (one line of JSON, or `base64 -i key.json`). Restart `npm run functions`. Never commit the key.

iOS also needs a paid Apple Developer account: create an APNs key and upload it in Firebase → Cloud Messaging, add an iOS app with bundle ID `com.motoyatra.app`, put `GoogleService-Info.plist` in `ios/MotoYatra/` (git-ignored), turn on the Push Notifications capability in Xcode, then `cd ios && pod install`. The Podfile now uses dynamic frameworks, which React Native Firebase needs. Push doesn't work on the iOS simulator without that setup.

Without the Firebase files, the app builds and runs normally, just without push.

## Scripts

| Command                               | What it does                                      |
| ------------------------------------- | ------------------------------------------------- |
| `npm run lint` / `typecheck` / `test` | ESLint, TypeScript, Jest                          |
| `npm run db:start` / `db:stop`        | Start or stop local Supabase                      |
| `npm run db:reset`                    | Rebuild the local database from migrations        |
| `npm run db:test`                     | Run the access-rule checks                        |
| `npm run db:types`                    | Generate TypeScript types from the local database |

CI runs lint, type check, unit tests and the database access checks on every pull request.

## Connecting a hosted Supabase project

1. Create a project at supabase.com (Mumbai region, `ap-south-1`, is closest to riders in India).
2. `npx supabase link --project-ref <ref>` then `npx supabase db push` to apply the migrations.
3. In the dashboard, turn on **Phone** sign-in under Authentication and add an SMS provider (Twilio, MessageBird, Vonage or Textlocal). Indian numbers need DLT-registered SMS templates.
4. Put the project URL and anon key in `.env.prod`. Never put the service role key in the app.
