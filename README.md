# PlantTracking

A small tkinter desktop app for recording what you planted. Plants are stored in `plants.csv` next to `main.py`.

## Run it

Requirements: Python 3 with tkinter (on Debian/Ubuntu: `sudo apt-get install python3-tk`). No third-party packages are needed.

```
cd PlantTracking
python3 main.py
```

On first run the app creates `plants.csv` with a header row. The picture of a sprout is optional: if `Sprout-595b40b65ba036ed117d3411.png` is not in the same folder, the window still opens without it.

Headless check (no display, used to verify the window opens without a traceback):

```
xvfb-run -a /usr/bin/python3.12 -I main.py
```

This was run with Python 3.12 (`python3-tk` installed) under Xvfb, using a copy of `main.py` in a scratch folder and a different working directory.
