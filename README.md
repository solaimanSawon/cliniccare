# ClinicCare — Clinic Appointment System

**▶ Live Demo: [https://cliniccare-two.vercel.app](https://cliniccare-two.vercel.app)**

A calm, deep-themed clinic appointment platform: patients browse doctors by
specialty, pick a date and time slot for the next 14 days, and get an instant
serial number. Admins manage the day's appointments from a dashboard.

**Stack:** React 19 · Vite · Express 5 · JWT auth · JSON-file data store
(`server/data.json`, seeded on first run)

## Features

- Public doctor directory — 8 seeded doctors with specialty, chamber, fee (৳),
  rating, available days and time slots; search + specialty filter
- Patient register / login (JWT + bcrypt)
- Booking flow: doctor → date (next 14 days, unavailable weekdays disabled) →
  free time slot (booked slots disabled, double-booking rejected server-side)
- Serial number per doctor per day
- My appointments with cancel; completed visits in the patient profile history
- Admin dashboard: stats cards, today's appointments, filter by
  doctor / date / status, mark completed or no-show, add new doctors
- Landing page with hero, specialties grid and "how it works"

## Demo accounts

| Role    | Email                  | Password  |
| ------- | ---------------------- | --------- |
| Patient | patient@cliniccare.app | Demo@123  |
| Admin   | admin@cliniccare.app   | Admin@123 |

## Run locally

```bash
npm install --include=dev
npm run build
npm start
```

Open http://localhost:3000

## Test

```bash
npm test
```

The smoke test boots the server on a temporary data file and verifies health,
doctor listing/filtering, login, booking, double-booking rejection,
cancellation, rebooking and admin actions.
