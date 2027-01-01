import io
import time

import pandas as pd
import pytest
from fastapi.testclient import TestClient

from rarecatch.api import app
from rarecatch.config import SAMPLES

H = {"X-RareCatch": "1"}
PASSWORD = "a-long-test-password"


@pytest.fixture()
def client():
    with TestClient(app, headers=H) as c:
        yield c


@pytest.fixture(scope="module")
def ready():
    """One finished project, shared by the tests that only need its model."""
    with TestClient(app, headers=H) as c:
        c.post("/api/auth/guest")
        d = c.post("/api/datasets/sample/parts").json()
        p = c.post("/api/projects", json={"dataset_id": d["id"], "name": " Parts ", "target": "defect", "rare": "Yes", "miss": 90, "check": 3}).json()
        assert p["status"] == "running" and p["name"] == "Parts"
        for _ in range(600):
            p = c.get(f"/api/projects/{p['id']}").json()
            if p["status"] != "running":
                break
            time.sleep(0.1)
        assert p["status"] == "done", p["step"]
        yield c, p


def account(c, email):
    r = c.post("/api/auth/register", json={"name": "Test", "email": email, "password": PASSWORD})
    assert r.status_code == 201, r.text


def test_accounts(client):
    account(client, "A@Example.com")
    assert client.post("/api/auth/register", json={"name": "B", "email": "a@example.com", "password": PASSWORD}).status_code == 409
    client.post("/api/auth/logout")
    assert client.get("/api/me").json()["user"] is None and client.get("/api/overview").status_code == 401
    assert client.post("/api/auth/login", json={"email": "a@example.com", "password": "wrong"}).status_code == 401
    assert client.post("/api/auth/login", json={"email": "a@example.com", "password": PASSWORD}).status_code == 200
    assert client.post("/api/me/password", json={"current": PASSWORD, "new": PASSWORD + "2"}).status_code == 204
    assert client.patch("/api/me", json={"name": " Saad ", "role": "Student"}).json()["user"]["name"] == "Saad"
    assert client.post("/api/me/delete", json={"password": "no"}).status_code == 422
    assert client.post("/api/me/delete", json={"password": PASSWORD + "2"}).status_code == 204
    assert client.get("/api/me").json()["user"] is None


def test_sign_in_is_slowed_down(client):
    codes = [client.post("/api/auth/login", json={"email": "x@example.com", "password": "n"}).status_code for _ in range(10)]
    assert codes[:8] == [401] * 8 and codes[-1] == 429


def test_other_websites_cannot_send_changes(client):
    assert client.post("/api/auth/guest", headers={"X-RareCatch": ""}).status_code == 403


def test_setup_is_checked_before_the_run(client):
    client.post("/api/auth/guest")
    d = client.post("/api/datasets/sample/parts").json()
    assert d["suggested"] == {"target": "defect", "rare": "Yes", "time": None}
    good = {"dataset_id": d["id"], "name": "x", "target": "defect", "rare": "Yes", "miss": 90, "check": 3}
    assert client.post("/api/projects", json={**good, "rare": "No"}).status_code == 422
    r = client.post("/api/projects", json={**good, "miss": 2})
    assert r.status_code == 422 and "cost more" in r.text
    assert client.post("/api/projects", json={**good, "dataset_id": "nope"}).status_code == 404


def test_result_and_policy(ready):
    c, p = ready
    r = p["result"]
    assert len(r["rows"]) == 10 and p["summary"]["saved"] > 0.3 and p["policy"]["threshold"] == pytest.approx(r["threshold"])
    strict = c.put(f"/api/projects/{p['id']}/policy", json={"miss": 30, "check": 10}).json()["policy"]
    assert strict["threshold"] > r["threshold"]
    few = c.put(f"/api/projects/{p['id']}/policy", json={"miss": 90, "check": 3, "most": 0.01}).json()["policy"]
    i = r["sim"]["t"].index(few["threshold"])
    assert (r["sim"]["tv"][i] + r["sim"]["fv"][i]) / r["parts"][1]["rows"] <= 0.01
    assert c.put(f"/api/projects/{p['id']}/policy", json={"miss": 90, "check": 3, "threshold": 0.05}).json()["policy"]["threshold"] == 0.05
    assert c.put(f"/api/projects/{p['id']}/policy", json={"miss": 90, "check": 3}).status_code == 200


