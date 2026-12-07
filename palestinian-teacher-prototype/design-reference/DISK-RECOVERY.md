# Disk recovery

- Before cleanup: 36 MiB free on the project volume.
- After cleanup: 45 MiB free, about 9 MiB reclaimed.
- Removed generated `dist/`, `node_modules/.vite/`, and `test-results/`. The directories contained no screenshots, textbook PDFs, or SQLite files. Dependencies remain installed.
- Preserved `data/teacher-platform.sqlite3` and `data/backups/teachers-2026-11-26T10-33-09-399Z.sqlite3`.
- `curriculum-data` points to the 5.7 GiB `curriculum-data-v2` catalog. `curriculum-storage` was 9.0 GiB and `public/curriculum` was empty. No curriculum directories were altered during cleanup.
- npm cache verification and Docker usage inspection could not write to the npm cache or connect to the Docker socket, respectively. The Playwright browser cache was 16 KiB. No user caches were removed.
- The containing Git repository considers this prototype untracked. The requested Git diff is in `pre-recovery-working-copy.patch`, which contains changes to a tracked sibling file only. The 59 untracked prototype source paths are listed in `pre-recovery-untracked-source.txt`.

- A later cleanup removed 34 MiB of regenerable Node compile cache from the temporary directory, bringing free space back to 67 MiB immediately after that cleanup.
