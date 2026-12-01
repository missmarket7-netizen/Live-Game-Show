# Soulsync Live Game Show — Brand Spec

## Asset map

- Owner mark: `world-challenges-live/public/images/brand-soulsync.jpg`
- Virtual presenter: `world-challenges-live/public/images/brand-maro-new.png`
- Entertainment partner: `world-challenges-live/public/images/brand-qaddaha-app.png`
- Qaddaha / challenge identity: `world-challenges-live/public/images/brand-qaddaha-new.png`
- World Challenges identity: `world-challenges-live/public/images/brand-world-challenges-new.png`
- Digital partner: `world-challenges-live/public/images/mytwinlogo.png`
- Trophy accent: `world-challenges-live/public/images/brand-trophy.png`

## Design read

- Artifact: mobile-first live game-show landing page and vertical encounter screen.
- Audience: TikTok Live viewers watching on a phone, tablet, or shared laptop display.
- Visual language: broadcast control room meets premium glass arena; real logos and presenter assets lead, UI chrome stays quiet.
- Mode: redesign / preserve. Existing question, gift, captain, scoring, timer, routes, and storage contracts remain protected.
- Motion intensity: 4/10. Motion is reserved for entry, focus, feedback, and the presenter breathing layer.
- Information density: 7/10 on the encounter screen, 3/10 on the landing hero.
- Brand fidelity: 10/10. Soulsync is the owner; Qaddaha and My Twin are partners; the two challenge accounts are program identities.

## Tokens

- Ink: `#070817` and `#080918`
- Primary live accent: `#c8ff51`
- Qaddaha / premium accent: `#ffc928`
- Girls team: existing `--pink` / `#ff4f9a`
- Boys team: existing `--cyan` / `#35e6f7`
- Display type: existing `Space Grotesk` / Cairo stack
- Arabic body: existing Cairo stack
- Spacing rhythm: 4px base, 8px preferred increments
- Touch targets: minimum 44px for interactive controls on mobile
- Motion: `transform` and `opacity`; strong ease-out curve `cubic-bezier(.23,1,.32,1)`; reduced-motion fallback

## Layout decisions

The landing hero uses a single clear studio entry with Maro as its visual anchor. The channel grid no longer repeats the studio action; it exposes only the independent encounter and space routes. The encounter screen is ordered as live stage, captain command, question, score result, and control deck so the question remains the visual focus while the score is easy to read after the prompt.

## Research references

- HQ Trivia case study: https://www.bighuman.com/work/hq-trivia
- Livery live game shows: https://www.liveryvideo.com/solution-livery-live-game-shows/
- GSAP Flip: https://gsap.com/docs/v3/Plugins/Flip/
- GSAP stagger guidance: https://gsap.com/resources/getting-started/Staggers
