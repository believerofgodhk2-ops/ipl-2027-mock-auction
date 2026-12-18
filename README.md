# IPL 2027 Mock Auction — deployment starter

A dark-theme React + Vite mock auction application with three modes:
- **Single Player:** one human franchise and nine AI franchises.
- **Multiplayer:** selected human franchises bid; unselected franchises are AI-controlled.
- **Wisher Mode:** selected human franchises can bid; unselected franchises are spectators and cannot bid.

## Important data note
The bundled `src/data/players.json` is a **40-player verified starter sample**, not the complete final register. It is intentionally not padded with invented players. Import the complete official 16 December 2026 auction register as CSV using the upload icon in the Player Pool panel. The CSV must have these columns:

`id,name,country,role,basePrice,set,status`

- `basePrice` is in **crore** if the value is below 10 (e.g. `0.30`, `2.00`).
- `role` should be `BATTER`, `BOWLER`, `ALL-ROUNDER`, or `WICKETKEEPER`.
- `status` can be `Capped`, `Uncapped`, or `Associate`.
- `overseas` is inferred from `country !== India`.

A starter CSV is at `public/players-import-template.csv`.

### Official reference data
- Official IPL 2027 auction register (updated 16 Dec 2026): https://www.iplt20.com/cms/files/jot2qw8s50z1/1C2rzkzPKzoAooxX6DUxJ2/b633d1603787fc1463c336b0e14e108b/TATA_IPL_2027_Auction_List_16th_December.pdf
- IPL auction portal: https://www.iplt20.com/auction/2027
- Team pre-auction purses and available slots were compiled from published pre-auction reporting. Team purse figures are editable in `src/data/teams.json`; verify any late adjustments before using as a historical record.

The IPL 2027 auction concluded on 16 Dec 2026. This project resets the teams to **pre-auction** purse/slot settings so users can replay a mock auction; it does not reproduce the actual auction outcome. It is a fan-made simulation and is not affiliated with BCCI/IPL.

## Requirements
- Node.js 20+ recommended
- npm

## Run locally
```bash
npm install
npm run dev
```
Open the local URL printed by Vite.

## Build for Vercel
Vercel project settings:
- Framework preset: **Vite**
- Build command: `npm run build`
- Output directory: `dist`
- Install command: `npm install`

Deploy by importing this repository from GitHub into Vercel.

## Enable cross-device public rooms (optional but recommended)
Without Supabase credentials, the application runs in local single-browser mode. To create/join rooms across devices:

1. Create a project at https://supabase.com.
2. In Supabase, open **Project Settings → API** and copy the Project URL and `anon` / publishable key.
3. In Vercel, open **Project → Settings → Environment Variables** and add:
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_ANON_KEY`
4. Redeploy.

The room layer uses Supabase Realtime Broadcast and Presence. It is a lightweight fan-game sync layer, not a hardened competitive gaming backend. The host should create the room first, then share the six-character room code. Each participant should select their franchise and use the same room code. Do not put a Supabase `service_role` key in frontend environment variables.

## Current MVP scope / known limitations
- Auction mechanics include bid increments, sold/unsold, purse deduction only on SOLD, 25-player maximum and 8-overseas maximum.
- AI bidding uses role needs, purse pressure and selectable strategy heuristics. AI is deliberately a game opponent, not a prediction of real franchise decisions.
- The starter includes 40 player entries. Import the complete official 282-player shortlist to run the full register.
- Multiplayer synchronises auction state using Realtime Broadcast. For a production-grade public service, add authenticated profiles, server-side authoritative bid validation, persistent rooms, reconnect recovery, rate limits and abuse controls before opening it to large public traffic.
- Player photos, official franchise logos and trademarks are not bundled. Use licensed assets or neutral initials.
- CSV import expects simple comma-separated rows (no embedded commas inside quoted cells).

## Suggested next production upgrades
1. Move all bid/sold operations into Supabase Postgres RPC functions with transaction locks.
2. Add Supabase Auth (anonymous or email) and room membership tables.
3. Persist rooms, team assignments, bids and squads so refresh/reconnect does not lose the session.
4. Add host controls (pause, resume, nominate next player, end round).
5. Add full official 282-player dataset and a separate retained-squad dataset for each team if you want to replay from retained rosters rather than empty squads.
