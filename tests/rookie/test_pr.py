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
