from datetime import UTC, date, datetime, timedelta

from sqlalchemy.orm import Session

from app.repositories import academic as academic_repo
from app.schemas import WEEKDAY_ORDER

_ICS_DAYS = ["MO", "TU", "WE", "TH", "FR", "SA", "SU"]


def _escape(text: str) -> str:
    return text.replace("\\", "\\\\").replace("\n", "\\n").replace(",", "\\,").replace(";", "\\;")


def _next_weekday(ref: date, target_weekday: int) -> date:
    delta = (target_weekday - ref.weekday()) % 7
    return ref + timedelta(days=delta)


def build_ics_calendar(db: Session, ref_date: date | None = None) -> str:
    today = ref_date or date.today()
    dtstamp = datetime.now(UTC).strftime("%Y%m%dT%H%M%SZ")

    lines = [
        "BEGIN:VCALENDAR",
        "VERSION:2.0",
        "PRODID:-//Synapse AI Assistant//Academic Schedule//EN",
        "CALSCALE:GREGORIAN",
        "METHOD:PUBLISH",
    ]

    for item in academic_repo.list_schedule(db):
        day_idx = WEEKDAY_ORDER.get(item.day, 0)
        first_day = _next_weekday(today, day_idx)
        start_str = f"{first_day.strftime('%Y%m%d')}T{item.start_time.replace(':', '')}00"
        end_str = f"{first_day.strftime('%Y%m%d')}T{item.end_time.replace(':', '')}00"
        lines.extend(
            [
                "BEGIN:VEVENT",
                f"UID:schedule-{item.id}@synapse",
                f"DTSTAMP:{dtstamp}",
                f"DTSTART:{start_str}",
                f"DTEND:{end_str}",
                f"RRULE:FREQ=WEEKLY;BYDAY={_ICS_DAYS[day_idx]}",
                f"SUMMARY:{_escape(item.subject)}",
                f"LOCATION:{_escape(item.room)}",
                "END:VEVENT",
            ]
        )

    for asn in academic_repo.list_assignments(db):
        due_compact = asn.due_date.replace("-", "")
        lines.extend(
            [
                "BEGIN:VEVENT",
                f"UID:assignment-{asn.id}@synapse",
                f"DTSTAMP:{dtstamp}",
                f"DTSTART;VALUE=DATE:{due_compact}",
                f"SUMMARY:{_escape(f'[Assignment] {asn.title} ({asn.subject})')}",
                f"DESCRIPTION:{_escape(asn.notes or f'Status: {asn.status}')}",
                "END:VEVENT",
            ]
        )

    for test in academic_repo.list_tests(db):
        test_compact = test.date.replace("-", "")
        lines.extend(
            [
                "BEGIN:VEVENT",
                f"UID:test-{test.id}@synapse",
                f"DTSTAMP:{dtstamp}",
                f"DTSTART;VALUE=DATE:{test_compact}",
                f"SUMMARY:{_escape(f'[Test] {test.subject}')}",
                f"DESCRIPTION:{_escape(test.topics or 'Upcoming test')}",
                "END:VEVENT",
            ]
        )

    lines.append("END:VCALENDAR")
    return "\r\n".join(lines) + "\r\n"
