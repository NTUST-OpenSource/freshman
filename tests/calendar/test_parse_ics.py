import json
import sys
from datetime import date
from pathlib import Path

import pytest

import parse_ics as m

ICS = """BEGIN:VCALENDAR
X-WR-CALNAME:115學年度行事曆
X-CALSTART;VALUE=DATE:20260801
X-CALEND;VALUE=DATE:20270801
BEGIN:VEVENT
UID:u1
DTSTART;VALUE=DATE:20260814
DTEND;VALUE=DATE:20260815
SUMMARY:1.新生選課開始 (至8月24日截止) 2.抵免申請開始 (至9月9日截止)
END:VEVENT
BEGIN:VEVENT
UID:u2
DTSTART;VALUE=DATE:20260901
DTEND;VALUE=DATE:20260903
SUMMARY:開學
DESCRIPTION:第一天\\, 上課
END:VEVENT
BEGIN:VEVENT
UID:u3
DTSTART:20260910T090000
DTEND:20260910T100000
SUMMARY:第 1 次校務會議
END:VEVENT
BEGIN:VEVENT
UID:u4
DTSTART;VALUE=DATE:20261010
SUMMARY:國慶日（放假一日）
END:VEVENT
BEGIN:VEVENT
UID:u5
DTSTART;VALUE=DATE:20261025
DTEND;VALUE=DATE:20261020
SUMMARY:臺灣光復暨金門古寧頭大捷紀念日（放假一日）
END:VEVENT
BEGIN:VEVENT
UID:u6
SUMMARY:no start
END:VEVENT
END:VCALENDAR
"""


@pytest.fixture
def ics(tmp_path: Path) -> Path:
    path = tmp_path / "115th.ics"
    path.write_text(ICS.replace("\n", "\r\n"), encoding="utf-8")
    return path


def run_main(monkeypatch: pytest.MonkeyPatch, *args: str) -> int:
    monkeypatch.setattr(sys, "argv", ["parse_ics.py", *args])
    return m.main()


def test_unfold_joins_continuation_lines() -> None:
    assert m.unfold("SUMMARY:ab\r\n c\n\td") == "SUMMARY:abcd"


def test_unescape_handles_ics_escapes() -> None:
    assert m.unescape(" a\\nb\\Nc\\,d\\;e\\\\f ") == "a\nb\nc,d;e\\f"


def test_parse_date_ignores_the_time_part() -> None:
    assert m.parse_date("20260910T090000") == date(2026, 9, 10)


def test_parse_props_keeps_the_first_value_and_drops_params() -> None:
    assert m.parse_props("DTSTART;VALUE=DATE:20260101\nnoise\nDTSTART:20270101\nsummary:x") == {
        "DTSTART": "20260101",
        "SUMMARY": "x",
    }


@pytest.mark.parametrize(
    ("title", "parts"),
    [
        ("1.甲 2.乙", ["1.甲", "2.乙"]),
        ("1．甲 2．乙", ["1．甲", "2．乙"]),
        ("1.只有一項", ["1.只有一項"]),
        ("甲。乙。", ["甲", "乙"]),
    ],
)
def test_split_title(title: str, parts: list[str]) -> None:
    assert m.split_title(title) == parts


def test_normalize_width() -> None:
    assert m.normalize_width("ＡＢ１２(x),") == "AB12（x），"


@pytest.mark.parametrize(
    ("raw", "title"),
    [
        ("2. 選課開始 (至8月24日截止)。", "選課開始"),
        ("第1學期", "第 1 學期"),
        ("期末考 (至6月11日止)", "期末考"),
        ("活動  名稱 (線上)", "活動 名稱（線上）"),
    ],
)
def test_normalize_title(raw: str, title: str) -> None:
    assert m.normalize_title(raw) == title


def test_extract_dates() -> None:
    anchor = date(2026, 12, 20)
    assert m.extract_dates("至116年2月19日止", anchor) == ["2027-02-19"]
    assert m.extract_dates("1月5日與1月5日", anchor) == ["2027-01-05"]
    assert m.extract_dates("12月1日", anchor) == ["2026-12-01"]
    assert m.extract_dates("2月30日", anchor) == []
    assert m.extract_dates("120年2月30日", anchor) == []


def test_extract_dates_breaks_ties_toward_the_future() -> None:
    assert m.extract_dates("7月2日", date(2026, 1, 1)) == ["2026-07-02"]


def test_find_exceptions() -> None:
    assert m.find_exceptions("第 2 次") == ["digits"]
    assert m.find_exceptions("甲。乙。") == ["period"]
    assert m.find_exceptions("開學") == []


