"""Build data/games.json for the site from the games list spreadsheet.

Usage: python3 scripts/build_data.py "Arcade games list - v3.xlsx"

The spreadsheet is not kept in this repository. Each game becomes a short
array so the file stays small; the field order is listed under "fields".
"""
import json
import re
import sys
from datetime import date
from pathlib import Path

import openpyxl

# The control panel has joysticks, buttons and light guns only, so games
# that need other controls are marked "maybe".
PANEL_CONTROLS = {"light gun"}


def year_of(value):
    """Return (year, approximate) from strings like '1988', '1988?' or '199?'."""
    if value is None:
        return None, False
    text = str(value).strip()
    m = re.match(r"^(\d{4})$", text)
    if m:
        return int(m.group(1)), False
    # '198?' is kept as 1980 (approximate); '19??' is too vague to use.
    m = re.match(r"^(\d{3})\?$", text)
    if m:
        return int(m.group(1) + "0"), True
    return None, False


def likely(row):
    """Return ('yes'|'no'|'maybe', reason)."""
    # A real test on the cabinet beats anything worked out from the files.
    tested = (row.get("Test result") or "").strip().lower()
    if tested:
        if tested not in ("yes", "maybe", "no"):
            raise ValueError(f"Unknown test result {tested!r} for {row['Game']}")
        return tested, row.get("Test notes") or "Tested on the cabinet"
    notes = row["Notes"] or ""
    found = row["ROM file found"]
    if found == "No":
        return "no", "No game file found on the cabinet, so it will not launch"
    if "will not launch" in notes:
        reason = [part for part in notes.split("; ") if "will not launch" in part][0]
        reason = reason.replace(" (system map issue 3)", "")
        return "no", reason
    reasons = []
    if found and found.startswith("Not checked"):
        reasons.append("PC game, not checked")
    if "Not in MAME 0.254's list" in notes:
        reasons.append("Not in MAME's list, so controls are unknown")
    special = row["Special controls"]
    if special:
        extra = [c.strip() for c in special.split(",") if c.strip() not in PANEL_CONTROLS]
        if extra:
            reasons.append("Needs " + ", ".join(extra) + ", which the panel does not have")
    guessed = row["Guessed values"]
    if guessed and not guessed.startswith("players"):
        reasons.append("Guessed: " + guessed)
    if reasons:
        return "maybe", "; ".join(reasons)
    return "yes", ""


def main(path):
    wb = openpyxl.load_workbook(path, read_only=True)
    rows = list(wb["Games"].iter_rows(values_only=True))
    header = rows[0]
    wheel_order = [
        r[1] for r in wb["By wheel"].iter_rows(min_row=2, values_only=True)
        if isinstance(r[0], int)
    ]
    lookups = {"wheels": list(wheel_order), "systems": [], "emulators": [], "genres": []}

    def index(kind, value):
        if value is None:
            return -1
        table = lookups[kind]
        if value not in table:
            table.append(value)
        return table.index(value)

    games = []
    for values in rows[1:]:
        row = dict(zip(header, values))
        year, approx = year_of(row["Year"])
        status, reason = likely(row)
        gun = row["Light gun"]
        players = row["Max players"]
        if players == 0:
            players = None
        players_guessed = bool(row["Guessed values"] and row["Guessed values"].startswith("players"))
        rom = row["ROM file"] or ""
        games.append([
            row["Game"],                                    # 0 name
            row["Version / region (arcade)"] or "",         # 1 version
            1 if row["Clone of (arcade)"] else 0,           # 2 clone
            index("wheels", row["HyperSpin wheel"]),        # 3 wheel
            index("systems", row["System"]),                # 4 system
            index("emulators", row["Emulator"]),            # 5 emulator
            {"Yes": 1, "Probably": 2}.get(gun, 0),          # 6 light gun
            players,                                        # 7 max players
            1 if players_guessed else 0,                    # 8 players guessed
            row["Rating (0-100)"],                          # 9 rating
            row["Rating source"] or "",                     # 10 rating source
            year,                                           # 11 year
            1 if approx else 0,                             # 12 year approximate
            row["Manufacturer"] or "",                      # 13 manufacturer
            index("genres", row["Genre"]),                  # 14 genre
            {"yes": 0, "maybe": 1, "no": 2}[status],        # 15 likely to work
            reason,                                         # 16 why
            Path(rom).stem if rom else "",                  # 17 id (stable key for favourites)
            row["Special controls"] or "",                  # 18 special controls
            "Supports multitap" in (row["Notes"] or ""),     # 19 multitap
        ])

    out = {
        "built": date.today().isoformat(),
        "fields": ["name", "version", "clone", "wheel", "system", "emulator", "gun",
                   "players", "playersGuessed", "rating", "ratingSource", "year",
                   "yearApprox", "manufacturer", "genre", "likely", "why", "id",
                   "special", "multitap"],
        **lookups,
        "games": games,
    }
    target = Path(__file__).resolve().parent.parent / "data" / "games.json"
    target.write_text(json.dumps(out, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    counts = {k: sum(1 for g in games if g[15] == v) for k, v in (("yes", 0), ("maybe", 1), ("no", 2))}
    print(f"{len(games)} games -> {target} ({target.stat().st_size // 1024} KB); {counts}")


if __name__ == "__main__":
    main(sys.argv[1])
