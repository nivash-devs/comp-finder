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

- Left out because no official page or 2027 date could be confirmed: Junior Make-A-Thon (IIT Madras), Jacobs Teen Innovation Challenge, Kreativity League, Smart India Hackathon Junior, INOI, VEX India, Avishkaar, Innovation Challenge (LPU).
- Technoxian's school stage for this cycle has closed.
- Hack Club's hardware hackathon series "Uplink" (US, Feb 20 – Mar 28 2027) is not added yet because its own page hasn't been opened.
- Every entry links to the organiser's own page. Third-party listings are never used as links.
