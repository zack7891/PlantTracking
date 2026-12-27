# PlantTracking

Record what you planted, when, and how many acres. There are two versions, and both read and write the same `plants.csv` format.

**[Open the web version](https://zack7891.github.io/demos/planttracking/)**

## Web version (TypeScript)

Adds editing, deleting with undo, totals by crop and month, a year filter, and CSV import and export. Records are saved only in your browser. It has no runtime libraries.

- `web/src/plants.ts`: checking, totals and CSV rules
- `web/src/app.ts`: the page
- `web/tests/`: tests for the rules

```
cd web
npm ci
npm run check   # type check
npm test
npm run build   # writes web/dist
python3 -m http.server
```

Then open http://localhost:8000. GitHub Actions runs the type check, tests and build on every push. The portfolio site rebuilds its copy once a day.

## Desktop version (Python)

A small tkinter app in `main.py`. Plants are stored in `plants.csv` next to it.

### Run it

Requirements: Python 3 with tkinter (on Debian/Ubuntu: `sudo apt-get install python3-tk`). No third-party packages are needed.

```
python3 main.py
```

On first run the app creates `plants.csv` with a header row. The picture of a sprout is optional: if `Sprout-595b40b65ba036ed117d3411.png` is not in the same folder, the window still opens without it.

Headless check (no display, used to verify the window opens without a traceback):

```
xvfb-run -a /usr/bin/python3.12 -I main.py
```

This was run with Python 3.12 (`python3-tk` installed) under Xvfb, using a copy of `main.py` in a scratch folder and a different working directory.
