import argparse
import json
import time
from datetime import UTC, datetime
from pathlib import Path

import numpy as np

from app.config import get_settings
from app.services.agent import route_demo_intent
from app.services.rag import bm25_scores
from app.services.syllabus import _heuristic_extract_syllabus, extract_syllabus_draft

EVALS_DIR = Path(__file__).resolve().parent
DATASET_PATH = EVALS_DIR / "dataset.json"
REPORT_PATH = EVALS_DIR / "latest_report.json"


def _load_dataset() -> dict:
    return json.loads(DATASET_PATH.read_text(encoding="utf-8"))


def _eval_tool_routing(cases: list[dict]) -> tuple[float, list[float], list[dict]]:
    latencies: list[float] = []
    details: list[dict] = []
    passed = 0

    for case in cases:
        t0 = time.perf_counter()
        planned = route_demo_intent(case["prompt"])
        elapsed_ms = (time.perf_counter() - t0) * 1000
        latencies.append(elapsed_ms)

        predicted_tools = [name for name, _ in planned]
        expected_tools = case["expected_tools"]
        ok = predicted_tools == expected_tools
        if ok:
            passed += 1
        details.append(
            {
                "id": case["id"],
                "category": "tool_routing",
                "prompt": case["prompt"],
                "expected": expected_tools,
                "predicted": predicted_tools,
                "passed": ok,
                "latency_ms": round(elapsed_ms, 3),
            }
        )

    accuracy = passed / max(len(cases), 1)
    return accuracy, latencies, details


def _eval_rag_retrieval(
    corpus: list[dict], queries: list[dict]
) -> tuple[float, float, list[float], list[dict]]:
    texts = [item["content"] for item in corpus]
    topics = [item["topic"] for item in corpus]

    hits_at_3 = 0
    rr_sum = 0.0
    latencies: list[float] = []
    details: list[dict] = []

    for q in queries:
        t0 = time.perf_counter()
        scores = bm25_scores(q["query"], texts)
        ranked = sorted(range(len(texts)), key=lambda i: scores[i], reverse=True)
        elapsed_ms = (time.perf_counter() - t0) * 1000
        latencies.append(elapsed_ms)

        top3_topics = [topics[i] for i in ranked[:3] if scores[i] > 0]
        top5_topics = [topics[i] for i in ranked[:5] if scores[i] > 0]

        hit3 = q["expected_topic"] in top3_topics
        if hit3:
            hits_at_3 += 1

        rr = 0.0
        for rank, topic in enumerate(top5_topics, start=1):
            if topic == q["expected_topic"]:
                rr = 1.0 / rank
                break
        rr_sum += rr

        details.append(
            {
                "id": q["id"],
                "category": "rag_retrieval",
                "prompt": q["query"],
                "expected": q["expected_topic"],
                "predicted": top3_topics[:3],
                "passed": hit3,
                "mrr": round(rr, 3),
                "latency_ms": round(elapsed_ms, 3),
            }
        )

    n = max(len(queries), 1)
    return hits_at_3 / n, rr_sum / n, latencies, details


def _eval_syllabus(cases: list[dict], live: bool = False) -> tuple[float, list[float], list[dict]]:
    settings = get_settings()
    latencies: list[float] = []
    details: list[dict] = []
    tp = 0
    fp = 0
    fn = 0

    for case in cases:
        t0 = time.perf_counter()
        if live and settings.is_live_llm:
            draft = extract_syllabus_draft(
                case["text"], filename=f"{case['id']}.txt", settings=settings
            )
        else:
            draft = _heuristic_extract_syllabus(case["text"], filename=f"{case['id']}.txt")
        elapsed_ms = (time.perf_counter() - t0) * 1000
        latencies.append(elapsed_ms)

        pred = {
            "schedule": len(draft.schedule_items),
            "assignments": len(draft.assignments),
            "tests": len(draft.tests),
        }
        exp = {
            "schedule": case["expected_schedule"],
            "assignments": case["expected_assignments"],
            "tests": case["expected_tests"],
        }
        for key in ("schedule", "assignments", "tests"):
            matched = min(pred[key], exp[key])
            tp += matched
            fp += max(pred[key] - exp[key], 0)
            fn += max(exp[key] - pred[key], 0)

        ok = pred == exp
        details.append(
            {
                "id": case["id"],
                "category": "syllabus_extraction",
                "prompt": draft.course_name or case["id"],
                "expected": exp,
                "predicted": pred,
                "passed": ok,
                "latency_ms": round(elapsed_ms, 3),
            }
        )

    precision = tp / max(tp + fp, 1)
    recall = tp / max(tp + fn, 1)
    f1 = (2 * precision * recall) / max(precision + recall, 1e-9)
    return f1, latencies, details


def run_offline_evals(save: bool = True, live: bool = False) -> dict:
    data = _load_dataset()
    tool_acc, tool_lat, tool_details = _eval_tool_routing(data["tool_routing_cases"])
    recall_at_3, mrr_at_5, rag_lat, rag_details = _eval_rag_retrieval(
        data["rag_corpus"],
        data["rag_queries"],
    )
    syl_f1, syl_lat, syl_details = _eval_syllabus(data["syllabus_cases"], live=live)

    all_latencies = tool_lat + rag_lat + syl_lat
    all_cases = tool_details + rag_details + syl_details
    total_passed = sum(1 for c in all_cases if c["passed"])

    report = {
        "generated_at": datetime.now(UTC).isoformat(),
        "mode": "live" if (live and get_settings().is_live_llm) else "offline",
        "total_cases": len(all_cases),
        "passed_cases": total_passed,
        "overall_pass_rate": round(total_passed / max(len(all_cases), 1), 4),
        "metrics": {
            "tool_routing_accuracy": round(tool_acc, 4),
            "rag_recall_at_3": round(recall_at_3, 4),
            "rag_mrr_at_5": round(mrr_at_5, 4),
            "syllabus_extraction_f1": round(syl_f1, 4),
            "p50_latency_ms": round(float(np.percentile(all_latencies, 50)), 3),
            "p95_latency_ms": round(float(np.percentile(all_latencies, 95)), 3),
        },
        "cases": all_cases,
    }

    if save:
        REPORT_PATH.write_text(json.dumps(report, indent=2), encoding="utf-8")

    return report


def main() -> None:
    parser = argparse.ArgumentParser(description="Run Synapse AI evaluation suite.")
    parser.add_argument(
        "--live", action="store_true", help="Use live Gemini API when GEMINI_API_KEY is configured."
    )
    args = parser.parse_args()

    report = run_offline_evals(save=True, live=args.live)
    m = report["metrics"]
    print(
        f"Synapse Eval Suite ({report['mode']} mode) - {report['passed_cases']}/{report['total_cases']} passed"
    )
    print(f"  Tool Routing Accuracy : {m['tool_routing_accuracy'] * 100:.1f}%")
    print(f"  RAG Recall@3          : {m['rag_recall_at_3'] * 100:.1f}%")
    print(f"  RAG MRR@5             : {m['rag_mrr_at_5']:.3f}")
    print(f"  Syllabus Extraction F1: {m['syllabus_extraction_f1'] * 100:.1f}%")
    print(f"  Latency p50 / p95     : {m['p50_latency_ms']:.2f} ms / {m['p95_latency_ms']:.2f} ms")


if __name__ == "__main__":
    main()
