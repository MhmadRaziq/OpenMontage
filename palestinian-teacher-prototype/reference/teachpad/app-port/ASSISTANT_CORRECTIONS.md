# Assistant screen follow-up

The previous layout checks caught overlap but missed control geometry and interaction defects. This pass targets the supplied assistant screenshot; landing files and original source CSS are untouched.

- Original downloaded `/elif` composer measures 88px tall at 1440×1000; its textarea is 48px with a transparent background and zero border/radius. Legacy global textarea rules imposed an 88px minimum on the input itself, growing the composer to 128px. The scoped adapter now excludes that legacy minimum, border, radius and dark-mode input background.
- The generic curriculum footer followed a viewport-sized assistant, adding page scroll and allowing the app toolbar to disappear. The assistant no longer receives that unrelated footer; its own thread scrolls inside the existing captured layout.
- The dashboard desktop toolbar was also being injected above the assistant toolbar, unlike the downloaded `/elif` capture. The assistant now uses the original viewport-height shell and only its own desktop toolbar, removing duplicate theme/books controls.
- The back-home anchor previously shared new-chat's handler. It now uses the real application navigation callback. Books uses the same callback instead of reloading the app. New-chat still clears the local preview.
- The mobile conversations button previously updated desktop history state without opening a visible mobile drawer. It now opens the original styled history surface with source scrim/drawer sizing, a dismiss control and Escape handling. Resizing across the desktop breakpoint dismisses it.
- Desktop rail text now follows the current destination instead of retaining the source capture's active Home text.
- Upload, recording and voice remain disabled and labelled unavailable in Arabic. Submission shows the existing preview limitation inside the captured supporting paragraph, without appending content below the viewport. No assistant backend or provider feature was added.

Browser coverage: 390, 412, 768, 1024 and 1440, light and dark; textarea/composer height; document scroll height; history open/close; back navigation; new-chat reset; unavailable voice/upload; selected navigation. Screenshots: `assistant-corrected-{width}-{theme}.png`.
