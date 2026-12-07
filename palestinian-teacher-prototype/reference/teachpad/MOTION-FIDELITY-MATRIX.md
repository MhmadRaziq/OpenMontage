# Motion fidelity matrix

Sources: reconstruction-tokens.json motion; live/dashboard/animations.json + stylesheets/039.css and rail rules. Captured motion does not license animations on other components.

| Component | Trigger | Property / from→to | Duration | Delay/stagger | Easing | Reduced motion | Scope/confidence |
|---|---|---|---|---|---|---|---|
| rail | expand | width72→280, padding | .56s | 0 | cubic-bezier(.22,1,.36,1) | disabled | shell EXACT CSS |
| labels | expand/focus | max-width0→190; opacity0→1; translate-8→0 LTR | .38s/.26s |28–80ms observed | rail ease | disabled | shell; RTL sign INFERRED |
| cards | hover | translateY0→-6 (-4 small), shadow | .2s |0 | cubic-bezier(.16,1,.3,1) | disabled | premium-hover selectors only |
| greeting | entry | reveal |700ms | see live WAAPI | linear observed | disabled | dashboard PAGE SPECIFIC |
| ask aura | loop | layered decoration |4400ms | -11000ms layers | see animations.json | disabled | dashboard PAGE SPECIFIC |
| theme thumb | toggle | translate0→26 LTR; -26 RTL |.3s |0 | rail ease | disabled in production | original EXACT / RTL adaptation |
| reveal-card | entry | page-specific reveal |.65s token |UNKNOWN per screen | premium token | disabled | application to each page UNKNOWN |
| generic micro/fast/panel | component-dependent | UNKNOWN per component |.2/.26/.38s |UNKNOWN | tokens only | stylesheet rules | no global blanket application |

Geometry helpers record computed transitions/animations before screenshots. Screenshots disable animations for repeatability; they do NOT certify actual timings, stagger or paths. Future motion acceptance must sample normal-motion and reduced-motion states separately. No extra motion was added.
