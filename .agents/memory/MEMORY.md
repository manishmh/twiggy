---
description: Dummy folder is read-only and gitignored
---

- `dummy/` is a READ-ONLY reference copy of the Kensho project. Never edit, move, or delete anything inside it. Read from it when porting UI, but implement in our own code.
- Never commit `dummy/`: it must stay in `.gitignore` (as `dummy/`). Verify with `git status` before every commit/push that no dummy path is staged or tracked.

- UI rule: every clickable element shows a pointer cursor. New Tailwind markup gets `cursor-pointer` on every button (use `disabled:cursor-not-allowed` for disabled states); legacy hand-written CSS gets `cursor: pointer` in the button's rule. Links (`<a href>`) already get it natively. Check this on every UI change, especially multi-step wizards where new buttons appear per step.