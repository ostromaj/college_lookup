# AP + IB College Credit Lookup

A static site (GitHub Pages) that shows how AP and IB exam scores turn into college credit at specific colleges. Every rule is copied from the college's own official page, with the source link and the date it was checked.

## Pages
- **Look up**: one college's full AP or IB chart, its policies, and IB Diploma rules
- **Compare colleges**: one exam and score across every college
- **My scores**: add your exams and see estimated credits per college (saved in your browser)
- **How it works**: plain-language explainer for students and parents
- **Sources**: every official source link

## Data format
Each college is one file in `data/colleges/<id>.json`, listed in `data/colleges/index.json`.

```json
"ap": { "Biology": [["3", 4, "BIOL 101"], ["4-5", 8, "BIOL 201 + 202"]] },
"ib": { "Biology": { "HL": [["5-7", 8, "..."]], "SL": [] } }
```

- Each row: `[score range, credits, what you get]`. Credits can be a number, `null` (not stated), or a range string like `"3-4"`.
- `[]` means the college explicitly gives **no credit**. A missing exam or level means **not listed**.
- IB world languages: `"Spanish (any)"` covers Spanish A, B and ab initio. `"Language B (any)"` and `"Language ab initio (any)"` cover every language.
- SL rows whose text mentions "Diploma" count only when the student has the IB Diploma.
- `groups`: `md`, `rhs`, `njny`, `national` (used for filters).

## Updating a college
1. Open the official source link in the college's file.
2. Edit the rows, update `checked` and `coverage`.
3. Commit. GitHub Pages redeploys automatically.

Colleges update charts every year (often over the summer), so recheck each fall.

## All colleges directory
`data/directory.json` lists ~300 colleges with links to each one's own official AP/IB credit page (links checked 2026-12-23). `"caution": true` marks pages that may be older or cover only part of the school. Colleges with a full chart in `data/colleges/` are matched by name and marked "Full chart".
