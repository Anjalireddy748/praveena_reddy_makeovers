# Praveena Reddy Makeovers — Website ZIP

A responsive Luxury Nude website with a private owner dashboard, portfolio photo upload/delete, customer feedback moderation and WhatsApp booking.

## Website details
- Brand: Praveena Reddy Makeovers
- Location: Uppal, Hyderabad
- WhatsApp: +91 79813 65122
- Instagram: @praveenareddymakeovers
- Starting price displayed: ₹2,500
- Uploaded floral PR logo included at `public/logo.webp`

## Run locally
1. Install Node.js 18 or newer.
2. Extract this ZIP.
3. Open a terminal in this folder and run `npm install`.
4. Copy `.env.example` to `.env`.
5. Edit `.env` and set:
   - `ADMIN_USERNAME=praveena`
   - `ADMIN_PASSWORD=` a strong private password of at least 12 characters. Give it only to Praveena.
   - `SESSION_SECRET=` a random secret of at least 32 characters.
6. Run `npm start`.
7. Open `http://localhost:3000`.
8. Praveena's private dashboard: `http://localhost:3000/admin/login`.

There is no public sign-up or second admin account. The only admin credentials are the values configured in `.env`. Do not upload `.env` or share the password.

## Deploying online
Deploy this Node.js project to a host that supports persistent disk storage. Set the three environment variables from `.env` in the host dashboard and use `npm start` as the start command. Set `NODE_ENV=production` and enable HTTPS. Keep the `data/` and `uploads/` directories on persistent storage; otherwise uploaded photos, feedback and sessions may be lost when the host restarts or redeploys. The website ZIP does not itself publish a public internet link; hosting is a separate step.

## Owner dashboard
- Upload JPG, PNG or WEBP photos (up to 5 MB each), add an optional caption, and delete photos.
- New customer feedback is private/pending until Praveena approves it.
- Praveena can approve, unpublish or delete feedback.
- Visitors can book through WhatsApp and open the Instagram profile.

## Security notes
The app uses password verification, a private session cookie, rate-limited login and feedback endpoints, server-side admin checks, image size/type limits and Helmet security headers. Use a unique password and a long random session secret. For production, use HTTPS and a persistent disk.
