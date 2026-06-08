# Home Construction Tracker

A Vercel-ready React app for tracking home construction projects, contractors, progress, estimated money, paid money, balance left, material weights, custom rate calculations, payment history, and cash note requirements.

## Features

- Project tracker for work like railing, front wall builds, name plates, repairs, and finishing.
- Contractor details with name, work description, and phone number.
- Optional approx project amount: start with "total unknown", add advance payments, and enter the total later.
- Payment log with method, already-paid total, and pending balance when the total is known.
- Material table with custom units and grouped total weight.
- Custom calculation matrices for rate x quantity billing, with presets for iron, labour, tile/stone, and cement.
- Cash calculator for mixed-note splits and single-denomination comparisons.
- Local browser memory with visible save status, JSON export, and JSON import.

## Run locally

```bash
npm install
npm run dev
```

## Build

```bash
npm run build
```

## Deploy to Vercel

1. Push this folder to a GitHub repository.
2. Import the repository in Vercel.
3. Use the default Vite settings: build command `npm run build`, output directory `dist`.

## Storage

The app saves projects in browser `localStorage`, so data persists when you reopen the same browser on the same device. Use `Export backup` regularly to download a JSON backup, and `Import backup` to restore it.

For multi-device login-based storage, connect a database such as Supabase or Firebase later.
