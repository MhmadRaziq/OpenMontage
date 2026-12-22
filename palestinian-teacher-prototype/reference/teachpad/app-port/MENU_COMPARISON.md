# Menu comparison and correction

The supplied side-by-side screenshots show an expanded original menu without a bordered panel. Its icon column stays at the outer page edge and the content reserves the expanded menu width. The Arabic port had incorrectly added `rail-surface`, centered the icons within the expanded width, and retained the collapsed content inset, covering the cards.

Corrections are in `src/features/extracted-app/Shell.tsx` only:

- Removed the inferred rail-surface background/border.
- Bound the original `--app-rail-w` content contract to peek (72px) and expanded (280px) states.
- Preserved the source's 60px inner icon column (72px minus two 6px gutters), so icons do not move when labels appear.
- The captured content padding formula now reserves 96px collapsed or 304px expanded on the RTL inline-start edge.
- Original label classes, stagger, width transitions and easing remain unchanged.
- Mouse leave preserves keyboard focus; focus leave preserves pointer hover.

Verified at 1024 and 1440 in light and dark: transparent rail, zero border, unchanged icon x-coordinate, 304px expanded content inset, no card/menu overlap, no horizontal overflow, and collapse back to 72px. Screenshots: `menu-expanded-{width}-{theme}.png`.

The menu stays on the right for Arabic. Product-only menu differences (no paid workshops, Palestinian books, account/plan wording) are retained. Landing files remain unchanged.

## Follow-up: other outlets and assistant

The first menu regression covered the captured dashboard only. The later screenshots exposed that the legacy outlet reset (`main.workspace` padding zero) removed menu clearance on books, recent resources, saved resources and account settings. These outlets now receive the same source rail inset as dashboard/tools, at the shared workspace boundary, without changing their contents or the original CSS.

The assistant capture had physical fixed-right history anchors, a stale measured composer width of 831px and a permanently open `data-rail` value. RTL moved its grid while the fixed history stayed on the right, covering the chat. The adapter now lets the existing grid position the mirrored history and toolbar. The composer uses the existing flex column instead of the captured pinned-width measurement. The history state updates the original grid's `data-rail` attribute. Desktop height subtracts the actual 60px app toolbar; mobile height reserves bottom navigation. Original source declarations, assets and animations remain untouched.

Regression checks cover books, resources, saved, account and assistant at 390, 412, 768, 1024 and 1440 in both themes, collapsed/expanded desktop menu, composer bounds, history visibility and horizontal overflow. A separate test exercises the production BooksLibrary rather than the demo shelf using the canonical Grade 8 Science catalog response with mocked network traffic. Eleven active browser tests pass (ten together plus the added production-library test); typecheck and lint pass. Evidence: `outlet-{view}-{width}-{theme}.png` and `books-library-{width}-{theme}.png`. This proves layout clearance, not full source pixel parity for uncaptured pages. Landing SHA locks still pass. Real provider calls: zero.