def test_house_rules() -> None:
    events = [
        m.make_record("", "a", "", "", "", "第 2 學期研究生學位考試截止日"),
        m.make_record("", "b", "", "", "", "本學年度開始"),
        m.make_record("", "c", "", "", "", "國慶日（放假一日）"),
        m.make_record("", "d", "", "", "", "臺灣光復暨金門古寧頭大捷紀念日（放假一日）"),
        m.make_record("", "e", "", "", "", "休、退學學生退 1／3 學雜費截止"),
        m.make_record("", "f", "", "", "", "加退選開始"),
        m.make_record("", "g", "", "", "", "輔系．雙主修申請開始"),
        m.make_record("", "h", "", "", "", "選課開始"),
    ]
    events[7]["link"] = ["https://example.org/"]
    events[2]["titleDisplay"] = "人工指定"
    m.apply_house_rules(events, 115)
    a, b, c, d, e, f, g, h = events
    assert a["title"] == "研究生學位考試截止日" and "exceptions" not in a
    assert b["title"] == "115 學年度開始"
    assert c["titleDisplay"] == "人工指定"
    assert d["titleDisplay"] == "光復節放假"
    assert e["titleDisplay"] == "休退學退 1／3 學雜費截止" and "exceptions" not in e
    assert f["link"] == ["https://courseselection.ntust.edu.tw/"]
    assert len(g["link"]) == 2
    assert h["link"] == ["https://example.org/"]


def test_house_rules_leave_the_year_alone_without_one() -> None:
    events = [m.make_record("", "a", "", "", "", "本學年度開始")]
    m.apply_house_rules(events, None)
    assert events[0]["title"] == "本學年度開始"


def test_a_malformed_edit_is_reported_with_its_position(tmp_path: Path) -> None:
    old = tmp_path / "old.json"
    old.write_text('{"events": [\n  {"id": "d-1"},\n]}', encoding="utf-8")
    with pytest.raises(SystemExit, match=r"old\.json 第 \d+ 行第 \d+ 欄"):
        m.sync_manual([], old)


def test_make_record_drops_empty_extras_and_flags_exceptions() -> None:
    record = m.make_record("raw", "id", "uid", "s", "e", "第 1 次", auto=False, dates=["x"])
    assert "auto" not in record and record["dates"] == ["x"] and record["exceptions"] == ["digits"]


def test_parse_ics(capsys: pytest.CaptureFixture[str]) -> None:
    cal, events = m.parse_ics(ICS)
    assert cal == {"calName": "115學年度行事曆", "calStart": "20260801", "calEnd": "20270801"}
    by_title = {e["title"]: e for e in events}
    assert by_title["新生選課開始"]["splitIndex"] == 1 and by_title["抵免申請開始"]["splitIndex"] == 2
    end = by_title["新生選課結束"]
    assert end["auto"] and end["start"] == "2026-08-24" and end["_src"] == by_title["新生選課開始"]["id"]
    assert by_title["開學"]["end"] == "2026-09-02" and by_title["開學"]["note"] == "第一天, 上課"
    assert by_title["第 1 次校務會議"]["end"] == "2026-09-10"
    assert by_title["國慶日（放假一日）"]["end"] == "2026-10-10"
    assert by_title["臺灣光復暨金門古寧頭大捷紀念日（放假一日）"]["end"] == "2026-10-25"
    assert "no start" not in by_title
    assert "UID u3" in capsys.readouterr().err


def test_parse_ics_without_calendar_props() -> None:
    cal, _ = m.parse_ics("BEGIN:VEVENT\nDTSTART:20260101\nSUMMARY:x\nEND:VEVENT")
    assert cal == {"calName": "", "calStart": "", "calEnd": ""}


