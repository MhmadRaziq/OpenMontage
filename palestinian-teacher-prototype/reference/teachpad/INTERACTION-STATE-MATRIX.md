# Interaction and responsive state matrix

Reference = kit sections 5–9, page-specific live DOM/CSS and older screen map. Production = main.tsx, Shell.tsx, Editor.tsx, BooksLibrary.tsx, AuthGate.tsx. A state with UNKNOWN reference remains testable for production usability but cannot receive a fidelity PASS.

| Surface | Reachable states | Reference evidence | QA / gap |
|---|---|---|---|
| Shell | rail peek/expanded, hover/focus, selected; desktop rail/mobile nav; theme; profile menu | dashboard DOM + stylesheets | use hover, keyboard focus and actual controls; active background UNKNOWN |
| Dashboard | default, ask empty/typed, recent populated/empty, shortcuts customization, scroll top/middle | DASHBOARD spec; runtime at1440 | default 16-project harness; others require fixtures/click state; never submit assistant |
| Books/detail | scope dropdown, search empty/results/no results, unit accordion, lesson menu, unavailable book | older Books audit | UNKNOWN exact current responsive geometry |
| Wizard | selector partial/complete, config, disabled/enabled, pending, error | older screenshots; production config | generation requests blocked; loading/error via synthetic route fixtures only |
| Editor | student/answer/rubric tabs, question edit, preview, save, undo, dialogs | older editor captures, print WACZ | use isolated artifacts; no live writes |
| Recent/saved | empty/populated/search/filter/actions | screen map + older screenshots | timestamps frozen, datasets isolated |
| Settings/auth | profile edit, scopes, save/error, logout; login/onboarding progress | login live; onboarding older | no OAuth credentials entered; other states UNKNOWN |
| Modals/forms | open/closed, focus-visible, selected, disabled; keyboard dismiss/focus return | page-specific DOM/CSS only | do not infer every control from rail tokens |
| Content stress | short/long Arabic, RTL Latin islands | RTL reconstruction, production wrapping | INFERRED adaptation; no TeachPad Arabic shell reference |

## Responsive rules and gaps

Shell desktop begins at1024 in the reconstructed CSS; header64, rail72, expanded280. Mobile bottom navigation reserves safe area. Dashboard greeting changes at640, quick access visible at1024; stat grid4→2. Source kit supports Tailwind lg/sm and dashboard mobile grid rules; no current mobile runtime capture. Other baseline rules at720/900 are production choices; mark INFERRED until proven by stronger reference. Books/wizard/editor breakpoints UNKNOWN pending page audit.

Per-screen checklist must record fixed/fluid/stack/wrap/hide/scroll/full-width/spacing/type changes. At390/412 explicitly inspect clipped text, touch reachability, safe areas, fixed-control occlusion, modal/drawer fit, forms, focus order, long titles and RTL. Automatic overflow checks alone do not prove these. No zoom/scale layout workaround. The harness does not simulate a virtual keyboard; keyboard-open geometry UNKNOWN.
