# Worn

A personal outfit diary for the phone: log the day's looks, rate them and how you felt, see the colours you actually wear, keep your clothes as studio-style tiles, keep a wishlist, and plan outfits ahead.

It is a web app you add to your Home Screen. Everything stays on the phone.

## What it does

- **Today:** one or more looks a day, each with a photo, an editable suggested title, a 1–5 rating, a mood from −3 to +3 and state-of-mind tags.
- **Automatic palette:** three main colours are taken from each outfit photo, with fashion names (Ink, Oat, Cognac…). Tap a swatch to correct it.
- **References:** upload inspiration images or palettes and attach them to a look or a plan.
- **Calendar and Insights:** the month as colour strips, plus your most frequent and rarest colours by month, season or year, and how look and mood relate.
- **Wardrobe:** photograph an item and it is cut out from its background, centred on a studio tile with matched light and a soft shadow, and given a colour name. Wishlist items can be marked as owned, or have their shop photo replaced with your own.
- **Planner:** arrange items on a board for any of the next seven days.
- **Backup:** save everything (data and photos) to one zip file and restore it later.

## Install on iPhone

1. Open the app's address in Safari.
2. Tap **Share**, then **Add to Home Screen**.
3. Open it from the Home Screen icon. It works offline from then on.

The first time you add a clothing item, the app downloads its cutout model (about 90 MB) once and keeps it. Do this on Wi-Fi.

## Privacy and your data

- Photos and entries are stored only in the browser storage of your phone (IndexedDB). Nothing is uploaded anywhere.
- Background removal runs on the phone itself; the model files are served by this site, not a third party.
- Browser storage can be cleared by the system or by deleting the app. **Save a backup regularly** (Insights → Backup & restore) and keep the zip in Files or iCloud Drive.
- Restoring a backup replaces what is on the phone.

## Development

```bash
npm install
npm run dev      # http://localhost:5173
npm test         # unit tests (colour, palettes, studio maths, dates, suggestions)
npm run build    # production build in dist/
npm run preview  # serve the build
```

Stack: Vite, React, TypeScript, vite-plugin-pwa (offline and installable), `idb` for storage, `fflate` for backups, and `@imgly/background-removal` for cutouts. Fonts (Cormorant Garamond, Jost) are bundled for offline use.

`cutout-model.plugin.ts` copies the cutout model from `@imgly/background-removal-data` into `dist/cutout-model/` (and serves it in dev). The service worker caches it on first use rather than at install.

The app uses hash routes and relative paths, so `dist/` works from any folder, such as a GitHub Pages project site.

### Deploy

`.github/workflows/pages.yml` tests, builds and publishes to GitHub Pages on every push to `main`. In the repository settings, set **Pages → Source** to **GitHub Actions** once.

## Licences

The app's own code is private (`UNLICENSED`). `@imgly/background-removal` is AGPL-3.0, which is fine for personal use. Publishing a modified version for others would need the source to be offered under the AGPL, or a commercial licence from IMG.LY.

## Planned (v2)

- **Flat lay:** redraw a creased or tilted garment as a flat, even product shot with a generative image model. This needs a paid image API key and sends the item photo to that service, so it will be opt-in per item.
- Your own photos in the preloader, which currently uses placeholder looks until you have logged three.
