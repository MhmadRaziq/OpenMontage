# TEACHPAD RTL RECONSTRUCTION

TeachPad's captured product shell is **LTR English** (`metadata.json` for all 5 live pages: `dir: "ltr"` — EXACT). Its **document/print surface** renders RTL content (Urdu worksheet evidence). This doc maps each TeachPad pattern to our Arabic RTL shell without mechanical mirroring.

Cross-source: `teachpad-analysis-final/RTL-LANGUAGE.md` (prior research — Urdu/Arabic acceptance checks), WACZ `/print` capture, live captures, prior screenshot `teachpad-analysis/screenshots/09-worksheet-output-urdu-rtl.png`.

Confidence labels: `EXACT` / `STRONG` / `INFERRED` / `UNKNOWN`.

## Master principle

Rebuild geometry with **logical properties** (`inset-inline-start`, `margin-inline-start`, `border-inline-start`, `padding-inline`) so the TeachPad shell mirrors itself under `dir="rtl"`, then apply the per-pattern exceptions below. Prior RTL-LANGUAGE.md acceptance column + our existing RTL workspace agree (STRONG).

## Pattern table

| # | Pattern | TeachPad original (evidence) | Arabic RTL equivalent | Mirrors? | Confidence |
|---|---|---|---|---|---|
| 1 | Navigation side | Rail fixed `left-3` (physical left), 72px peek | Rail anchors **inline-start = right side**; content padding `calc(rail + 2×12px)` on inline-start | Yes | EXACT (original) / STRONG (equivalent) |
| 2 | Rail label float | `.rail-label-floating{left:56px}` — label to the **right** of icon | Label to the **left** of icon → use `inset-inline-start:56px` equivalent; do not hardcode `left` | Yes, via logical props | EXACT (orig) / INFERRED (impl) |
| 3 | Nav label reveal | `translate(-8px)` → 0 slide-in | Slide from the opposite side: translate(+8px)→0 (logical sign flip) | Yes | INFERRED |
| 4 | Active nav marker | Unknown bg; icon glow `drop-shadow(0 0 5px #1677ff38)` (directionless) | Keep glow directionless; add 3px **inset-inline-start** marker if we keep our existing selected-state pattern | Partially (our addition) | STRONG (glow) / INFERRED (marker) |
| 5 | Text alignment | Centered greeting; `text-align:start` elsewhere | Same: greeting centered, lists/cards `start` (right) | Yes | EXACT (orig) / STRONG (equiv) |
| 6 | Arrow direction | Lucide arrows point right (forward) | Forward = **left** for "next/more" affordances; back = right. Flip arrow glyphs in CTA/link rows | Yes | STRONG |
| 7 | Step progression | Wizards progress left→right (prior flow screenshots) | Progress right→left; stepper numbers/dots order reversed; "Next" button on the inline-end side (left) | Yes | STRONG |
| 8 | Theme toggle | Track 58×44, thumb left→right on dark (`translate(26px)`) | Thumb travel mirrors: right→left; sun/moon positions swap (`inset-inline` instead of `left/right`) | Yes | EXACT (orig) / STRONG (equiv) |
| 9 | Mixed Arabic/Latin | Urdu doc: math, set notation, "CBSE", "PDF" stay LTR inside RTL text | Keep Latin runs (`دالة PDF`, math, class codes like "Class 11") as LTR islands with `unicode-bidi: isolate`; Western digits retained (our current convention) | Isolated, not mirrored | STRONG |
| 10 | Document numbering | Urdu worksheet: question numbers at the **right** of stems; section mark on opposite edge | Ours already RTL per `assessment.css` conventions — do not import TeachPad print geometry | No (ours wins) | STRONG |
| 11 | Print/A4 sheet | TeachPad `/print` is LTR for English docs; Urdu doc renders RTL article in LTR root | Our print documents are RTL-first (existing behavior) — keep; TeachPad adds nothing to copy here | No | EXACT (orig) / STRONG (ours) |
| 12 | Plan/quota banner | `Free plan — 1/3 generations this month` + Upgrade at inline-end | Same bar: text start-aligned (right), action at inline-end (left); digits "٣/١" vs "1/3" → keep Western digits per convention | Yes | STRONG |
| 13 | Stat cards | icon tile + title + "N Total Created" | Same geometry; "N" Western digit; label Arabic | Yes | STRONG |
| 14 | Ask bar / composer | Pill input, actions trailing inline-end; aura symmetric | Identical; placeholder `اسأل…`; mic/handsfree buttons keep order | Yes | STRONG |
| 15 | Hover lift / premium motion | `translateY(-6px)` — vertical, direction-agnostic | Unchanged | Directionless | EXACT |
| 16 | Scrim/drawer | `--elif-drawer-shadow: -16px 0 48px …` (physical −x) | Flip sign via logical shadow or right-panel variant; drawer slides from inline-end | Yes | INFERRED |
| 17 | Logo lockup | Latin wordmark | Arabic wordmark منصة المعلم — keep RTL reading internally; do not mirror artwork | No | STRONG |
| 18 | Media (3D headers, mascot, covers) | Directional art (books stack left-leaning etc.) | Do **not** mirror raster art; choose art that reads neutral, or commission RTL-composed art | No | STRONG |
| 19 | Mobile bottom nav | Home, Workshops, Elif, AI Tools, More (order LTR) | Same order rendered RTL (first item appears at right) | Yes | STRONG |
| 20 | FAB placement | `fixed bottom-28 right-*` (bottom-right) | Inline-end = **left** in RTL | Yes | STRONG |

## What must NOT mirror

1. **Raster artwork** (mascots, 3D headers, covers, logo) — replace, don't flip (EXACT rule).
2. **Print documents / assessment.css conventions** — our RTL doc rules already exist; TeachPad's LTR print layout is not a source (STRONG).
3. **Numeric digits** — keep Western digits 1/3, "Class 11" style codes; TeachPad Urdu evidence shows Western digits inside RTL runs (STRONG).
4. **Math/Latin runs** — isolate, never reorder glyphs (STRONG).
5. **Vertical motion** — lift/reveal animations are direction-neutral (EXACT).

## Implementation checklist (for the later rebuild task)

- [ ] All shell geometry via logical properties; grep-verify zero physical `left/right` in new shell CSS.
- [ ] Rail: `inset-inline-start:12px; top:50%; translateY(-50%)`; label `inset-inline-start:56px` equivalent.
- [ ] Arrows in CTAs/list rows flip (`scaleX(-1)` on glyph or RTL icon variant).
- [ ] Stepper/order-sensitive flexes use `direction`-safe ordering (DOM order = visual RTL order).
- [ ] Latin islands wrapped `dir="ltr"` + `unicode-bidi:isolate` where mixed runs occur.
- [ ] Keyboard focus order follows visual RTL order (Tab = right→left through rail).
- [ ] Verify with `dir` check + pageerror sweep at 1600/1440/1280/1100 as in previous passes.

## Open questions (UNKNOWN)

- TeachPad has no Arabic/RTL shell capture; all RTL equivalents above are our design decisions informed by its LTR geometry — not TeachPad behavior.
- Whether TeachPad's dark mode affects RTL shadows/glows (no dark capture).
- Urdu PDF export fidelity (prior research: NOT VERIFIED — no retained Urdu PDF specimen).
