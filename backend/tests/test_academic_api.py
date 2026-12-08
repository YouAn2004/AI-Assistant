from datetime import date, timedelta


def test_health_endpoint(client):
    resp = client.get("/api/health")
    assert resp.status_code == 200
    body = resp.json()
    assert body["status"] == "ok"
    assert body["mode"] in ("live", "demo")


def test_schedule_chronological_sort_and_conflict_detection(client):
    r1 = client.post(
        "/api/schedule",
        json={
            "day": "Friday",
            "start_time": "14:00",
            "end_time": "15:00",
            "subject": "NLP",
            "room": "C1",
        },
    )
    assert r1.status_code == 201
    assert r1.json()["conflicts"] == []

    r2 = client.post(
        "/api/schedule",
        json={
            "day": "Monday",
            "start_time": "09:00",
            "end_time": "10:30",
            "subject": "ML",
            "room": "LT1",
        },
    )
    assert r2.status_code == 201

    # Overlapping class on Monday
    r3 = client.post(
        "/api/schedule",
        json={
            "day": "Monday",
            "start_time": "10:00",
            "end_time": "11:00",
            "subject": "Systems",
            "room": "SR2",
        },
    )
    assert r3.status_code == 201
    assert len(r3.json()["conflicts"]) == 1
    assert r3.json()["conflicts"][0]["subject"] == "ML"

    listed = client.get("/api/schedule").json()
    assert [item["day"] for item in listed] == ["Monday", "Monday", "Friday"]

    del_resp = client.delete(f"/api/schedule/{r1.json()['item']['id']}")
    assert del_resp.status_code == 204


def test_tasks_assignments_tests_crud_and_ics_export(client):
    future = (date.today() + timedelta(days=3)).isoformat()

    t = client.post("/api/tasks", json={"title": "Write unit tests", "priority": "high"}).json()
    assert t["completed"] is False
    patched = client.patch(f"/api/tasks/{t['id']}", json={"completed": True}).json()
    assert patched["completed"] is True

    a = client.post(
        "/api/assignments",
        json={"title": "Lab 1", "subject": "CS324", "due_date": future},
    ).json()
    assert a["status"] == "pending"
    a_up = client.patch(f"/api/assignments/{a['id']}", json={"status": "in_progress"}).json()
    assert a_up["status"] == "in_progress"

    test = client.post(
        "/api/tests",
        json={"subject": "CS324", "date": future, "topics": "RAG, Attention"},
    ).json()
    assert test["subject"] == "CS324"

    # Study plan avoids conflicts and schedules blocks
    client.post(
        "/api/schedule",
        json={
            "day": "Monday",
            "start_time": "09:00",
            "end_time": "11:00",
            "subject": "ML",
            "room": "LT1",
        },
    )
    plan = client.post("/api/study-plan", json={"days_ahead": 3, "daily_hours": 2.0}).json()
    assert plan["total_blocks"] >= 3
    for block in plan["blocks"]:
        if block["day"] == "Monday":
            assert block["end_time"] <= "09:00" or block["start_time"] >= "11:00"

    # ICS export contains VCALENDAR & VEVENT
    ics = client.get("/api/export/ics")
    assert ics.status_code == 200
    assert "BEGIN:VCALENDAR" in ics.text
    assert "BEGIN:VEVENT" in ics.text
    assert "[Assignment] Lab 1 (CS324)" in ics.text
    assert "[Test] CS324" in ics.text
