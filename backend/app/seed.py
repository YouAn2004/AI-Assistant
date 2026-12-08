from datetime import date, timedelta

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.models import Assignment, Document, ScheduleItem, Task, TestItem
from app.repositories import academic as academic_repo
from app.repositories import documents as doc_repo
from app.schemas import AssignmentCreate, ScheduleCreate, TaskCreate, TestCreate

SAMPLE_NOTES = [
    (
        1,
        "CS324 Machine Learning and Transformers Lecture Notes. "
        "Scaled Dot-Product Attention computes attention weights as softmax(Q K^T / sqrt(d_k)) V. "
        "Dividing by sqrt(d_k) prevents dot products from growing large in magnitude, which would "
        "push the softmax function into regions with vanishingly small gradients. Multi-head "
        "attention projects queries, keys, and values into h subspaces so the model can jointly "
        "attend to information from different representation subspaces.",
    ),
    (
        2,
        "Retrieval-Augmented Generation (RAG) and Hybrid Search. "
        "Pure dense vector retrieval captures semantic similarity but can miss exact rare terms, "
        "identifiers, or equations. Okapi BM25 scores lexical term frequency with document length "
        "normalisation using parameters k1=1.5 and b=0.75. Reciprocal Rank Fusion (RRF) merges "
        "ranked lists from BM25 and dense cosine similarity using score(d) = sum(1 / (60 + rank_i(d))), "
        "improving Recall@k without requiring score calibration across modalities.",
    ),
    (
        3,
        "Backpropagation and Optimisation. "
        "Backpropagation applies the chain rule of calculus in reverse mode to compute gradients of "
        "the loss function with respect to all model parameters in O(1) passes relative to forward "
        "computation. AdamW decouples weight decay from the adaptive gradient update, applying L2 "
        "shrinkage directly to weights rather than scaling it by the inverse second-moment estimate.",
    ),
    (
        4,
        "Regularisation and Generalisation. "
        "Overfitting occurs when a model memorises training noise and loses generalisation on unseen "
        "data. Common regularisation techniques include L2 weight decay, dropout (randomly zeroing "
        "activations during training with inverted scaling), early stopping on validation loss, and "
        "data augmentation. Bias-variance decomposition separates expected squared error into bias "
        "squared, variance, and irreducible noise.",
    ),
    (
        5,
        "Evaluation Metrics for ML and Retrieval Systems. "
        "Classification on imbalanced datasets should be evaluated with Precision, Recall, F1-score, "
        "and PR-AUC rather than accuracy alone. Information retrieval pipelines are benchmarked with "
        "Recall@k (proportion of relevant documents retrieved in the top k) and Mean Reciprocal Rank "
        "(MRR), which rewards ranking the first relevant passage as close to rank 1 as possible.",
    ),
]


def seed_if_empty(db: Session) -> bool:
    counts = [
        db.scalar(select(func.count()).select_from(ScheduleItem)) or 0,
        db.scalar(select(func.count()).select_from(Task)) or 0,
        db.scalar(select(func.count()).select_from(Assignment)) or 0,
        db.scalar(select(func.count()).select_from(TestItem)) or 0,
        db.scalar(select(func.count()).select_from(Document)) or 0,
    ]
    if any(c > 0 for c in counts):
        return False

    today = date.today()

    classes = [
        ScheduleCreate(
            day="Monday",
            start_time="09:00",
            end_time="10:30",
            subject="CS324 Machine Learning",
            room="LT-14",
        ),
        ScheduleCreate(
            day="Monday",
            start_time="14:00",
            end_time="15:30",
            subject="CS310 Distributed Systems",
            room="SR-03",
        ),
        ScheduleCreate(
            day="Wednesday",
            start_time="09:00",
            end_time="10:30",
            subject="CS324 Machine Learning",
            room="LT-14",
        ),
        ScheduleCreate(
            day="Thursday",
            start_time="11:00",
            end_time="12:30",
            subject="MATH240 Linear Algebra",
            room="B-204",
        ),
    ]
    for c in classes:
        academic_repo.create_schedule_item(db, c)

    tasks = [
        TaskCreate(
            title="Implement BM25 + RRF ablation table for lab report",
            priority="high",
            due_date=(today + timedelta(days=2)).isoformat(),
        ),
        TaskCreate(
            title="Review Transformer multi-head attention derivation",
            priority="medium",
            due_date=(today + timedelta(days=4)).isoformat(),
        ),
        TaskCreate(
            title="Push Docker compose setup to project repository",
            priority="low",
        ),
    ]
    for t in tasks:
        academic_repo.create_task(db, t)

    assignments = [
        AssignmentCreate(
            title="Hybrid RAG Retrieval Benchmark",
            subject="CS324 Machine Learning",
            due_date=(today + timedelta(days=5)).isoformat(),
            status="in_progress",
            notes="Compare Recall@3 and MRR@5 between BM25 and RRF hybrid search.",
        ),
        AssignmentCreate(
            title="Raft Consensus Simulation",
            subject="CS310 Distributed Systems",
            due_date=(today + timedelta(days=9)).isoformat(),
            status="pending",
            notes="Implement leader election and log replication unit tests.",
        ),
    ]
    for a in assignments:
        academic_repo.create_assignment(db, a)

    tests = [
        TestCreate(
            subject="CS324 Machine Learning",
            date=(today + timedelta(days=7)).isoformat(),
            topics="Scaled dot-product attention, RAG, AdamW, regularisation, Recall@k and MRR",
        ),
        TestCreate(
            subject="MATH240 Linear Algebra",
            date=(today + timedelta(days=12)).isoformat(),
            topics="Eigenvalues, SVD, orthogonal projections",
        ),
    ]
    for test in tests:
        academic_repo.create_test(db, test)

    chunks = [
        {
            "chunk_index": idx,
            "page_number": page_num,
            "content": text,
            "embedding": None,
        }
        for idx, (page_num, text) in enumerate(SAMPLE_NOTES)
    ]
    doc_repo.create_document_with_chunks(
        db,
        filename="cs324_ml_transformers_notes.md",
        title="CS324 Machine Learning & Transformers Notes",
        course="CS324",
        page_count=len(SAMPLE_NOTES),
        chunks=chunks,
    )
    return True
