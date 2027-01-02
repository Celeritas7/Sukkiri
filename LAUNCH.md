# Using Sukkiri: setup and everyday use

Sukkiri is a web app you install from a link. It works offline once installed, and signing in
keeps your phone, iPad and PC in step.

**Link:** https://celeritas7.github.io/Sukkiri/

---

## 1. One-time setup (on GitHub and Supabase)

Do this once; every device then installs from the link above.

1. **Turn on GitHub Pages:** repo **Settings → Pages → Build and deployment → Source: Deploy
   from a branch → Branch: `main`, folder `/ (root)` → Save.** Wait a minute, then open the link.
2. **Google sign-in (optional):** in Supabase → **Authentication → URL Configuration → Redirect
   URLs**, add `https://celeritas7.github.io/Sukkiri/Sukkiri.dc.html`.

## 2. Install on each device

- **Android (Chrome):** open the link → menu ⋮ → **Install app** (or "Add to Home screen").
- **iPad / iPhone (Safari only):** open the link → **Share** → **Add to Home Screen** → Add.
- **PC (Chrome or Edge):** open the link → the install icon in the address bar, or
  ⋮ → **Cast, save and share → Install page as app**.

Open the installed app once while online. After that it opens with no connection.

## 3. First run

1. **Sign in** with email or Google. "Continue on this device only" also works, but then nothing
   is backed up and devices don't share data.
2. Today shows a **Get started** card with three steps:
   - **Check your area.** Garbage days and weather follow it. Change it in Settings →
     Location; "📍 Use my location" fills in the numbers.
   - **Pick your check-in day:** Saturday or Sunday, in Settings → Check-ins and points.
   - **Take your standard photos:** one photo of each spot when it's tidy (Photo check-in).
3. Optional, in **Settings → Reminders**: turn on the **garbage night-before reminder** and pick
   6, 8 or 9 pm.

Then make the data yours: delete cycles you don't do (⋯ → Delete), fix intervals
(⋯ → Edit name and interval), set supply prices and refill intervals, and add long holidays in
Deep clean.

## Room feels too messy? Start with a Room reset
On Today, tap **Set up Room reset** (also in Settings). Pick your days and check the zones. On those days Today shows
one zone with a 15 minute timer; everything else is folded away. If you miss a day, the same zone waits, and you lose no
points. After photos stay on the device you took them with; the days, zones and progress sync.
When you finish (or stop), your routines start again gently: a few on each of your days, nothing late. For a nudge on
your days, turn on **Settings → Reminders → Room reset reminder**.

## Lots of late tasks? Start fresh
With three or more late tasks, Today offers **Start fresh**. It gives them new dates a few at a time, so nothing shows
as late. Your "last done" history stays.

## 4. Weekly rhythm

- **Every day:** open Today and tap ✓ on what you did (+10 each; Undo if you tapped by mistake).
  Use ▶ to time a task.
- **Before the weekend:** open **Plan for this weekend** on Today. It splits what's due by
  Saturday and Sunday, with estimated times and the garbage for each day.
- **Check-in day:** Photo check-in → take this week's photo of each spot → compare it with the
  standard photo → score it (**Spotless · Mostly tidy · Needs tidying · Messy**). The last two add
  a tidy-up to Today. Finishing gives +20, adds a week to your streak and saves a report. Inside
  claude.ai, Claude can also compare the photos for you.
- **Missing a check-in** costs 15 points (30 in strict mode) and resets the streak. It only counts
  once you have at least one standard photo.
- **Evening before collection:** the reminder notification (if on) says what goes out and which
  bag. Today shows the same reminder.
- **Supplies running low:** they appear in Shopping; tick **Request** and send them to the Cost
  app.

## 5. What syncs, and what stays on the device

| Data | Where it lives |
|---|---|
| Cycles, history, points, notes, reports, shopping, supplies, settings | On the device and in your account backup (merged safely between devices) |
| Photos (standard and weekly) | **This device only.** Take standard photos on the device you check in with. |
| Theme (Forest Morning or Classic) | This device only |
| Location | This device only |
| Garbage reminder "already sent" marker | This device only |

Each installed copy is its own device: the iPad home-screen app and an iPad Safari tab don't share
data unless you sign in on both.

## 6. Reminders: what to expect

- Notifications arrive while Sukkiri is **open or running in the background**. A phone that has
  fully closed the app won't get them yet. Real push reminders need a small server piece (a
  Supabase function); that's a later step that needs your go-ahead.
- iPad and iPhone: notifications only work in the **Home Screen app** (iOS 16.4 or later), not in a
  Safari tab.
- If nothing arrives, use **Send a test** in Settings → Reminders and check that notifications are
  allowed for Sukkiri in the browser or phone settings.

## 7. Updates

Open the app while online; the next launch runs the new version. The version is in
Settings → About this app.

## 8. Links to your other apps

- **Calendar:** when you're signed in, Sukkiri sends its cleaning cycles and garbage days to the
  calendar through your account. Settings → Account & sync → "Push cycles to calendar" forces a
  resend. Away days from the calendar come back to Sukkiri, which warns about clashes.
- **Cost app:** shopping requests go through the Akatsuki hub, and Cost's replies (approved or
  rejected) show on each item.

## 9. Running it on your PC without the internet link (optional)

Double-click **`run-sukkiri-local.bat`**. It serves the app at
`http://localhost:8091/Sukkiri.dc.html` (needs Python with "Add to PATH" ticked). Keep the black
window open while you use it. Don't open `Sukkiri.dc.html` by double-clicking the file:
`file://` blocks parts the app needs. A local copy has its own storage, separate from the
installed app; sign in to share data.

## Good to know

- **Garbage days** are the real Saitama-shi Minami-ku schedule. Edit them on the Garbage tab if
  you move.
- **Cleaning intervals** are estimates. Adjust them to how you actually live.
- **Clearing site data** for Sukkiri wipes this device's copy and its photos. Your account backup
  keeps everything except photos.
