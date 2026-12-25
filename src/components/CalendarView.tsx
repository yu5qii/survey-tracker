"use client";

import React, { useEffect, useMemo, useState, useCallback } from "react";
import FullCalendar from "@fullcalendar/react";
import dayGridPlugin from "@fullcalendar/daygrid";
import timeGridPlugin from "@fullcalendar/timegrid";
import listPlugin from "@fullcalendar/list";
import interactionPlugin, { type DateClickArg } from "@fullcalendar/interaction";
import type { EventClickArg, EventDropArg } from "@fullcalendar/core";
import { Plus, StickyNote, Trash2, X } from "lucide-react";
import type {
  CalendarNoteRecord,
  SurveyReportRecord,
  UserPermissions,
  UserProfile,
} from "@/types/survey";
import { formatTitleCase } from "@/lib/textFormat";

interface CalendarViewProps {
  reports: SurveyReportRecord[];
  currentUser: UserProfile;
  permissions: UserPermissions;
  onSelectReport: (report: SurveyReportRecord) => void;
  onReschedule: (reportId: number, patch: Record<string, unknown>) => Promise<void>;
}

const STATUS_HEX: Record<string, string> = {
  PENDING: "#64748B",
  IN_PROGRESS: "#2563EB",
  SURVEY_DONE: "#D97706",
  COMPLETED: "#059669",
  ON_HOLD: "#E11D48",
};

const NOTE_COLORS: Record<string, { label: string; hex: string; badge: string }> = {
  blue: { label: "Blue · Info", hex: "#2563EB", badge: "bg-blue-50 text-blue-700 border-blue-200" },
  amber: { label: "Amber · Follow-Up", hex: "#D97706", badge: "bg-amber-50 text-amber-800 border-amber-200" },
  rose: { label: "Rose · Priority", hex: "#E11D48", badge: "bg-rose-50 text-rose-700 border-rose-200" },
  emerald: { label: "Emerald · Done", hex: "#059669", badge: "bg-emerald-50 text-emerald-700 border-emerald-200" },
  slate: { label: "Slate · General", hex: "#475569", badge: "bg-slate-100 text-slate-700 border-slate-200" },
};

