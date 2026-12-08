# Dental Clinic (React + Next.js API + MySQL)

Port of the Django app in `noble-infotech/HospitalSystem`: patients, appointments, walk-ins and queue, doctors and
staff, visit notes with tooth chart and treatment plan, prescriptions, billing, collections, price list, access log.

## Run on your computer (Windows, XAMPP)

1. Start MySQL in XAMPP and create an empty database called `clinic`.
2. Copy `.env.example` to `.env` and fill in the database values.
3. In the VS Code terminal:

       npm install
       npm run db:setup -- --demo
       npm run dev

4. Open http://localhost:3000. Demo logins (password `Clinic@2026`):
   `admin`, `reception`, `nurse`, `dr.kumar`, `dr.meena`, `dr.sameer`.

Automated tests (app running):

- `npm run test:parity` — the 41 tests of the Django app. **They wipe the database**, so they only run against one
  whose name ends in `_test`: create `clinic_test`, set `DB_NAME=clinic_test` for both the app and the tests.
- `npm test` — extra end-to-end checks on demo data. They add records, so use a test database.

## Hostinger

1. In hPanel create a MySQL database. Choose India as the server location.
2. In phpMyAdmin import `db/schema.sql` (empty database only).
3. Add a Node.js web app and upload this project without `node_modules`, `.next` and `.env`.
4. Set the variables from `.env.example` in the app's settings, with your real clinic details and a strong
   `ADMIN_PASSWORD`. The owner login is created at the first login. **Never run the demo setup there.**
5. Turn on HTTPS for the domain, then log in as owner, add doctors with working hours, then other staff,
   and set the fees in the price list.

For reminder calls, also do this. Hostinger stops an idle app, so the app's own timer is not enough.

6. Add the variable `CRON_SECRET` (16 or more letters and numbers) in the app's settings.
7. In the website's dashboard open Advanced > Cron Jobs and run every minute (`* * * * *`):
   Node path, then the full path of `scripts/remind.mjs`, then `https://your-domain.com`, then the secret.

## Render (demo only)

Render has no managed MySQL, so use an external MySQL database. `render.yaml` describes the web service.
Render has no India region: **use dummy data only**. Not yet tried on Render.

## Before real patient data

- Try a full day with dummy data using each role.
- Set up backups (`scripts/backup.sh` from cron, or Hostinger's database backups), keep a copy off the server,
  and test a restore. The script has not been run on Hostinger yet.
- Show patients a privacy notice, keep a breach-response plan, and have a lawyer review the setup (DPDP).

## Differences from the Django version

- There is no `/django-admin/` screen for editing data directly (use phpMyAdmin with care).
- Extras: the access log also records opening visit notes, CSV downloads and staff or price-list changes; an admin
  cannot remove their own admin role.
- Screens are drawn in the browser, so wording and layout can differ in small ways.

## Reminder calls

Fifteen minutes before a booked appointment, every screen lists it with call buttons. Automatic calls go to the
**patient only**, through Exotel (India):

1. In Exotel get an ExoPhone, then in App Bazaar create a flow with a Greeting applet, choose text-to-speech and type:
   `Hello, your appointment at Raja Dental Care is scheduled in 15 minutes. Please be ready.`
2. Fill the `EXOTEL_*` lines in `.env` (see `.env.example`); the flow's App ID is `EXOTEL_PATIENT_APP_ID`.

Setting `EXOTEL_DOCTOR_APP_ID` as well also calls the doctor. The app must be running at the time of the call. A failed
call is not retried. Tested only against a stand-in service, not a real Exotel account.

## Changes made after the port (these differ from the Django app)

Age replaces date of birth; Treatment plan and Treatment undergone are separate; payments are Cash, GPay or Card.
