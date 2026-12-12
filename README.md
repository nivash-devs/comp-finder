# CompFinder

Find competitions you can actually enter. Tell it your age, where you live, and whether you lean domestic or international. It hides what you can't enter and orders the rest.

No build step and no dependencies. Open `index.html`, or run a local server:

```
npx serve .
```

## How it works

- **Settings** (age, country, state, city, domestic or international) are kept in memory only. Nothing is saved in the browser, so every reload starts the setup again. To bring saving back, restore the `localStorage` read and write in `load()` and `save()` in `app.js`.
- The slider only changes the **order**. The India / International buttons are the hard filter.
- Competitions with a known age or class limit that you don't meet are hidden (toggle in the filter bar). If the limit isn't known, the card says "Check age rules" instead of guessing.
- Class is estimated as `age - 5`, with one class of slack either way.

## Adding or fixing a competition

Everything lives in [`data/competitions.js`](data/competitions.js). Each entry is a plain object. Only fill in age or class limits you have actually read on the organiser's page. Leave them `null` otherwise.

Use `status: "confirmed"` only when you read the dates on the organiser's own page. Everything else is `"check"`. Update `window.LAST_CHECKED` when you re-verify.

## Not done yet

- Codeavour, Kreativity League, robotics leagues (Avishkaar, VEX India, FTC India, Technoxian) and Innovation Challenge (LPU) are on the research list but not added, because their dates are unconfirmed.
- Some entries have no official link yet and show a search link instead.
