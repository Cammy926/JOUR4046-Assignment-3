# JOUR4046 Assignment 3

**The Shape of Happiness** is an interactive data story based on the World Happiness Report 2026.

## Open the website

Download or clone this repository. Open `index.html` in your browser. Keep `index.html`, `story.css`, `story.js`, and the `assets` folder together so the charts and images can load.

The website and its interactive charts work offline. Opening a link in the References section requires an internet connection.

## Optional. Run the website on localhost

If you have Python 3, open a terminal in the `JOUR4046-Assignment-3` folder and run the command for your computer.

**macOS or Linux**

```sh
python3 -m http.server 8765 --bind 127.0.0.1
```

**Windows**

```powershell
py -m http.server 8765 --bind 127.0.0.1
```

If Windows does not recognise `py`, try the same command with `python`. Open [http://127.0.0.1:8765/](http://127.0.0.1:8765/) in your browser. Keep the terminal open while you use the site and press **Ctrl+C** to stop the server.

## Files in the folder

- `index.html` contains the page and written story.
- `story.css` controls the layout and appearance.
- `story.js` powers the interactive charts and figure viewer.
- `assets/` contains the chart data and original figure images.
