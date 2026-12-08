import json
from pathlib import Path

from fastapi import APIRouter

from evals.runner import REPORT_PATH, run_offline_evals

router = APIRouter(prefix="/api/evals", tags=["evals"])


@router.get("/latest")
def get_latest_evals():
    path = Path(REPORT_PATH)
    if not path.exists():
        return run_offline_evals(save=True)
    return json.loads(path.read_text(encoding="utf-8"))


@router.post("/run")
def run_evals_now():
    return run_offline_evals(save=True)
