import json

import pytest

import pr

HEAD = "abc1234"
BOT = {"login": "greptile-apps", "__typename": "Bot"}
IMPOSTOR = {"login": "greptile-apps", "__typename": "User"}
PASSED = {"status": "completed", "conclusion": "success"}


def summary(author, score=5):
    return {
        "author": author,
        "body": f"Confidence Score: {score}/5 reviewed {HEAD}",
        "updatedAt": "2026-11-29T00:00:00Z",
    }


@pytest.fixture
def pull(monkeypatch):
    state = {"headRefOid": HEAD, "body": "", "editor": None, "reviews": {"nodes": []}, "comments": {"nodes": []}}
    monkeypatch.setattr(pr, "gql", lambda *_: state)
    monkeypatch.setattr(pr, "greptile_check", lambda *_: PASSED)
    monkeypatch.setattr(pr, "open_threads", lambda *_: [])
    return state


def test_a_greptile_summary_on_the_head_counts(pull):
    pull["comments"]["nodes"] = [summary(BOT)]
    assert pr.status(pr.REPO, 1)["score"] == "5"


def test_a_user_named_like_the_app_does_not_count(pull):
    pull["comments"]["nodes"] = [summary(IMPOSTOR)]
    assert pr.status(pr.REPO, 1)["score"] == "none"


@pytest.mark.parametrize(("editor", "score"), [(BOT, "5"), (IMPOSTOR, "none"), (None, "none")])
def test_a_score_in_the_body_counts_only_if_greptile_wrote_it(pull, editor, score):
    pull["body"] = f"Confidence Score: 5/5 at {HEAD}"
    pull["editor"] = editor
    assert pr.status(pr.REPO, 1)["score"] == score


def test_the_check_run_is_picked_by_app_not_by_name(monkeypatch):
    runs = [
        {"name": "Greptile Review", "app": {"slug": "someone-else"}, **PASSED},
        {"name": "review", "app": {"slug": "greptile-apps"}, "status": "in_progress", "conclusion": None},
    ]
    monkeypatch.setattr(pr, "run", lambda _cmd: json.dumps({"check_runs": runs}))
    assert pr.greptile_check(pr.REPO, HEAD)["status"] == "in_progress"


class FakeClock:
    def __init__(self):
        self.now = 0.0

    def monotonic(self):
        return self.now

    def sleep(self, seconds):
        self.now += seconds


def watch(monkeypatch, polls, reacting=False, max_polls=60):
    clock = FakeClock()
    seen = []

    def fake_status(*_):
        current = polls(clock.now)
        seen.append((clock.now, current["head"]))
        return {"score": "none", "unresolved": 0, "threads": [], **current}

    monkeypatch.setattr(pr, "time", clock)
    monkeypatch.setattr(pr, "status", fake_status)
    monkeypatch.setattr(pr, "greptile_reacting", lambda *_: reacting)
    args = pr.argparse.Namespace(repo=pr.REPO, pr=1, watch=True, interval=30, max=max_polls, grace=30)
    return pr.cmd_status(args), seen


def test_watch_stops_when_greptile_never_starts(monkeypatch, capsys):
    code, seen = watch(monkeypatch, lambda _now: {"head": HEAD, "check": "absent/none"})
    assert code == pr.EXIT_ABSENT
    assert "ABSENT" in capsys.readouterr().out
    assert seen[-1][0] == 30
    assert len(seen) > 2


def test_watch_waits_while_greptile_reacts(monkeypatch):
    code, _ = watch(monkeypatch, lambda _now: {"head": HEAD, "check": "absent/none"}, reacting=True, max_polls=5)
    assert code == 4


def test_watch_waits_once_the_check_run_starts(monkeypatch):
    code, _ = watch(monkeypatch, lambda _now: {"head": HEAD, "check": "in_progress/none"}, max_polls=5)
    assert code == 4


def test_a_new_head_gets_its_own_grace(monkeypatch):
    def polls(now):
        if now < 120:
            return {"head": "old", "check": "in_progress/none"}
        return {"head": "new", "check": "absent/none"}

    code, seen = watch(monkeypatch, polls)
    assert code == pr.EXIT_ABSENT
    first_new = next(t for t, head in seen if head == "new")
    assert seen[-1][0] - first_new == 30


@pytest.mark.parametrize(
    ("login", "content", "reacting"),
    [("greptile-apps[bot]", "eyes", True), ("greptile-apps[bot]", "+1", False), ("greptile-apps", "eyes", False)],
)
def test_only_greptile_eyes_count_as_reviewing(monkeypatch, login, content, reacting):
    monkeypatch.setattr(pr, "run", lambda _cmd: json.dumps({"content": content, "login": login}))
    assert pr.greptile_reacting(pr.REPO, 1) is reacting


def test_eyes_on_a_later_page_count(monkeypatch):
    others = [{"content": "+1", "login": f"user{n}"} for n in range(150)]
    lines = [json.dumps(r) for r in [*others, {"content": "eyes", "login": "greptile-apps[bot]"}]]

    def fake_run(cmd):
        assert "--paginate" in cmd
        return "\n".join(lines)

    monkeypatch.setattr(pr, "run", fake_run)
    assert pr.greptile_reacting(pr.REPO, 1)


def test_an_error_is_not_mistaken_for_absent(monkeypatch):
    def broken(*_):
        raise RuntimeError("HTTP 502")

    monkeypatch.setattr(pr, "status", broken)
    monkeypatch.setattr(pr.sys, "argv", ["pr.py", "status", "1", "--watch"])
    assert pr.main() != pr.EXIT_ABSENT
