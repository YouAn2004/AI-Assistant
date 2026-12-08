"use client";

import { FormEvent, useCallback, useEffect, useState } from "react";
import { BookOpen, Check, FileUp, Search, Trash2, Upload } from "lucide-react";
import { api } from "@/lib/api";
import { Select } from "@/components/Select";
import { formatDate } from "@/lib/format";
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

  const [query, setQuery] = useState("");
  const [mode, setMode] = useState<"hybrid" | "bm25" | "dense">("hybrid");
  const [hits, setHits] = useState<SearchResult[]>([]);
  const [searching, setSearching] = useState(false);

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

  const maxScore = hits.length > 0 ? Math.max(...hits.map((h) => h.score), 0.0001) : 1;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-medium text-[#18181B]">Knowledge & syllabus</h1>
          <p className="mt-1 text-sm text-[#52525B]">
            Hybrid BM25 and vector retrieval over course notes, plus structured syllabus import
          </p>
        </div>

        <div className="inline-flex rounded-lg border border-[#E6E3DC] bg-white p-1 text-xs">
          <button
            type="button"
            onClick={() => setTab("notes")}
            className={`rounded-md px-3 py-1.5 transition-colors duration-150 ${
              tab === "notes"
                ? "bg-[#EEF3FF] font-medium text-[#1D4ED8]"
                : "text-[#52525B] hover:text-[#18181B]"
            }`}
          >
            Course notes
          </button>
          <button
            type="button"
            onClick={() => setTab("syllabus")}
            className={`rounded-md px-3 py-1.5 transition-colors duration-150 ${
              tab === "syllabus"
                ? "bg-[#EEF3FF] font-medium text-[#1D4ED8]"
                : "text-[#52525B] hover:text-[#18181B]"
            }`}
          >
            Syllabus extractor
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-lg border border-[#FECACA] bg-[#FEF2F2] px-4 py-3 text-xs text-[#B91C1C]">
          {error}
        </div>
      )}

      {tab === "notes" ? (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-[340px_1fr]">
          <section className="space-y-4">
            <div className="rounded-xl border border-[#E6E3DC] bg-white p-5 shadow-[0_1px_2px_rgba(0,0,0,0.04)]">
              <h2 className="text-sm font-semibold text-[#18181B]">Index course material</h2>
              <p className="mt-1 text-xs text-[#71717A]">
                Upload PDF, Markdown, or text notes for page-level citations
              </p>
              <div className="mt-4 space-y-2.5">
                <input
                  type="text"
                  value={course}
                  onChange={(e) => setCourse(e.target.value)}
                  placeholder="Course code (optional)"
                  className="h-9 w-full rounded-lg border border-[#E6E3DC] bg-[#F7F6F2] px-3 text-xs text-[#18181B] placeholder:text-[#71717A] focus:border-[#1D4ED8] focus:bg-white focus:outline-none"
                />
                <label className="flex h-10 cursor-pointer items-center justify-center gap-2 rounded-lg border border-dashed border-[#D4D0C7] bg-[#F7F6F2] text-xs font-medium text-[#18181B] transition-colors duration-150 hover:border-[#1D4ED8] hover:bg-white">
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

            <div className="rounded-xl border border-[#E6E3DC] bg-white p-5 shadow-[0_1px_2px_rgba(0,0,0,0.04)]">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold text-[#18181B]">Indexed documents</h2>
                <span className="text-xs tabular-nums text-[#71717A]">{docs.length}</span>
              </div>
              <div className="mt-3 space-y-2.5">
                {docs.length === 0 ? (
                  <p className="text-xs text-[#71717A]">No documents indexed yet.</p>
                ) : (
                  docs.map((doc) => (
                    <div
                      key={doc.id}
                      className="group flex items-start justify-between gap-2 rounded-lg border border-[#E6E3DC] bg-[#F7F6F2]/70 p-3"
                    >
                      <div className="min-w-0">
                        <div className="truncate text-xs font-medium text-[#18181B]">
                          {doc.title}
                        </div>
                        <div className="mt-1 text-xs tabular-nums text-[#71717A]">
                          {doc.course ? `${doc.course} · ` : ""}
                          {doc.page_count} {doc.page_count === 1 ? "page" : "pages"} ·{" "}
                          {doc.chunk_count} chunks
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => void api.deleteDocument(doc.id).then(loadDocs)}
                        aria-label={`Delete ${doc.title}`}
                        className="rounded p-1 text-[#71717A] opacity-50 transition-opacity duration-150 hover:text-[#B91C1C] group-hover:opacity-100"
                      >
                        <Trash2 className="h-3.5 w-3.5" strokeWidth={1.5} />
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>
          </section>

          <section className="rounded-xl border border-[#E6E3DC] bg-white p-6 shadow-[0_1px_2px_rgba(0,0,0,0.04)]">
            <h2 className="text-sm font-semibold text-[#18181B]">Hybrid retrieval sandbox</h2>
            <p className="mt-1 text-xs text-[#71717A]">
              Compare Okapi BM25 lexical matching, dense cosine similarity, and Reciprocal Rank Fusion
            </p>
            <form onSubmit={handleSearch} className="mt-4 flex flex-wrap gap-2">
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Query e.g. Why divide by sqrt(d_k) in attention?"
                className="h-10 flex-1 min-w-[200px] rounded-lg border border-[#E6E3DC] bg-[#F7F6F2] px-3.5 text-sm text-[#18181B] placeholder:text-[#71717A] focus:border-[#1D4ED8] focus:bg-white focus:outline-none"
              />
              <Select
                ariaLabel="Retrieval mode"
                value={mode}
                onChange={(val) => setMode(val as "hybrid" | "bm25" | "dense")}
                size="lg"
                className="w-[152px]"
                options={[
                  { value: "hybrid", label: "Hybrid (RRF)" },
                  { value: "bm25", label: "BM25 lexical" },
                  { value: "dense", label: "Dense cosine" },
                ]}
              />
              <button
                type="submit"
                disabled={searching}
                className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-[#18181B] px-4 text-xs font-medium text-white transition-colors duration-150 hover:bg-[#27272A]"
              >
                <Search className="h-3.5 w-3.5" strokeWidth={1.5} />
                {searching ? "Searching..." : "Search"}
              </button>
            </form>

            <div className="mt-5 space-y-3">
              {hits.length === 0 ? (
                <p className="py-4 text-xs text-[#71717A]">
                  Run a query to inspect ranked passages and retrieval scores.
                </p>
              ) : (
                hits.map((hit, idx) => {
                  const pct = Math.max(8, Math.round((hit.score / maxScore) * 100));
                  return (
                    <div
                      key={`${hit.document_id}-${hit.chunk_index}-${idx}`}
                      className="rounded-lg border border-[#E6E3DC] bg-[#F7F6F2]/60 p-4"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 text-xs font-medium tabular-nums text-[#18181B]">
                          <BookOpen className="h-3.5 w-3.5 text-[#1D4ED8]" strokeWidth={1.5} />
                          {hit.document_title} · p.{hit.page_number}
                        </span>
                        <span className="text-xs tabular-nums text-[#52525B]">
                          Score {hit.score.toFixed(3)} · BM25 {hit.bm25_score.toFixed(2)} · Dense{" "}
                          {hit.dense_score.toFixed(2)}
                        </span>
                      </div>
                      <div className="mt-2 h-1 w-full overflow-hidden rounded-full bg-[#E6E3DC]">
                        <div
                          className="h-full rounded-full bg-[#1D4ED8]"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                      <p className="mt-2.5 text-xs leading-relaxed text-[#52525B]">{hit.snippet}</p>
                    </div>
                  );
                })
              )}
            </div>
          </section>
        </div>
      ) : (
        <div className="space-y-5">
          {commitResult && (
            <div className="flex items-center gap-2 rounded-lg border border-[#BBF7D0] bg-[#F0FDF4] px-4 py-3 text-xs text-[#15803D]">
              <Check className="h-4 w-4 shrink-0" strokeWidth={1.5} />
              <span className="tabular-nums">
                Imported {commitResult.schedule_created} classes, {commitResult.assignments_created}{" "}
                assignments, and {commitResult.tests_created} tests.
              </span>
            </div>
          )}

          <div className="rounded-xl border border-[#E6E3DC] bg-white p-6 shadow-[0_1px_2px_rgba(0,0,0,0.04)]">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-semibold text-[#18181B]">
                  Extract deadlines from a syllabus
                </h2>
                <p className="mt-0.5 text-xs text-[#71717A]">
                  Review and approve extracted classes, assignments, and tests before saving
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setSyllabusText(SAMPLE_SYLLABUS)}
                  className="h-8 rounded-lg border border-[#E6E3DC] bg-[#F7F6F2] px-3 text-xs font-medium text-[#52525B] transition-colors duration-150 hover:text-[#18181B]"
                >
                  Load sample
                </button>
                <label className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border border-[#E6E3DC] bg-white px-3 text-xs font-medium text-[#18181B] transition-colors duration-150 hover:bg-[#F2F0EA]">
                  <FileUp className="h-3.5 w-3.5 text-[#1D4ED8]" strokeWidth={1.5} />
                  Upload PDF or TXT
                  <input
                    type="file"
                    accept=".pdf,.md,.txt"
                    onChange={handleExtractFile}
                    className="hidden"
                  />
                </label>
              </div>
            </div>

            <form onSubmit={handleExtractText} className="mt-4 space-y-3">
              <textarea
                rows={6}
                value={syllabusText}
                onChange={(e) => setSyllabusText(e.target.value)}
                placeholder="Paste course schedule, assignment due dates, and exam dates..."
                className="w-full rounded-lg border border-[#E6E3DC] bg-[#F7F6F2] p-3.5 text-sm leading-relaxed text-[#18181B] placeholder:text-[#71717A] focus:border-[#1D4ED8] focus:bg-white focus:outline-none"
              />
              <button
                type="submit"
                disabled={extracting || !syllabusText.trim()}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#18181B] px-4 text-xs font-medium text-white transition-colors duration-150 hover:bg-[#27272A] disabled:opacity-40"
              >
                {extracting ? "Extracting..." : "Extract structured draft"}
              </button>
            </form>
          </div>

          {draft && (
            <div className="space-y-5 rounded-xl border border-[#1D4ED8]/25 bg-white p-6 shadow-[0_1px_2px_rgba(0,0,0,0.04)]">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E6E3DC] pb-4">
                <div>
                  <h3 className="text-sm font-semibold text-[#18181B]">
                    Review extracted items · {draft.course_name || "Syllabus draft"}
                  </h3>
                  <p className="mt-0.5 text-xs text-[#71717A]">
                    Uncheck any item you want to exclude before importing
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void handleCommit()}
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#15803D] px-4 text-xs font-medium text-white transition-colors duration-150 hover:opacity-95"
                >
                  <Check className="h-3.5 w-3.5" strokeWidth={1.5} />
                  Approve & import
                </button>
              </div>

              <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                <div>
                  <h4 className="text-xs font-semibold tabular-nums text-[#18181B]">
                    Classes ({draft.schedule_items.length})
                  </h4>
                  <div className="mt-2.5 space-y-2">
                    {draft.schedule_items.map((item, idx) => (
                      <label
                        key={`sch-${idx}`}
                        className="flex items-start gap-2.5 rounded-lg border border-[#E6E3DC] bg-[#F7F6F2]/70 p-3 text-xs"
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
                          <div className="mt-0.5 tabular-nums text-[#52525B]">
                            {item.day} · {item.start_time}
                            {item.end_time ? `–${item.end_time}` : ""} {item.room}
                          </div>
                        </div>
                      </label>
                    ))}
                  </div>
                </div>

                <div>
                  <h4 className="text-xs font-semibold tabular-nums text-[#18181B]">
                    Assignments ({draft.assignments.length})
                  </h4>
                  <div className="mt-2.5 space-y-2">
                    {draft.assignments.map((item, idx) => (
                      <label
                        key={`asn-${idx}`}
                        className="flex items-start gap-2.5 rounded-lg border border-[#E6E3DC] bg-[#F7F6F2]/70 p-3 text-xs"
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
                          <div className="mt-0.5 tabular-nums text-[#52525B]">
                            Due {formatDate(item.due_date)}
                          </div>
                        </div>
                      </label>
                    ))}
                  </div>
                </div>

                <div>
                  <h4 className="text-xs font-semibold tabular-nums text-[#18181B]">
                    Tests ({draft.tests.length})
                  </h4>
                  <div className="mt-2.5 space-y-2">
                    {draft.tests.map((item, idx) => (
                      <label
                        key={`tst-${idx}`}
                        className="flex items-start gap-2.5 rounded-lg border border-[#E6E3DC] bg-[#F7F6F2]/70 p-3 text-xs"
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
                          <div className="mt-0.5 tabular-nums text-[#52525B]">
                            {formatDate(item.date)}
                          </div>
                          {item.topics && (
                            <div className="mt-0.5 text-[#71717A]">{item.topics}</div>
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