export function CalendarView({
  reports,
  currentUser,
  permissions,
  onSelectReport,
  onReschedule,
}: CalendarViewProps) {
  const [showTypes, setShowTypes] = useState({
    assignment: true,
    survey: true,
    submit: true,
    notes: true,
  });

  const [calendarNotes, setCalendarNotes] = useState<CalendarNoteRecord[]>([]);
  const [noteModalOpen, setNoteModalOpen] = useState(false);
  const [editingNote, setEditingNote] = useState<CalendarNoteRecord | null>(null);
  const [noteForm, setNoteForm] = useState({
    date: new Date().toISOString().slice(0, 10),
    title: "",
    content: "",
    color: "blue",
  });
  const [savingNote, setSavingNote] = useState(false);
  const [noteError, setNoteError] = useState<string | null>(null);

  const loadNotes = useCallback(async () => {
    const res = await fetch("/api/calendar-notes");
    if (res.ok) {
      const d = await res.json();
      setCalendarNotes(d.notes || []);
    }
  }, []);

  useEffect(() => {
    let active = true;
    fetch("/api/calendar-notes")
      .then((res) => (res.ok ? res.json() : null))
      .then((d) => {
        if (active && d) setCalendarNotes(d.notes || []);
      });
    return () => {
      active = false;
    };
  }, []);

  function openNewNoteModal(dateStr?: string) {
    setEditingNote(null);
    setNoteError(null);
    setNoteForm({
      date: dateStr || new Date().toISOString().slice(0, 10),
      title: "",
      content: "",
      color: "blue",
    });
    setNoteModalOpen(true);
  }

  function openEditNoteModal(note: CalendarNoteRecord) {
    setEditingNote(note);
    setNoteError(null);
    setNoteForm({
      date: note.date.slice(0, 10),
      title: note.title,
      content: note.content || "",
      color: note.color || "blue",
    });
    setNoteModalOpen(true);
  }

  async function handleSaveNote(e: React.FormEvent) {
    e.preventDefault();
    setNoteError(null);
    setSavingNote(true);
    const formattedTitle = formatTitleCase(noteForm.title);
    try {
      const res = editingNote
        ? await fetch(`/api/calendar-notes/${editingNote.id}`, {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ ...noteForm, title: formattedTitle }),
          })
        : await fetch("/api/calendar-notes", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ ...noteForm, title: formattedTitle }),
          });
      const d = await res.json();
      if (!res.ok) {
        setNoteError(d.error || "Failed to save note.");
        return;
      }
      setNoteModalOpen(false);
      await loadNotes();
    } finally {
      setSavingNote(false);
    }
  }

  async function handleDeleteNote() {
    if (!editingNote) return;
    setNoteError(null);
    const res = await fetch(`/api/calendar-notes/${editingNote.id}`, {
      method: "DELETE",
    });
    const d = await res.json();
    if (!res.ok) {
      setNoteError(d.error || "Delete failed.");
      return;
    }
    setNoteModalOpen(false);
    await loadNotes();
  }

  const events = useMemo(() => {
    const list: Array<{
      id: string;
      title: string;
      start: string;
      allDay: boolean;
      backgroundColor: string;
      borderColor: string;
      extendedProps:
        | { report: SurveyReportRecord; kind: "assignment" | "survey" | "submit" }
        | { calendarNote: CalendarNoteRecord; kind: "note" };
    }> = [];

    for (const r of reports) {
      const color = STATUS_HEX[r.statusOfReport] || "#64748B";
      if (showTypes.assignment && r.dateOfAssignment) {
        list.push({
          id: `assign-${r.id}`,
          title: `[Assigned] ${r.reportRefNumber} · ${r.vehicleNo}`,
          start: r.dateOfAssignment.slice(0, 10),
          allDay: true,
          backgroundColor: "#F1F5F9",
          borderColor: color,
          extendedProps: { report: r, kind: "assignment" },
        });
      }
      if (showTypes.survey && r.dateOfSurvey) {
        list.push({
          id: `survey-${r.id}`,
          title: `[Survey] ${r.reportRefNumber} · ${r.garageName}`,
          start: r.dateOfSurvey.slice(0, 10),
          allDay: true,
          backgroundColor: color,
          borderColor: color,
          extendedProps: { report: r, kind: "survey" },
        });
      }
      if (showTypes.submit && r.reportSubmitDate) {
        list.push({
          id: `submit-${r.id}`,
          title: `[Submitted] ${r.reportRefNumber}`,
          start: r.reportSubmitDate.slice(0, 10),
          allDay: true,
          backgroundColor: "#059669",
          borderColor: "#047857",
          extendedProps: { report: r, kind: "submit" },
        });
      }
    }

    if (showTypes.notes) {
      for (const note of calendarNotes) {
        const hex = NOTE_COLORS[note.color]?.hex || NOTE_COLORS.blue.hex;
        list.push({
          id: `note-${note.id}`,
          title: `Note: ${note.title}`,
          start: note.date.slice(0, 10),
          allDay: true,
          backgroundColor: hex,
          borderColor: hex,
          extendedProps: { calendarNote: note, kind: "note" },
        });
      }
    }

    return list;
  }, [reports, calendarNotes, showTypes]);

  function handleEventClick(arg: EventClickArg) {
    const props = arg.event.extendedProps as
      | { kind: "note"; calendarNote: CalendarNoteRecord }
      | { kind: "assignment" | "survey" | "submit"; report: SurveyReportRecord };
    if (props.kind === "note") {
      openEditNoteModal(props.calendarNote);
    } else if (props.report) {
      onSelectReport(props.report);
    }
  }

  function handleDateClick(arg: DateClickArg) {
    openNewNoteModal(arg.dateStr.slice(0, 10));
  }

  async function handleEventDrop(arg: EventDropArg) {
    const newDate = arg.event.startStr.slice(0, 10);
    if (!newDate) return;
    const props = arg.event.extendedProps as
      | { kind: "note"; calendarNote: CalendarNoteRecord }
      | { kind: "assignment" | "survey" | "submit"; report: SurveyReportRecord };

    if (props.kind === "note") {
      await fetch(`/api/calendar-notes/${props.calendarNote.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ date: newDate }),
      });
      await loadNotes();
      return;
    }

    const fieldMap = {
      assignment: "dateOfAssignment",
      survey: "dateOfSurvey",
      submit: "reportSubmitDate",
    } as const;
    await onReschedule(props.report.id, { [fieldMap[props.kind]]: newDate });
  }

  const canEditCurrentNote =
    !editingNote ||
    editingNote.createdByUserId === currentUser.id ||
    currentUser.clearanceLevel >= 3;

  return (
    <div className="space-y-3">
      <div className="bg-white border border-[#E2E8F0] rounded-lg p-3 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold text-[#0F172A]">
            Survey Schedule &amp; Calendar Notes
          </h2>
          <p className="text-[11px] text-[#64748B]">
            Click any date cell to add a note; click an event to inspect or edit; drag to reschedule.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 text-xs">
          <label className="flex items-center gap-1.5 cursor-pointer">
            <input
              type="checkbox"
              checked={showTypes.assignment}
              onChange={(e) =>
                setShowTypes({ ...showTypes, assignment: e.target.checked })
              }
            />
            <span>Assigned</span>
          </label>
          <label className="flex items-center gap-1.5 cursor-pointer">
            <input
              type="checkbox"
              checked={showTypes.survey}
              onChange={(e) =>
                setShowTypes({ ...showTypes, survey: e.target.checked })
              }
            />
            <span>Survey</span>
          </label>
          <label className="flex items-center gap-1.5 cursor-pointer">
            <input
              type="checkbox"
              checked={showTypes.submit}
              onChange={(e) =>
                setShowTypes({ ...showTypes, submit: e.target.checked })
              }
            />
            <span>Submitted</span>
          </label>
          <label className="flex items-center gap-1.5 cursor-pointer">
            <input
              type="checkbox"
              checked={showTypes.notes}
              onChange={(e) =>
                setShowTypes({ ...showTypes, notes: e.target.checked })
              }
            />
            <span>Calendar Notes ({calendarNotes.length})</span>
          </label>
          <button
            type="button"
            onClick={() => openNewNoteModal()}
            className="h-7.5 px-3 text-xs font-medium text-white bg-[#0F172A] hover:bg-slate-800 rounded-md flex items-center gap-1.5"
          >
            <Plus className="w-3.5 h-3.5" />
            Add Note
          </button>
        </div>
      </div>

      <div className="bg-white border border-[#E2E8F0] rounded-lg p-4">
        <FullCalendar
          plugins={[dayGridPlugin, timeGridPlugin, listPlugin, interactionPlugin]}
          initialView="dayGridMonth"
          headerToolbar={{
            left: "prev,next today",
            center: "title",
            right: "dayGridMonth,timeGridWeek,listWeek",
          }}
          editable={true}
          selectable={true}
          events={events}
          dateClick={handleDateClick}
          eventClick={handleEventClick}
          eventDrop={handleEventDrop}
          height="auto"
          dayMaxEvents={4}
          eventTextColor="#0F172A"
          eventDidMount={(info) => {
            const kind = info.event.extendedProps?.kind;
            if (kind === "survey" || kind === "submit" || kind === "note") {
              info.el.style.color = "#FFFFFF";
            }
          }}
        />
      </div>

      {/* Create / Edit Calendar Note Modal */}
      {noteModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-[1px] flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-white border border-[#E2E8F0] rounded-xl shadow-lg overflow-hidden">
            <div className="px-5 py-3.5 border-b border-[#E2E8F0] flex items-center justify-between">
              <div className="flex items-center gap-2">
                <StickyNote className="w-4 h-4 text-blue-600" />
                <h3 className="text-sm font-semibold text-[#0F172A]">
                  {editingNote ? "Calendar Note" : "Add Calendar Note"}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setNoteModalOpen(false)}
                className="text-[#64748B] hover:text-[#0F172A] p-1"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveNote} className="p-5 space-y-3.5 text-xs">
              {noteError && (
                <div className="px-3 py-2 bg-rose-50 border border-rose-200 rounded text-rose-700">
                  {noteError}
                </div>
              )}

              {editingNote?.createdBy && (
                <p className="text-[11px] text-[#64748B]">
                  Created by <strong className="text-[#0F172A]">{editingNote.createdBy.fullName}</strong>
                </p>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] text-[#64748B] mb-1">
                    Date *
                  </label>
                  <input
                    type="date"
                    required
                    disabled={!canEditCurrentNote}
                    value={noteForm.date}
                    onChange={(e) => setNoteForm({ ...noteForm, date: e.target.value })}
                    className="w-full h-8 px-2.5 border border-[#E2E8F0] rounded-md tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-[#64748B] mb-1">
                    Priority / Color Tag
                  </label>
                  <select
                    disabled={!canEditCurrentNote}
                    value={noteForm.color}
                    onChange={(e) => setNoteForm({ ...noteForm, color: e.target.value })}
                    className="w-full h-8 px-2 border border-[#E2E8F0] rounded-md bg-white"
                  >
                    {Object.entries(NOTE_COLORS).map(([k, v]) => (
                      <option key={k} value={k}>
                        {v.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-[11px] text-[#64748B] mb-1">
                  Note Title *
                </label>
                <input
                  required
                  disabled={!canEditCurrentNote}
                  placeholder="e.g., Follow up with Elroy Hyundai"
                  value={noteForm.title}
                  onChange={(e) => setNoteForm({ ...noteForm, title: e.target.value })}
                  onBlur={(e) =>
                    setNoteForm({ ...noteForm, title: formatTitleCase(e.target.value) })
                  }
                  className="w-full h-8 px-2.5 border border-[#E2E8F0] rounded-md"
                />
              </div>

              <div>
                <label className="block text-[11px] text-[#64748B] mb-1">
                  Details / Remarks
                </label>
                <textarea
                  rows={3}
                  disabled={!canEditCurrentNote}
                  placeholder="Additional context for this date..."
                  value={noteForm.content}
                  onChange={(e) => setNoteForm({ ...noteForm, content: e.target.value })}
                  className="w-full px-2.5 py-2 border border-[#E2E8F0] rounded-md"
                />
              </div>

              <div className="flex items-center justify-between pt-2 border-t border-[#E2E8F0]">
                <div>
                  {editingNote && permissions.canDeleteNote && (
                    <button
                      type="button"
                      onClick={handleDeleteNote}
                      className="h-8 px-2.5 text-xs font-medium text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 rounded-md flex items-center gap-1"
                    >
                      <Trash2 className="w-3.5 h-3.5" /> Delete Note
                    </button>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setNoteModalOpen(false)}
                    className="h-8 px-3 border border-[#E2E8F0] rounded-md text-[#64748B]"
                  >
                    Close
                  </button>
                  {canEditCurrentNote && (
                    <button
                      type="submit"
                      disabled={savingNote}
                      className="h-8 px-4 bg-[#0F172A] hover:bg-slate-800 text-white font-medium rounded-md disabled:opacity-50"
                    >
                      {savingNote ? "Saving..." : editingNote ? "Update Note" : "Save Note"}
                    </button>
                  )}
                </div>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
