    const meeting = normalizeMeeting({ id: crypto.randomUUID(), ...legacy });
    return { activeMeetingId: meeting.id, meetings: [meeting] };
  }

  const meeting = createMeeting("新しい打ち合わせ");
  return { activeMeetingId: meeting.id, meetings: [meeting] };
}

function readStoredJson(key) {
  try {
    return JSON.parse(localStorage.getItem(key));
  } catch {
    localStorage.removeItem(key);
    return null;
  }
}

function normalizeAppState(value) {
  const meetings = value.meetings.map(normalizeMeeting);
  const activeMeetingId = meetings.some((meeting) => meeting.id === value.activeMeetingId) ? value.activeMeetingId : meetings[0].id;
  return { activeMeetingId, meetings };
}

function normalizeMeeting(value) {
  return {
    id: value.id || crypto.randomUUID(),
    title: value.title || "",
    dates: Array.isArray(value.dates) ? value.dates : [],
    participants: Array.isArray(value.participants) ? value.participants : [],
    availability: value.availability && typeof value.availability === "object" ? value.availability : {},
  };
}

function createMeeting(title = "") {
  return { id: crypto.randomUUID(), title, dates: [], participants: [], availability: {} };
}

function getActiveMeeting() {
  return appState.meetings.find((meeting) => meeting.id === appState.activeMeetingId) || appState.meetings[0];
}

function syncActiveMeeting() {
  if (!appState.meetings.length) {
    const meeting = createMeeting("新しい打ち合わせ");
    appState.meetings.push(meeting);
    appState.activeMeetingId = meeting.id;
  }
  state = getActiveMeeting();
  appState.activeMeetingId = state.id;
}

function persist() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(appState));
  scheduleCloudSave();
}

function setDefaultDate() {
  const today = new Date();
  const value = formatInputDate(today);
  els.dateInput.value = value;
  els.rangeStartInput.value = value;
  els.rangeEndInput.value = value;
}

function formatDate(dateString) {
  const date = new Date(`${dateString}T00:00:00`);
  return new Intl.DateTimeFormat("ja-JP", {
    month: "numeric",
    day: "numeric",
    weekday: "short",
  }).format(date);
}

function parseLocalDate(dateString) {
  const [year, month, day] = dateString.split("-").map(Number);
  return new Date(year, month - 1, day);
}

function formatInputDate(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function exportJson() {
  downloadFile(`${fileBaseName()}_all.json`, JSON.stringify(appState, null, 2), "application/json");
}

function exportCsv() {
  const rows = [["打ち合わせ名", "日付", "時間", "可の人数", "総人数", "可の参加者"]];
  state.dates.forEach((date) => {
    times.forEach((time) => {
      const people = state.participants.filter((person) => getAvailability(person.id, date, time));
      rows.push([state.title || "無題の打ち合わせ", formatDate(date), time, people.length, state.participants.length, people.map((person) => person.name).join(" / ")]);
    });
  });
  const csv = `\ufeff${rows.map((row) => row.map(csvCell).join(",")).join("\r\n")}`;
  downloadFile(`${fileBaseName()}.csv`, csv, "text/csv;charset=utf-8");
}

function importJson(event) {
  const file = event.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.addEventListener("load", () => {
    try {
      const imported = JSON.parse(reader.result);
      if (imported?.meetings?.length) {
        appState = normalizeAppState(imported);
      } else if (Array.isArray(imported.dates) && Array.isArray(imported.participants)) {
        const meeting = normalizeMeeting({ id: crypto.randomUUID(), ...imported });
        appState = { activeMeetingId: meeting.id, meetings: [meeting] };
      } else {
        throw new Error("Invalid data");
      }
      syncActiveMeeting();
      selectedParticipantId = state.participants[0]?.id || null;
      ensureAvailabilityShape();
      persist();
      render();
    } catch {
      alert("読み込めないJSONファイルです。");
    } finally {
      event.target.value = "";
    }
  });
  reader.readAsText(file);
}

function downloadFile(filename, content, type) {
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

function csvCell(value) {
  return `"${String(value).replaceAll('"', '""')}"`;
}

function fileBaseName() {
  const name = state.title.trim() || "schedule";
  return name.replace(/[\\/:*?"<>|]/g, "_");
}

function escapeHtml(value) {
  return value.replace(/[&<>"']/g, (char) => {
    const entities = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#039;" };
    return entities[char];
  });
}