def test_main_writes_the_document(ics: Path, tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    out = tmp_path / "out" / "115.json"
    assert run_main(monkeypatch, str(ics), "-o", str(out)) == 0
    doc = json.loads(out.read_text(encoding="utf-8"))
    meta = doc["meta"]
    assert meta["academicYear"] == 115
    assert (meta["calendarStart"], meta["calendarEnd"]) == ("2026-08-01", "2027-08-01")
    assert meta["rawEventCount"] == 6 and meta["eventCount"] == len(doc["events"]) == 8
    assert meta["autoCount"] == 2
    assert all(e["titleDisplay"] for e in doc["events"])


def test_main_prints_without_an_output(
    monkeypatch: pytest.MonkeyPatch, capsys: pytest.CaptureFixture[str], tmp_path: Path
) -> None:
    ics = tmp_path / "calendar.ics"
    ics.write_text("BEGIN:VEVENT\nDTSTART:20260101\nSUMMARY:開學\nEND:VEVENT", encoding="utf-8")
    assert run_main(monkeypatch, str(ics)) == 0
    meta = json.loads(capsys.readouterr().out)["meta"]
    assert meta["academicYear"] is None
    assert (meta["calendarStart"], meta["calendarEnd"]) == ("2026-01-01", "2026-01-01")


def first(doc: dict, title: str) -> dict:
    return next(e for e in doc["events"] if e["title"] == title)


def test_sync_keeps_manual_fields(
    ics: Path, tmp_path: Path, monkeypatch: pytest.MonkeyPatch, capsys: pytest.CaptureFixture[str]
) -> None:
    base = tmp_path / "base.json"
    run_main(monkeypatch, str(ics), "-o", str(base))
    old = json.loads(base.read_text(encoding="utf-8"))
    start = first(old, "新生選課開始")
    start["title"] = start["titleDisplay"] = "新生線上選課開始"
    first(old, "開學")["titleDisplay"] = "開學日"
    first(old, "開學")["link"] = "https://a.example/；https://b.example/"
    holiday = first(old, "國慶日（放假一日）")
    holiday["note"] = "人工備註"
    first(old, "第 1 次校務會議")["title"] = "第 1 次校務會議"
    old["events"].append(
        {
            "id": "2026-12-25-1",
            "start": "2026-12-25",
            "title": "人工新增。",
            "note": "x",
            "link": "https://c.example/",
            "manual": True,
        }
    )
    old["events"].append(
        {"id": "2026-08-24-9", "start": "2026-08-24", "title": "新生選課結束", "note": "合併", "manual": True}
    )
    edited = tmp_path / "edited.json"
    edited.write_text(json.dumps(old, ensure_ascii=False), encoding="utf-8")

    out = tmp_path / "synced.json"
    assert run_main(monkeypatch, str(ics), "--sync", str(edited), "-o", str(out)) == 0
    doc = json.loads(out.read_text(encoding="utf-8"))
    assert first(doc, "新生線上選課開始")["titleDisplay"] == "新生線上選課開始"
    assert first(doc, "新生線上選課結束")["auto"] is True
    opening = first(doc, "開學")
    assert opening["titleDisplay"] == "開學日" and opening["link"] == ["https://a.example/", "https://b.example/"]
    assert first(doc, "國慶日（放假一日）")["note"] == "人工備註"
    added = first(doc, "人工新增")
    assert added["manual"] is True and added["link"] == ["https://c.example/"]
    assert first(doc, "新生線上選課結束")["note"] == "合併"
    err = capsys.readouterr().err
    assert "人工標題沿用 1 筆" in err and "與自動複製合併" in err and "人工新增事件保留" in err


def test_sync_ignores_an_old_title_when_the_split_changed(tmp_path: Path) -> None:
    rec = m.make_record("新拆法", "d-1", "u", "d", "d", "新標題")
    old = tmp_path / "old.json"
    old.write_text(json.dumps({"events": [{**rec, "_titleRaw": "舊拆法", "title": "舊標題"}]}), encoding="utf-8")
    events = [rec]
    stats = m.sync_manual(events, old)
    assert stats["titleKept"] == 0 and stats["rawChanged"] == ["d-1"]
    assert events[0]["title"] == "新標題"


def write_old(tmp_path: Path, events: list[dict]) -> Path:
    old = tmp_path / "old.json"
    old.write_text(json.dumps({"events": events}, ensure_ascii=False), encoding="utf-8")
    return old


def test_a_same_day_insertion_keeps_fields_on_their_own_event(tmp_path: Path) -> None:
    a = m.make_record("A開始（至1月2日止）", "d-1", "uid-a", "d", "d", "A開始")
    a_end = m.make_record("A開始（至1月2日止）", "e-1", "uid-a", "e", "e", "A結束", auto=True, _src="d-1")
    old = write_old(tmp_path, [{**a, "note": "A 的備註"}, {**a_end, "note": "A 結束的備註"}])
    # upstream adds B earlier on the same day, so A moves from d-1 to d-2
    events = [
        m.make_record("B", "d-1", "uid-b", "d", "d", "B"),
        {**a, "id": "d-2"},
        {**a_end, "_src": "d-2"},
    ]
    stats = m.sync_manual(events, old)
    assert [e["note"] for e in events] == ["", "A 的備註", "A 結束的備註"]
    assert stats["matched"] == 2 and stats["removed"] == []


def test_an_event_gone_upstream_is_removed_and_listed(
    ics: Path, tmp_path: Path, monkeypatch: pytest.MonkeyPatch, capsys: pytest.CaptureFixture[str]
) -> None:
    old = write_old(
        tmp_path,
        [{**m.make_record("停辦", "2026-11-11-1", "uid-gone", "2026-11-11", "2026-11-11", "停辦"), "note": "x"}],
    )
    out = tmp_path / "out.json"
    assert run_main(monkeypatch, str(ics), "--sync", str(old), "-o", str(out)) == 0
    assert all(e["title"] != "停辦" for e in json.loads(out.read_text(encoding="utf-8"))["events"])
    assert "上游已移除 ['2026-11-11-1 停辦']" in capsys.readouterr().err


@pytest.mark.parametrize(
    ("old_events", "message"),
    [
        ([{"id": "d-1", "start": "d", "title": "沒標 manual"}], "d-1 沒有 UID"),
        (
            [m.make_record("A", "d-1", "uid-a", "d", "d", "A"), m.make_record("A", "d-2", "uid-a", "d", "d", "A")],
            "uid-a#1 重複",
        ),
        ([m.make_record("A", "e-1", "uid-a", "e", "e", "A結束", auto=True, _src="d-9")], "e-1 找不到來源事件 d-9"),
    ],
)
def test_sync_aborts_when_an_old_event_has_no_identity(tmp_path: Path, old_events: list[dict], message: str) -> None:
    with pytest.raises(SystemExit, match=message):
        m.sync_manual([], write_old(tmp_path, old_events))


def test_a_manual_event_moves_off_an_id_the_upstream_now_uses(tmp_path: Path) -> None:
    old = write_old(tmp_path, [{"id": "d-1", "start": "d", "title": "人工", "manual": True}])
    events = [m.make_record("A", "d-1", "uid-a", "d", "d", "A")]
    m.sync_manual(events, old)
    assert [(e["id"], e["title"]) for e in events] == [("d-1", "A"), ("d-2", "人工")]


def test_removed_events_are_listed_when_the_json_goes_to_stdout(
    ics: Path, tmp_path: Path, monkeypatch: pytest.MonkeyPatch, capsys: pytest.CaptureFixture[str]
) -> None:
    old = write_old(tmp_path, [m.make_record("停辦", "2026-11-11-1", "uid-gone", "2026-11-11", "2026-11-11", "停辦")])
    assert run_main(monkeypatch, str(ics), "--sync", str(old)) == 0
    out, err = capsys.readouterr()
    assert "停辦" not in out and "上游已移除 ['2026-11-11-1 停辦']" in err


@pytest.mark.parametrize(
    ("events", "message"),
    [
        ([m.make_record("A", "d-1", "", "d", "d", "A")], "新 ics：事件 d-1 沒有 UID，ics 缺 UID"),
        (
            [m.make_record("A", "d-1", "u", "d", "d", "A"), m.make_record("A", "d-2", "u", "d", "d", "A")],
            "RECURRENCE-ID",
        ),
    ],
)
def test_an_upstream_problem_is_reported_as_one(tmp_path: Path, events: list[dict], message: str) -> None:
    with pytest.raises(SystemExit, match=message):
        m.sync_manual(events, write_old(tmp_path, []))


@pytest.mark.parametrize("event", [{"id": "d-1"}, {"start": "d"}])
def test_an_old_event_without_id_or_start_stops_the_sync(tmp_path: Path, event: dict) -> None:
    with pytest.raises(SystemExit, match="「人工」缺少 id 或 start"):
        m.sync_manual([], write_old(tmp_path, [{**event, "title": "人工", "manual": True}]))


def test_an_entry_that_gains_a_second_item_keeps_its_fields(tmp_path: Path) -> None:
    single = m.make_record("A開始", "d-1", "u", "d", "d", "A開始")
    old = write_old(tmp_path, [{**single, "note": "A 的備註", "titleDisplay": "A 顯示"}])
    events = [
        m.make_record("1.A開始", "d-1", "u", "d", "d", "A開始", splitIndex=1),
        m.make_record("2.B開始", "d-2", "u", "d", "d", "B開始", splitIndex=2),
    ]
    stats = m.sync_manual(events, old)
    assert (events[0]["note"], events[0]["titleDisplay"]) == ("A 的備註", "A 顯示")
    assert stats["removed"] == [] and stats["rawChanged"] == ["d-1"]
