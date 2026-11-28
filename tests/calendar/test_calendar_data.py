import json
import re
from pathlib import Path
from urllib.parse import urlparse

import pytest

ROOT = Path(__file__).resolve().parents[2]
PARSED = sorted((ROOT / "docs/calendar/parsed").glob("*.json"))
ISO = re.compile(r"^\d{4}-\d{2}-\d{2}$")


def is_https(url: str) -> bool:
    parsed = urlparse(url)
    return parsed.scheme == "https" and bool(parsed.netloc)


@pytest.mark.parametrize("path", PARSED, ids=lambda p: p.stem)
def test_parsed_calendar_is_well_formed(path: Path) -> None:
    doc = json.loads(path.read_text(encoding="utf-8"))
    events = doc["events"]
    by_id = {e["id"]: e for e in events}
    assert len(by_id) == len(events), "event ids must be unique"

    for e in events:
        assert ISO.match(e["start"]) and ISO.match(e["end"]), e["id"]
        assert e["start"] <= e["end"], e["id"]
        assert all(ISO.match(d) for d in e.get("dates", [])), e["id"]
        assert e["title"] and e["titleDisplay"], e["id"]
        assert all(is_https(u) for u in e["link"]), e["id"]
        if e.get("auto"):
            assert e["title"] == by_id[e["_src"]]["title"].replace("開始", "結束"), e["id"]

    meta = doc["meta"]
    assert meta["eventCount"] == len(events)
    assert meta["autoCount"] == sum(1 for e in events if e.get("auto"))
    assert meta["exceptionCount"] == sum(1 for e in events if e.get("exceptions"))


@pytest.mark.parametrize("year", [113, 114, 115])
def test_site_copy_matches_the_parsed_source(year: int) -> None:
    source = ROOT / f"docs/calendar/parsed/{year}.json"
    copy = ROOT / f"src/data/calendar-{year}.json"
    assert copy.read_bytes() == source.read_bytes()
