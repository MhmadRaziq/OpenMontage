# TEACHPAD ASSET MAP

Sources: WACZ CDX semantic URLs (`/assets/**`, `/landing/**`, `/icons/**`) + 52 local files in `reference/teachpad/live/_session/assets/images/` (dimensions measured with sips) + references found in captured HTML.

Treatment legend: **RECREATE** = rebuild equivalent with our own implementation · **SUBSTITUTE** = replace with our existing/derived asset · **DO NOT COPY** = proprietary imagery, never ship.

## Semantic asset URLs (from WACZ — EXACT paths)

| Asset | Category | Used on | Treatment |
|---|---|---|---|
| `/assets/teachpad-logo.webp` | branding | header (≤154px wide, max-h-32px) | DO NOT COPY → our own منصة المعلم mark |
| `/assets/avatars/elif-2.webp` (1024×1024) | mascot | dashboard greeting (80/96px, blue drop-shadow) | SUBSTITUTE → our assistant glyph/character |
| `/assets/avatars/elif-chatbot-avatar.webp` | mascot | elif chat | SUBSTITUTE |
| `/assets/avatars/animal-{bear,bunny,fox,giraffe,owl,panda}.webp` (128×128) | avatars | profile/account | SUBSTITUTE → our initials avatar (current) or our own set |
| `/assets/icons/greeting-evening.webp` (128×128) | greeting icon | h1 trailing icon 40→56px | RECREATE (time-of-day emoji/svg) |
| `/assets/headers/{billing,books,recent,saved,settings,workshops}-3d-v1.webp` (1672×941) | 3D section headers | page headers of those routes | SUBSTITUTE/omit — our pages have no 3D art; if wanted, commission own |
| `/assets/illustrations/create-lesson-plan-header.webp`, `create-worksheet-header.webp` | tool illustrations | creation-flow headers | SUBSTITUTE → existing EmptyVisual/ToolVisual |
| `/assets/illustrations/robot-working-blue.json` | Lottie animation | generating state | SUBSTITUTE → our LoadingVisual/animation |
| `/assets/teachpad-theme/teachpad_ai_tools_assets/pastel-icon-tiles/{book-open,search}-tile.svg` | icon tiles | ai-tools cards | RECREATE as inline SVG tiles (pastel wash + glyph) |
| `/assets/ai-tools/classroom-tools-header-illustration.webp` | header illustration | ai-tools page header | SUBSTITUTE |
| `/landing/board-logos/{cbse,jkbose}-logo.webp` | board logos | landing | n/a (Palestinian curriculum: MoEHE marks — handle separately) |
| `/icons/favicon-{16,32,48,64,96,128}.png`, `/icons/icon-{144,192,512}.png`, `/favicon.ico` (48×48 ico) | branding | PWA/favicon set | RECREATE with our brand |

## Local captured files (52) — measured dims

### Book covers — SUBSTITUTE (curriculum is ours)
| File | Dims | Role |
|---|---|---|
| 0a493726…, 3adaefcf…, 5b6d2156…, 7c2e8b2d… (jpg) | 294×417 | textbook covers (ratio 1:1.418 ≈ A-format) |
| 4e0cc6ef…, 4ebae7ce… (jpg 296×420/294×420) | — | covers |
| 5b8c3475…, 6d60161f…, a1d35ebc… (png 296×420) | — | covers (png variants) |
| 04cdb19a… (jpg 1260×1699) | — | large cover/scan |
| fbac78aa… (webp 1059×1486) | — | large cover |

Cover geometry in product (prior books audit, STRONG): 229×350 desktop, track gap 16px.

### Tool/feature illustrations — SUBSTITUTE
| File | Dims | Role |
|---|---|---|
| 2e568343…, 40b12698…, 8e992e8a…, 9b7897c6…, fe239237… (webp 384×288 ×5) | 384×288 | tool card / feature illustrations |
| 778a08af…, 9908ed4e… (webp 639×426) | — | feature art |
| cc9c5ce0…, eaee02d4… (webp 1536×1024) | — | hero/feature art |
| 1448×1086 fecf8423… (webp) | — | feature art |
| 673×1086 3e2d4c82… (webp) | — | tall illustration |

### Wide banners/3D headers — DO NOT COPY
| File | Dims | Role |
|---|---|---|
| 6cdbe8ff… (webp 3840×2160) | — | hero backdrop |
| d31ebbfc… (webp 4096×825) | — | ultra-wide banner |
| 7c5afb94…, 8a6e8d22… (webp 1672×941) | — | `*-3d-v1` headers |
| a25e7c7a… (webp 1920×387) | — | wide strip |

### Icons/marks/misc — RECREATE/SUBSTITUTE
| File | Dims | Role |
|---|---|---|
| 0853f654… (svg 48×48) | — | icon tile |
| e32d433c… (svg 78×78) | — | icon |
| f7050bd0… (svg 24×24) | — | icon |
| 23f14cb6… (svg 7776×24) | — | repeating strip svg |
| eff5d10c… (svg 11664×36) | — | repeating strip svg (marquee/divider) |
| 39da96fd…, a7c94e79…, fd6e4281… (png 24×24) | — | small icons |
| ae64411a… (png 16×16), 4ef69511… (png 32×32), 6cc25f6f… (png 48×48) | — | favicon set |
| 59a8e821… (png 96×96), 57af12ab… (png 128×128), 850e3bc9… (png 192×192), fc0b3dc0… (png 512×512) | — | PWA icons |
| c4b64bfa… (webp 128×128), d62facbf… (webp 256×256), e7f2c270… (webp 1024×1024), 54bd38e3… + 6b3cb263… (webp 1254×1254), 8b189e9c… (png 500×500) | — | mascots/avatars/art |
| d81e092f… (ico 48×48) | — | favicon |

## Rules

1. **Never ship TeachPad's binary imagery** (mascots, 3D renders, photos, covers, logo). Design language is reconstructed; artwork is not.
2. Reusable *techniques* (EXACT, from CSS): pastel wash tiles (36×40 r12 icon tiles), drop-shadow `rgba(37,99,235,.16) 0 12px 24px` on mascot, yellow glow `drop-shadow(0 7px 10px rgba(251,191,36,.24))` on greeting icon, Lottie for loading, SVG repeating strips for texture.
3. Dimensions above are safe targets when recreating equivalents (e.g., stat tile 36×40, mascot square 1024 master → 80/96px display).
4. Fonts: 7 woff2 in `_session/assets/fonts` — all belong to KaTeX math rendering; no UI webfont to license or copy.
