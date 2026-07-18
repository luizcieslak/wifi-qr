# WiFi QR

Turn a network name and password into a printable QR card that guests scan to
join your WiFi. Add an optional PNG, JPEG, or WebP logo to the center of the
code; high error correction and a deliberately small image keep it scannable.
Everything runs in the browser: the password and logo are never sent anywhere.

## Develop

```sh
bun install
bun run dev      # http://localhost:5173
```

## Build

```sh
bun run build    # typechecks, then outputs static files to dist/
```

Deploy `dist/` to any static host, or just open it locally.

## How it works

`src/wifi.ts` builds the standard `WIFI:T:<auth>;S:<ssid>;P:<password>;;`
string that phone cameras parse, escaping the special characters (`\ ; , : "`)
so passwords with punctuation still work. `src/App.tsx` renders it to an SVG QR
code live as you type, and the print stylesheet prints just the card at a size
that scans cleanly.

## Stack

Vite + React + TypeScript, `qrcode.react` for rendering. Built with Bun.
