# Arabic font assets

The owner-supplied BeIN Normal TTF already lives at `src/assets/fonts/bein-normal.ttf`. The local `@font-face` and the shared `--font-arabic` stack are in `src/design-tokens.css`. Vite includes the asset in the build with a fingerprinted filename.

For a future approved webfont release, place the supplied file beside the existing TTF and update the face declaration with its actual format and weight. Confirm web distribution rights before public deployment.
