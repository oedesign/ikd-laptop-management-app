# LaptopTrack (WDD 330 Final Project)

LaptopTrack is a **frontend-only Laptop Borrowing Management App** built with:
- HTML/CSS
- Vanilla JavaScript ES Modules
- Firebase Authentication
- Firebase Firestore
- Optional EmailJS

## Features

### Authentication & Access
- Register/Login with Firebase Auth
- Role-based routing (`student`, `admin`)
- Route guards for protected pages
- Blocked account handling (`suspended`, `deleted`)

### Student Experience
- Browse laptops with search/filter
- Borrow available laptops with duration selection
- View current checkout, due time, and overdue alerts
- Return current borrowed laptop
- View personal checkout history with filters
- View detailed laptop page and actions

### Admin Experience
- Admin dashboard summary cards
- Recent checkouts, overdue section, overdue refresh
- Laptop CRUD + status actions (maintenance/retired/available)
- User role/status management with self-lockout protection
- Checkout management with return actions
- Reports: usage, borrower activity, overdue, print view
- Recent activity log feed

### Logging & Notifications
- Activity logging for major actions:
  - user registered / logged in
  - laptop added / edited / deleted / borrowed / returned
  - user suspended / reactivated / role changed
- Optional EmailJS support for:
  - checkout confirmation
  - return confirmation
  - overdue reminders

## Project Structure

- `*.html` pages for student/admin/auth routes
- `css/` design system + page-specific styles
- `js/` modular logic by domain
- `firestore.rules` draft security rules

## Firebase Collections

Expected collections:
- `users`
- `laptops`
- `checkouts`
- `activityLogs`
- `notifications` (optional)

## Setup Instructions

1. Create a Firebase project.
2. Enable:
   - Authentication (Email/Password)
   - Firestore Database
3. Copy Firebase web config into `js/firebaseConfig.js`.
4. (Optional) Configure EmailJS values in `js/email.js`.
5. Deploy `firestore.rules` to Firestore.
6. Serve project locally (any static server):
   - VS Code Live Server, or
   - `python -m http.server` from project root.

## Firestore Rules

A draft ruleset is included in `firestore.rules`.
> Frontend checks are not enough. Deploy Firestore rules before production use.

## Manual Testing Steps

1. Register a student account.
2. Login as student and verify dashboard access.
3. Borrow an available laptop and verify:
   - checkout record created
   - laptop status changed
   - current checkout appears
4. Return laptop and verify status/reset.
5. Login as admin and verify admin pages.
6. Test admin user role/status changes.
7. Test laptop create/edit/delete and status actions.
8. Test history filters/search.
9. Test overdue refresh and overdue visuals.
10. Verify responsive behavior on mobile widths.

## Notes

- This app is frontend-only and intended for learning/project use.
- EmailJS integration is optional and non-breaking when not configured.
