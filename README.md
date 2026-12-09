# Foodie Customer Frontend

Customer-facing React application built with Vite.

## Requirements

- Node.js compatible with the Vite version in `package.json`
- The Foodie customer API running at `http://localhost:5000`

## Setup

```sh
npm ci
cp .env.example .env.local
npm run dev
```

The development server runs at `http://localhost:5173`. Set `VITE_API_URL` in `.env.local` to change the API origin. Set `VITE_GOOGLE_CLIENT_ID` to enable Google sign-in.

For a production bundle, run `npm run build`.