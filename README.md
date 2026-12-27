# Arcade cabinet games

A phone-friendly list of every game on the arcade cabinet, with search, filters
and favourites. Served by GitHub Pages at https://arcade.paulwatkins.co.uk.

- `index.html`, `style.css`, `app.js`: the page. No build step or libraries.
- `data/games.json`: the games, built from the games list spreadsheet.
- `scripts/build_data.py`: rebuilds `data/games.json` from the spreadsheet:

  ```
  pip install openpyxl
  python3 scripts/build_data.py "Arcade games list - v3.xlsx"
  ```

Favourites are kept in each visitor's browser (localStorage), so they stay on
that device only. Visitors can send their list to arcade@paulwatkins.co.uk
with the "Email my favourites to Paul" button (a mailto: link) or copy it.

"Likely to work" is worked out in `build_data.py`:

- **No**: the game file is missing, or the menu points at an emulator that is not set up.
- **Maybe**: the game needs controls the panel lacks (trackball, spinner, paddle,
  pedal, wheel, analogue stick), MAME does not know the set, it is an unchecked
  PC game, or the light gun flag is a guess.
- **Yes**: everything else.

A game that has been tried on the cabinet has its real result in the
spreadsheet's "Test result" (Yes, Maybe or No) and "Test notes" columns, which
override all of the above. Change those columns, then rebuild; don't edit
`games.json` by hand.
