# Final disk recovery

The project volume started with 47 MiB free. Generated output cleared from the project was `dist/` (812 KiB), `node_modules/.vite/` (8.8 MiB), and `test-results/` (4 KiB). This brought free space to 58 MiB.

A scoped cleanup then removed three regenerable linker-cache directories from the user’s `CoreSimulator/Caches/dyld/24A348/` cache.

| Cache | Allocated size |
| --- | ---: |
| iOS 18.0 | 3.4 GiB |
| iOS 17.2 | 2.6 GiB |
| iOS 16.4 | 1.2 GiB |

After cleanup, `df -h` reported **7.3 GiB free** on the project volume. The simulator runtimes themselves, source, installed project dependencies, settings, SQLite files, curriculum, textbooks, illustrations, and audit evidence were preserved.
