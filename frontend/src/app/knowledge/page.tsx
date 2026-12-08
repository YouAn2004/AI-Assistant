"use client";

import { FormEvent, useCallback, useEffect, useState } from "react";
import { BookOpen, Check, FileUp, Search, Trash2, Upload } from "lucide-react";
import { api } from "@/lib/api";
import type { DocumentItem, SearchResult, SyllabusCommitResult, SyllabusDraft } from "@/lib/types";

const SAMPLE_SYLLABUS = `Course: CS412 Natural Language Processing
Lectures: Tuesday 10:00-11:30 Room LT-08
Thursday 10:00-11:30 Room LT-08
Assignment 1: Tokenisation & BPE Implementation due 2026-12-18
Assignment 2: RAG Faithfulness Evaluation due 2027-01-08
Midterm Exam on 2026-12-22 Topics: Attention, Transformer Decoding, Retrieval`;

export default function KnowledgePage() {
  const [tab, setTab] = useState<"notes" | "syllabus">("notes");
  const [docs, setDocs] = useState<DocumentItem[]>([]);
  const [course, setCourse] = useState("");
  const [uploading, setUploading] = useState(false);

  // Search sandbox
  const [query, setQuery] = useState("");
  const [mode, setMode] = useState<"hybrid" | "bm25" | "dense">("hybrid");
  const [hits, setHits] = useState<SearchResult[]>([]);
  const [searching, setSearching] = useState(false);

  // Syllabus HITL
  const [syllabusText, setSyllabusText] = useState("");
  const [extracting, setExtracting] = useState(false);
  const [draft, setDraft] = useState<SyllabusDraft | null>(null);
  const [selectedSchedule, setSelectedSchedule] = useState<boolean[]>([]);
  const [selectedAssignments, setSelectedAssignments] = useState<boolean[]>([]);
  const [selectedTests, setSelectedTests] = useState<boolean[]>([]);
  const [commitResult, setCommitResult] = useState<SyllabusCommitResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadDocs = useCallback(async () => {
    setDocs(await api.listDocuments());
  }, []);

  useEffect(() => {
    let active = true;
    api.listDocuments().then((data) => {
      if (active) setDocs(data);
    });
    return () => {
      active = false;
    };
  }, []);

  async function handleUploadNote(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    setError(null);
    try {
      await api.uploadDocument(file, course.trim() || undefined);
      setCourse("");
      await loadDocs();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Upload failed");
    } finally {
      setUploading(false);
      e.target.value = "";
    }
  }

  async function handleSearch(e: FormEvent) {
    e.preventDefault();
    if (!query.trim()) return;
    setSearching(true);
    try {
      setHits(await api.searchDocuments(query.trim(), mode, 5));
    } finally {
      setSearching(false);
    }
  }

  function applyDraft(extracted: SyllabusDraft) {
    setDraft(extracted);
    setSelectedSchedule(extracted.schedule_items.map(() => true));
    setSelectedAssignments(extracted.assignments.map(() => true));
    setSelectedTests(extracted.tests.map(() => true));
    setCommitResult(null);
  }

  async function handleExtractText(e: FormEvent) {
    e.preventDefault();
    if (!syllabusText.trim()) return;
    setExtracting(true);
    setError(null);
    try {
      const res = await api.extractSyllabusText(syllabusText.trim());
      applyDraft(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Extraction failed");
    } finally {
      setExtracting(false);
    }
  }

  async function handleExtractFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setExtracting(true);
    setError(null);
    try {
      const res = await api.extractSyllabusFile(file);
      applyDraft(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Syllabus file extraction failed");
    } finally {
      setExtracting(false);
      e.target.value = "";
    }
  }

  async function handleCommit() {
    if (!draft) return;
    const filtered: SyllabusDraft = {
      course_name: draft.course_name,
      schedule_items: draft.schedule_items.filter((_, idx) => selectedSchedule[idx]),
      assignments: draft.assignments.filter((_, idx) => selectedAssignments[idx]),
      tests: draft.tests.filter((_, idx) => selectedTests[idx]),
    };
    const res = await api.commitSyllabus(filtered);
    setCommitResult(res);
    setDraft(null);
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-[#18181B]">
            Knowledge & syllabus
          </h1>
          <p className="mt-0.5 text-sm text-[#52525B]">
            Hybrid BM25 + vector retrieval over lecture notes and human-in-the-loop syllabus parsing
          </p>
        </div>
        <div className="inline-flex rounded-md border border-[#E5E3DC] bg-white p-0.5 text-xs">
          <button
            type="button"
            onClick={() => setTab("notes")}
            className={`rounded px-3 py-1.5 transition-colors ${
              tab === "notes"
                ? "bg-[#EFF6FF] font-medium text-[#1D4ED8]"
                : "text-[#52525B] hover:text-[#18181B]"
            }`}
          >
            Course notes (RAG)
          </button>
          <button
            type="button"
            onClick={() => setTab("syllabus")}
            className={`rounded px-3 py-1.5 transition-colors ${
              tab === "syllabus"
                ? "bg-[#EFF6FF] font-medium text-[#1D4ED8]"
                : "text-[#52525B] hover:text-[#18181B]"
            }`}
          >
            Syllabus extractor
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-md border border-[#FECACA] bg-[#FEF2F2] px-3.5 py-2.5 text-xs text-[#B91C1C]">
          {error}
        </div>
      )}

      {tab === "notes" ? (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-[360px_1fr]">
          <section className="space-y-4">
            <div className="rounded-lg border border-[#E5E3DC] bg-white p-4">
              <h2 className="text-sm font-semibold text-[#18181B]">Index course material</h2>
              <p className="mt-0.5 text-xs text-[#71717A]">
                Supports .pdf, .md, and .txt files with page-aware chunking
              </p>
              <div className="mt-3 space-y-2.5">
                <input
                  type="text"
                  value={course}
                  onChange={(e) => setCourse(e.target.value)}
                  placeholder="Course code (optional, e.g. CS324)"
                  className="h-9 w-full rounded-md border border-[#E5E3DC] bg-[#FAF9F6] px-3 text-xs text-[#18181B]"
                />
                <label className="flex h-10 cursor-pointer items-center justify-center gap-2 rounded-md border border-dashed border-[#D6D3CB] bg-[#FAF9F6] text-xs font-medium text-[#18181B] hover:border-[#1D4ED8]">
                  <Upload className="h-4 w-4 text-[#1D4ED8]" strokeWidth={1.5} />
                  <span>{uploading ? "Indexing document..." : "Choose PDF, MD, or TXT"}</span>
                  <input
                    type="file"
                    accept=".pdf,.md,.txt"
                    onChange={handleUploadNote}
                    className="hidden"
                    disabled={uploading}
                  />
                </label>
              </div>
            </div>

            <div className="rounded-lg border border-[#E5E3DC] bg-white p-4">
              <h2 className="text-sm font-semibold text-[#18181B]">
                Indexed documents ({docs.length})
              </h2>
              <div className="mt-3 space-y-2.5">
                {docs.length === 0 ? (
                  <p className="text-xs text-[#71717A]">No documents indexed yet.</p>
                ) : (
                  docs.map((doc) => (
                    <div
                      key={doc.id}
                      className="flex items-start justify-between gap-2 rounded-md border border-[#E5E3DC] bg-[#FAF9F6] p-3"
                    >
                      <div className="min-w-0">
                        <div className="truncate text-xs font-medium text-[#18181B]">
                          {doc.title}
                        </div>
                        <div className="mt-0.5 font-mono text-[11px] text-[#71717A]">
                          {doc.course ? `${doc.course} · ` : ""}
                          {doc.page_count}p · {doc.chunk_count} chunks
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => void api.deleteDocument(doc.id).then(loadDocs)}
                        aria-label={`Delete ${doc.title}`}
                        className="text-[#71717A] hover:text-[#B91C1C]"
                      >
                        <Trash2 className="h-3.5 w-3.5" strokeWidth={1.5} />
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>
          </section>

          <section className="rounded-lg border border-[#E5E3DC] bg-white p-5">
            <h2 className="text-sm font-semibold text-[#18181B]">Hybrid retrieval sandbox</h2>
            <p className="mt-0.5 text-xs text-[#71717A]">
              Inspect BM25 lexical scores, dense cosine similarity, and Reciprocal Rank Fusion rankings
            </p>
            <form onSubmit={handleSearch} className="mt-4 flex flex-wrap gap-2">
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search e.g. Why divide by sqrt(d_k) in attention?"
                className="h-9 flex-1 min-w-[200px] rounded-md border border-[#E5E3DC] bg-[#FAF9F6] px-3 text-xs text-[#18181B]"
              />
              <select
                value={mode}
                onChange={(e) => setMode(e.target.value as "hybrid" | "bm25" | "dense")}
                className="h-9 rounded-md border border-[#E5E3DC] bg-[#FAF9F6] px-2.5 text-xs text-[#18181B]"
              >
                <option value="hybrid">Hybrid (RRF)</option>
                <option value="bm25">BM25 lexical</option>
                <option value="dense">Dense cosine</option>
              </select>
              <button
                type="submit"
                disabled={searching}
                className="inline-flex h-9 items-center gap-1.5 rounded-md bg-[#1D4ED8] px-3.5 text-xs font-medium text-white hover:bg-[#1E40AF]"
              >
                <Search className="h-3.5 w-3.5" strokeWidth={1.5} />
                {searching ? "Searching..." : "Search"}
              </button>
            </form>

            <div className="mt-4 space-y-3">
              {hits.length === 0 ? (
                <p className="text-xs text-[#71717A]">
                  Run a query to inspect ranked passages and retrieval scores.
                </p>
              ) : (
                hits.map((hit, idx) => (
                  <div
                    key={`${hit.document_id}-${hit.chunk_index}-${idx}`}
                    className="rounded-md border border-[#E5E3DC] bg-[#FAF9F6] p-3.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#18181B]">
                        <BookOpen className="h-3.5 w-3.5 text-[#1D4ED8]" strokeWidth={1.5} />
                        {hit.document_title} · p.{hit.page_number}
                      </span>
                      <span className="font-mono text-[11px] text-[#52525B]">
                        score {hit.score.toFixed(4)} | bm25 {hit.bm25_score.toFixed(2)} | dense{" "}
                        {hit.dense_score.toFixed(2)}
                      </span>
                    </div>
                    <p className="mt-2 text-xs leading-relaxed text-[#52525B]">{hit.snippet}</p>
                  </div>
                ))
              )}
            </div>
          </section>
        </div>
      ) : (
        <div className="space-y-5">
          {commitResult && (
            <div className="flex items-center gap-2 rounded-md border border-[#BBF7D0] bg-[#F0FDF4] px-4 py-3 text-xs text-[#15803D]">
              <Check className="h-4 w-4 shrink-0" strokeWidth={1.5} />
              <span>
                Imported {commitResult.schedule_created} classes, {commitResult.assignments_created}{" "}
                assignments, and {commitResult.tests_created} tests into your academic database.
              </span>
            </div>
          )}

          <div className="rounded-lg border border-[#E5E3DC] bg-white p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-semibold text-[#18181B]">
                  Extract structured deadlines from a syllabus
                </h2>
                <p className="text-xs text-[#71717A]">
                  Upload a syllabus file or paste text below, then review before committing to the database
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setSyllabusText(SAMPLE_SYLLABUS)}
                  className="h-8 rounded-md border border-[#E5E3DC] bg-[#FAF9F6] px-2.5 text-xs font-medium text-[#52525B] hover:text-[#18181B]"
                >
                  Load sample syllabus
                </button>
                <label className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-md border border-[#E5E3DC] bg-white px-2.5 text-xs font-medium text-[#18181B] hover:bg-[#F3F2EE]">
                  <FileUp className="h-3.5 w-3.5 text-[#1D4ED8]" strokeWidth={1.5} />
                  Upload PDF/TXT
                  <input
                    type="file"
                    accept=".pdf,.md,.txt"
                    onChange={handleExtractFile}
                    className="hidden"
                  />
                </label>
              </div>
            </div>

            <form onSubmit={handleExtractText} className="mt-3 space-y-3">
              <textarea
                rows={6}
                value={syllabusText}
                onChange={(e) => setSyllabusText(e.target.value)}
                placeholder="Paste course schedule, assignment due dates, and exam dates..."
                className="w-full rounded-md border border-[#E5E3DC] bg-[#FAF9F6] p-3 font-mono text-xs text-[#18181B]"
              />
              <button
                type="submit"
                disabled={extracting || !syllabusText.trim()}
                className="inline-flex h-9 items-center gap-1.5 rounded-md bg-[#1D4ED8] px-4 text-xs font-medium text-white hover:bg-[#1E40AF] disabled:opacity-50"
              >
                {extracting ? "Extracting..." : "Extract structured draft"}
              </button>
            </form>
          </div>

          {draft && (
            <div className="space-y-4 rounded-lg border border-[#1D4ED8]/30 bg-white p-5">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E5E3DC] pb-3">
                <div>
                  <h3 className="text-sm font-semibold text-[#18181B]">
                    Review extracted items: {draft.course_name || "Syllabus draft"}
                  </h3>
                  <p className="text-xs text-[#71717A]">
                    Human-in-the-loop verification: uncheck any item you do not want to import
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void handleCommit()}
                  className="inline-flex h-9 items-center gap-1.5 rounded-md bg-[#15803D] px-4 text-xs font-medium text-white hover:opacity-95"
                >
                  <Check className="h-3.5 w-3.5" strokeWidth={1.5} />
                  Approve & import selected
                </button>
              </div>

              <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                <div>
                  <h4 className="text-xs font-semibold text-[#18181B]">
                    Classes ({draft.schedule_items.length})
                  </h4>
                  <div className="mt-2 space-y-2">
                    {draft.schedule_items.map((item, idx) => (
                      <label
                        key={`sch-${idx}`}
                        className="flex items-start gap-2 rounded border border-[#E5E3DC] bg-[#FAF9F6] p-2.5 text-xs"
                      >
                        <input
                          type="checkbox"
                          checked={selectedSchedule[idx] ?? true}
                          onChange={(e) => {
                            const next = [...selectedSchedule];
                            next[idx] = e.target.checked;
                            setSelectedSchedule(next);
                          }}
                          className="mt-0.5 accent-[#1D4ED8]"
                        />
                        <div>
                          <div className="font-medium text-[#18181B]">{item.subject}</div>
                          <div className="font-mono text-[11px] text-[#52525B]">
                            {item.day} {item.start_time}
                            {item.end_time ? `-${item.end_time}` : ""} {item.room}
                          </div>
                        </div>
                      </label>
                    ))}
                  </div>
                </div>

                <div>
                  <h4 className="text-xs font-semibold text-[#18181B]">
                    Assignments ({draft.assignments.length})
                  </h4>
                  <div className="mt-2 space-y-2">
                    {draft.assignments.map((item, idx) => (
                      <label
                        key={`asn-${idx}`}
                        className="flex items-start gap-2 rounded border border-[#E5E3DC] bg-[#FAF9F6] p-2.5 text-xs"
                      >
                        <input
                          type="checkbox"
                          checked={selectedAssignments[idx] ?? true}
                          onChange={(e) => {
                            const next = [...selectedAssignments];
                            next[idx] = e.target.checked;
                            setSelectedAssignments(next);
                          }}
                          className="mt-0.5 accent-[#1D4ED8]"
                        />
                        <div>
                          <div className="font-medium text-[#18181B]">{item.title}</div>
                          <div className="font-mono text-[11px] text-[#52525B]">
                            Due {item.due_date}
                          </div>
                        </div>
                      </label>
                    ))}
                  </div>
                </div>

                <div>
                  <h4 className="text-xs font-semibold text-[#18181B]">
                    Tests ({draft.tests.length})
                  </h4>
                  <div className="mt-2 space-y-2">
                    {draft.tests.map((item, idx) => (
                      <label
                        key={`tst-${idx}`}
                        className="flex items-start gap-2 rounded border border-[#E5E3DC] bg-[#FAF9F6] p-2.5 text-xs"
                      >
                        <input
                          type="checkbox"
                          checked={selectedTests[idx] ?? true}
                          onChange={(e) => {
                            const next = [...selectedTests];
                            next[idx] = e.target.checked;
                            setSelectedTests(next);
                          }}
                          className="mt-0.5 accent-[#1D4ED8]"
                        />
                        <div>
                          <div className="font-medium text-[#18181B]">{item.subject}</div>
                          <div className="font-mono text-[11px] text-[#52525B]">{item.date}</div>
                          {item.topics && (
                            <div className="text-[11px] text-[#71717A]">{item.topics}</div>
                          )}
                        </div>
                      </label>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