def test_queue_from_example_to_decision(ready):
    c, p = ready
    b = c.post(f"/api/projects/{p['id']}/example").json()
    assert b["source"] == "example" and 5 < b["flagged"] < 100
    q = c.get("/api/cases", params={"project": p["id"]}).json()
    assert q["total"] >= b["flagged"] and [x["chance"] for x in q["cases"]] == sorted((x["chance"] for x in q["cases"]), reverse=True)
    first = q["cases"][0]
    assert first["truth"] is None and "defect" not in first["values"] and first["reasons"]
    after = c.post(f"/api/cases/{first['id']}", json={"answer": "caught", "note": "crack"}).json()
    assert after["status"] == "caught" and after["truth"] in (True, False) and after["decided"]
    c.post(f"/api/cases/{q['cases'][1]['id']}", json={"answer": "false"})
    o = c.get("/api/overview").json()
    assert o["totals"]["caught"] == 1 and o["totals"]["false"] == 1 and o["saved"] == 90 - 2 * 3 and len(o["days"]) == 1 and len(o["urgent"]) == 5
    assert "crack" in c.get(f"/api/projects/{p['id']}/decisions.csv").text
    assert c.post(f"/api/cases/{first['id']}", json={"answer": "waiting"}).json()["decided"] is None


def test_scoring_file_form_and_api(ready):
    c, p = ready
    d = pd.read_parquet(SAMPLES / "parts.parquet").head(500).drop(columns="defect")
    f = io.BytesIO(d.to_csv(index=False).encode())
    b = c.post(f"/api/projects/{p['id']}/score", files={"file": ("new.csv", f)})
    assert b.status_code == 201 and b.json()["rows"] == 500
    bad = c.post(f"/api/projects/{p['id']}/score", files={"file": ("new.csv", io.BytesIO(d.drop(columns="line").to_csv(index=False).encode()))})
    assert bad.status_code == 422 and "line" in bad.text
    form = c.get(f"/api/projects/{p['id']}/form").json()
    usual = {x["name"]: x["value"] for x in form}
    calm = c.post(f"/api/projects/{p['id']}/one", json={"values": usual}).json()
    hot = c.post(f"/api/projects/{p['id']}/one", json={"values": {**usual, "temperature": 203, "tool_hours": 160, "supplier": "Atlas"}}).json()
    assert not calm["flagged"] and hot["flagged"] and hot["chance"] > 10 * calm["chance"] and hot["case_id"]
    key = c.post("/api/me/key").json()["key"]
    url = f"/api/v1/projects/{p['id']}/score"
    with TestClient(app) as program:
        assert program.post(url, json={"cases": [usual]}).status_code == 401
        r = program.post(url, json={"cases": [usual, {**usual, "temperature": 203, "tool_hours": 160, "supplier": "Atlas"}]}, headers={"Authorization": f"Bearer {key}"})
        assert r.status_code == 200 and [x["flagged"] for x in r.json()["results"]] == [False, True]
        c.delete("/api/me/key")
        assert program.post(url, json={"cases": [usual]}, headers={"Authorization": f"Bearer {key}"}).status_code == 401


def test_downloads(ready):
    c, p = ready
    s = c.get(f"/api/projects/{p['id']}/train.py")
    assert s.status_code == 200 and "best_threshold" in s.text
    compile(s.text, "train.py", "exec")
    assert c.get(f"/api/projects/{p['id']}/data.csv").text.startswith("line,")


def test_people_only_see_their_own_work(ready, client):
    _, p = ready
    client.post("/api/auth/guest")
    for path in ("", "/batches", "/form", "/train.py", "/decisions.csv"):
        assert client.get(f"/api/projects/{p['id']}{path}").status_code == 404
    assert client.post("/api/cases/1", json={"answer": "false"}).status_code == 404
    assert client.get("/api/cases").json()["total"] == 0


def test_guest_keeps_work_and_delete_cleans_up(client):
    client.post("/api/auth/guest")
    d = client.post("/api/datasets/sample/parts").json()
    p = client.post("/api/projects", json={"dataset_id": d["id"], "name": "x", "target": "defect", "rare": "Yes", "miss": 90, "check": 3}).json()
    account(client, "keep@example.com")
    assert [x["id"] for x in client.get("/api/projects").json()] == [p["id"]]
    assert client.delete(f"/api/projects/{p['id']}").status_code == 204 and client.get("/api/projects").json() == []


def test_public_pages(client):
    s = client.get("/api/showcase").json()
    assert set(s) == {"complaints", "cards", "parts"} and client.get("/api/nothing").status_code == 404
