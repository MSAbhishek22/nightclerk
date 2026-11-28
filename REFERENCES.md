# REFERENCES.md — design references opened before building NightClerk's UI

Opened 28 Nov 2026, before any UI code was written. Patterns and approach only — no code, template or asset from any reference is in this project.

1. **dark.design** (gallery) — https://www.dark.design/
   Inspected: the current dark-software listings (Railway, Linear-style product UIs among them).
   Pattern used: near-black panels, hairline 1px borders, a single accent colour doing all the emphasis work.
   Adapted: NightClerk's console panels and borders. Not copied: any listed site's layout, branding or imagery.

2. **godly.website** (gallery) — https://godly.website/
   Inspected: the curated recent-work gallery.
   Pattern used: first-screen discipline — one clear statement before any detail.
   Adapted: the problem → solution → outcome strip at the top of the page. Not copied: any featured site's design.

3. **land-book.com** (gallery) — https://land-book.com/
   Inspected: landing-page listings, including agentic-product pages (e.g. Pylon's "Agentic B2B Support" listing).
   Pattern used: product pages that put the working product immediately after the story, and proof (numbers) after the product.
   Adapted: page order — story, console, safety, bench, limits. Not copied: any template or asset.

4. **onepagelove.com** (gallery) — https://onepagelove.com/
   Inspected: one-page site anatomy across the latest listings.
   Pattern used: everything that matters on one screen; no navigation, no second page.
   Adapted: NightClerk is a single-screen console. Not copied: any listed template.

5. **21st.dev** (component library) — https://21st.dev/
   Inspected: the component catalogue and its shadcn-style conventions (status pills, number tickers, chips).
   Pattern used: small mono pills for status, chips for per-email outcomes.
   Adapted: rebuilt in plain CSS for this stack. Not copied: no React/Tailwind source.

6. **tremorlabs/tremor** (GitHub repo) — https://github.com/tremorlabs/tremor
   Inspected: the dashboard component set (KPI cards, trackers, bar lists).
   Pattern used: the morning-digest KPI grid — a large number over a small-caps label, grouped in a card.
   Adapted: hand-written CSS with the same information pattern. Not copied: the repo is React; nothing was lifted. (Noted from the UI reference list: the repo has been quiet ~13 months — used as a pattern reference only.)

7. **ghosh/uiGradients** (GitHub repo) — https://github.com/ghosh/uiGradients
   Inspected: `gradients.json` — how named gradients place their stops.
   **Background study:** smooth dark fields come from 2–3 deliberately placed stops, not from a two-colour guess. NightClerk's background was rebuilt from its own palette on that lesson: ink blue `#0a0e18 → #0c1220 (52%) → #101a30`, a faint 1px graph-paper grid (a desk at night), and one warm amber radial glow at the top left — the desk lamp the product is named for. No named gradient was shipped and no asset was copied.

**Differentiation (Blueprint H.5):** palette (ink blue + lamp amber, no purple/blue tech gradient) · type (monospace trace as a first-class citizen) · layout (three-column live console, not a marketing page) · motion (only the run itself moving, step by step; reduced-motion respected) · background (grid + lamp glow from the product's own scene).
