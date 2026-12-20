# VCAJ Food Coupon System — Setup

## What is included
- `food-coupons.html` / `food-coupons.js`: admin-only issuance from `members`, `players`, and `teamRegistrations` contact/captain records, plus manual guest issuance.
- `food-verify.html` / `food-verify.js`: admin-only QR and CODE128 barcode scanner with manual token entry.
- Coupons are one-meal, one-time-use records in `foodCoupons`; redemptions are logged in `foodCouponLogs`. Coupon document IDs are deterministic per event and source record, and issuance uses a transaction to avoid duplicate issuance from simultaneous Admin sessions.
- `admin.html` links to both pages.

## Before publishing
1. Review `firestore.rules` against the currently deployed rules. The included additions restrict coupon data to the existing admin function (`vcajofficial@gmail.com`).
2. Deploy the complete merged rules through Firebase Console > Firestore Database > Rules. Do not replace any production rules with only the two added match blocks.
3. Commit/upload `firebase.js`, `admin.html`, `food-coupons.html`, `food-coupons.js`, `food-verify.html`, `food-verify.js`, and the merged `firestore.rules`.
4. Open Admin > Food Coupon Management, load the people list, review the count, then generate.
5. Open Food Coupon Verification at the food counter. Allow camera permission and use HTTPS (GitHub Pages is HTTPS).

## Recipient scope and limitations
- Association members come from `members`.
- Tournament players come from `players`.
- One contact/captain coupon is created per `teamRegistrations` document when a contact/captain/name exists.
- Guests and additional helpers must be added manually.
- Team registration documents do not contain the full roster, so every team player must exist in `players` to receive an individual coupon.
- A person present in more than one collection can receive more than one coupon because source records are not safely mergeable without a shared unique person ID. Review the potential duplicate warning before issuance.

## One-time redemption safety
Verification uses a Firestore transaction. Only one concurrent scan can change `unused` to `redeemed`; subsequent scans return `ALREADY REDEEMED`. Scanner requires an internet connection. The barcode and QR encode a random 128-bit token; names and phone numbers are not encoded in the symbol.

## Libraries
QR generation, Code128 generation, and camera scanning use browser CDN libraries. Internet is required to load those libraries. Print/PDF uses the browser print dialog.
- Each generated coupon also has a Digital Coupon Share / Save action. On supported mobile browsers it opens the native share sheet (e.g. WhatsApp); otherwise it downloads a PNG image.
