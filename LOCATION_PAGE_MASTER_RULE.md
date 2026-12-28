# Location pages — technical reference only

Marketing policy: MAX-AI-OS `projects/amaximum-construction/rules/GOLDEN-MASTER-RULE.md` and `seo-construction.md`. Use project-context for this website. Original text: Git history before migration.

## 5) Enforcement in this repo

- Technical checklist validator:
  - `validate_location_page_rules.py`
- Service update scripts currently used:
  - `update_handyman_locations.py`
  - `update_deck_locations.py`

## 6) Run command (example)

```powershell
c:/Users/maxim/Desktop/amax-Construction-site/.venv/Scripts/python.exe .\validate_location_page_rules.py deck-contractor-in-thornhill/index.html
```

A page is acceptable only if summary is PASS.

### Уже выполнено (git history)
- Handyman locations — 20-keyword clusters + title-h1 (888258c0, 58c2d1f6)
- Deck locations — keyword clusters + title-h1 (b3304c51)
- Fence locations — master rules, КРОМЕ Richmond Hill (5ebdb6a6)
- Plumbing locations — rollout (632c389d)
