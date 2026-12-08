def test_syllabus_extract_and_human_in_the_loop_commit(client):
    syllabus_text = (
        "Course: CS324 Machine Learning\n"
        "Monday 09:00-10:30 Room LT-14\n"
        "Wednesday 09:00-10:30 Room LT-14\n"
        "Assignment 1: Gradient Descent Lab due 2026-10-15\n"
        "Midterm Exam on 2026-11-05 Topics: Backpropagation, Regularisation, Attention\n"
    )
    ext = client.post(
        "/api/syllabus/extract-text", json={"text": syllabus_text, "filename": "cs324.txt"}
    )
    assert ext.status_code == 200
    draft = ext.json()
    assert draft["course_name"] == "CS324 Machine Learning"
    assert len(draft["schedule_items"]) == 2
    assert len(draft["assignments"]) == 1
    assert len(draft["tests"]) == 1

    # Commit the reviewed draft
    commit = client.post("/api/syllabus/commit", json=draft)
    assert commit.status_code == 201
    result = commit.json()
    assert result == {"schedule_created": 2, "assignments_created": 1, "tests_created": 1}

    assert len(client.get("/api/schedule").json()) == 2
    assert len(client.get("/api/assignments").json()) == 1
    assert len(client.get("/api/tests").json()) == 1
