console.log("SmartMeet frontend loaded successfully.");

const API = window.API_URL || "http://127.0.0.1:8000";

function token() {
    return localStorage.getItem("access_token") || sessionStorage.getItem("access_token");
}

function authOrLogin() {
    if (!token()) {
        window.location.href = "login.html";
        return false;
    }
    return true;
}

function esc(value) {
    return String(value ?? "")
        .replaceAll("&", "&amp;")
        .replaceAll("<", "&lt;")
        .replaceAll(">", "&gt;")
        .replaceAll('"', "&quot;")
        .replaceAll("'", "&#039;");
}

function formatDate(value) {
    if (!value) return "—";
    const d = new Date(value);
    if (Number.isNaN(d.getTime())) return value;
    return d.toLocaleDateString(undefined, { day: "2-digit", month: "short", year: "numeric" });
}

function formatTime(value) {
    if (!value) return "—";
    const d = new Date(value);
    if (Number.isNaN(d.getTime())) return value;
    return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

function meetingDescription(meeting) {
    return meeting.description || "";
}

// Password show/hide
const passwordInput = document.getElementById("password");
const togglePassword = document.getElementById("togglePassword");
if (passwordInput && togglePassword) {
    togglePassword.addEventListener("click", () => {
        const hidden = passwordInput.type === "password";
        passwordInput.type = hidden ? "text" : "password";
        togglePassword.textContent = hidden ? "🙈" : "👁";
    });
}

// -----------------------------
// CREATE MEETING
// -----------------------------
const meetingForm = document.getElementById("meetingForm");
if (meetingForm) {
    meetingForm.addEventListener("submit", async (event) => {
        event.preventDefault();
        if (!authOrLogin()) return;

        const message = document.getElementById("meetingMessage");
        const title = document.getElementById("meetingTitle").value.trim();
        const subject = document.getElementById("subject").value.trim();
        const date = document.getElementById("meetingDate").value;
        const start = document.getElementById("startTime").value;
        const end = document.getElementById("endTime").value;
        const group = document.getElementById("studentGroup").value;
        const recording = document.getElementById("enableRecording")?.checked ?? true;
        const ai = document.getElementById("enableAI")?.checked ?? false;

        if (!title || !subject || !date || !start || !end || !group) {
            message.textContent = "Please fill in all required fields.";
            message.className = "mt-3 text-danger";
            return;
        }
        if (start >= end) {
            message.textContent = "End time must be after start time.";
            message.className = "mt-3 text-danger";
            return;
        }

        message.textContent = "Creating meeting...";
        message.className = "mt-3 text-info";

        try {
            const created = await apiRequest("/meetings", {
                method: "POST",
                body: JSON.stringify({
                    title,
                    description: `${subject} | Class: ${group} | Recording: ${recording ? "enabled" : "disabled"} | AI: ${ai ? "enabled" : "disabled"}`,
                    scheduled_at: `${date}T${start}:00`
                })
            });

            message.textContent = `Meeting #${created.id} created successfully.`;
            message.className = "mt-3 text-success";
            setTimeout(() => {
                window.location.href = "teacher-meetings.html";
            }, 700);
        } catch (error) {
            message.textContent = error.message;
            message.className = "mt-3 text-danger";
        }
    });
}

// -----------------------------
// TEACHER MEETINGS
// -----------------------------
async function loadTeacherMeetings() {
    const tbody = document.getElementById("teacherMeetingsBody");
    if (!tbody) return;
    if (!authOrLogin()) return;

    try {
        const meetings = await apiRequest("/meetings");
        tbody.innerHTML = "";

        if (!meetings.length) {
            tbody.innerHTML = `<tr><td colspan="8" class="text-center text-muted">No meetings created yet.</td></tr>`;
            return;
        }

        for (const meeting of meetings) {
            let recordingCount = 0;
            try {
                const r = await apiRequest(`/recordings/meetings/${meeting.id}/recordings`);
                recordingCount = (r.recordings || []).length;
            } catch (_) {}

            const row = document.createElement("tr");
            row.innerHTML = `
                <td><strong>${meeting.id}</strong></td>
                <td>${esc(meeting.title)}</td>
                <td>${formatDate(meeting.scheduled_at)}</td>
                <td>${formatTime(meeting.scheduled_at)}</td>
                <td>—</td>
                <td><span class="badge ${recordingCount ? "bg-success" : "bg-secondary"}">${recordingCount ? recordingCount + " Saved" : "Not Recorded"}</span></td>
                <td><span class="badge bg-primary">Scheduled</span></td>
                <td class="d-flex gap-1">
                    <a class="btn btn-sm btn-success" href="recordings.html?meeting_id=${meeting.id}">Open</a>
                    <a class="btn btn-sm btn-outline-primary" href="attendance.html?meeting_id=${meeting.id}">Attendance</a>
                </td>`;
            tbody.appendChild(row);
        }
    } catch (error) {
        tbody.innerHTML = `<tr><td colspan="8" class="text-danger">${esc(error.message)}</td></tr>`;
    }
}

// -----------------------------
// STUDENT DASHBOARD
// -----------------------------
async function loadStudentMeetings() {
    const tbody = document.getElementById("studentMeetingsBody");
    if (!tbody) return;
    if (!authOrLogin()) return;

    try {
        const meetings = await apiRequest("/meetings");
        tbody.innerHTML = "";

        if (!meetings.length) {
            tbody.innerHTML = `<tr><td colspan="6" class="text-center text-muted">No meetings available.</td></tr>`;
            return;
        }

        meetings.forEach(meeting => {
            const row = document.createElement("tr");
            row.innerHTML = `
                <td><strong>${esc(meeting.title)}</strong></td>
                <td>Teacher</td>
                <td>${formatDate(meeting.scheduled_at)}</td>
                <td>${formatTime(meeting.scheduled_at)}</td>
                <td>—</td>
                <td><a class="btn btn-sm btn-primary" href="join-meeting.html?meeting_id=${meeting.id}">Join</a></td>`;
            tbody.appendChild(row);
        });
    } catch (error) {
        tbody.innerHTML = `<tr><td colspan="6" class="text-danger">${esc(error.message)}</td></tr>`;
    }
}

// -----------------------------
// JOIN MEETING / ATTENDANCE
// -----------------------------
async function joinMeetingById(meetingId) {
    const message = document.getElementById("joinMessage");
    if (!meetingId) {
        if (message) message.textContent = "Enter a valid numeric meeting ID.";
        return;
    }
    if (!authOrLogin()) return;

    try {
        const user = await apiRequest("/auth/me");
        if ((user.role || "").toLowerCase() !== "student") {
            window.location.href = `recordings.html?meeting_id=${encodeURIComponent(meetingId)}`;
            return;
        }

        message.textContent = "Joining meeting...";
        const result = await apiRequest(`/attendance/meetings/${meetingId}/attendance`, { method: "POST" });
        localStorage.setItem(`attendance_${meetingId}`, String(result.attendance.id));
        window.location.href = `meeting-room.html?meeting_id=${encodeURIComponent(meetingId)}`;
    } catch (error) {
        if (message) {
            message.textContent = error.message;
            message.className = "mt-3 text-danger";
        }
    }
}

window.joinMeeting = () => {
    const input = document.getElementById("meetingId");
    joinMeetingById(input?.value.trim());
};
window.quickJoin = (id) => joinMeetingById(id);

const joinInput = document.getElementById("meetingId");
if (joinInput) {
    const q = new URLSearchParams(location.search).get("meeting_id");
    if (q) joinInput.value = q;
}

// -----------------------------
// MEETING ROOM (student local media + leave attendance)
// -----------------------------
const meetingRoomVideo = document.getElementById("meetingRoomVideo");
if (meetingRoomVideo) {
    const meetingId = new URLSearchParams(location.search).get("meeting_id");
    let localStream = null;
    const status = document.getElementById("roomStatus");

    document.getElementById("enableMediaBtn")?.addEventListener("click", async () => {
        try {
            localStream = await navigator.mediaDevices.getUserMedia({ video: true, audio: true });
            meetingRoomVideo.srcObject = localStream;
            status.textContent = "Camera and microphone enabled. Waiting for live meeting connection.";
        } catch (e) {
            status.textContent = "Camera/microphone permission denied.";
        }
    });

    document.getElementById("leaveRoomBtn")?.addEventListener("click", async () => {
        const attendanceId = localStorage.getItem(`attendance_${meetingId}`);
        try {
            if (attendanceId) {
                await apiRequest(`/attendance/${attendanceId}`, { method: "PUT" });
                localStorage.removeItem(`attendance_${meetingId}`);
            }
        } catch (e) {
            console.error(e);
        }
        localStream?.getTracks().forEach(t => t.stop());
        window.location.href = "student-dashboard.html";
    });
}

// -----------------------------
// RECORDING PAGE
// -----------------------------
const recordingPage = document.getElementById("recordingPage");
if (recordingPage) {
    let meetingId = new URLSearchParams(location.search).get("meeting_id");
    const preview = document.getElementById("preview");
    const cameraBtn = document.getElementById("cameraBtn");
    const screenBtn = document.getElementById("screenBtn");
    const startBtn = document.getElementById("startBtn");
    const stopBtn = document.getElementById("stopBtn");
    const status = document.getElementById("recordingStatus");
    const list = document.getElementById("recordingsList");
    const meetingSelect = document.getElementById("recordingMeetingSelect");
    let cameraStream = null, screenStream = null, recorder = null, chunks = [];
    let canvas, ctx, canvasStream, animationId;

    function setMeeting(id, updateUrl = true) {
        meetingId = id ? String(id) : null;
        if (meetingSelect) meetingSelect.value = meetingId || "";
        if (updateUrl && meetingId) {
            history.replaceState({}, "", `recordings.html?meeting_id=${encodeURIComponent(meetingId)}`);
        }
    }

    async function loadMeetingOptions() {
        if (!authOrLogin()) return;
        try {
            const meetings = await apiRequest("/meetings");
            if (!meetingSelect) return;
            meetingSelect.innerHTML = `<option value="">Select a meeting</option>`;
            meetings.forEach(m => {
                const option = document.createElement("option");
                option.value = m.id;
                option.textContent = `#${m.id} — ${m.title} — ${formatDate(m.scheduled_at)}`;
                meetingSelect.appendChild(option);
            });
            if (meetingId && meetings.some(m => String(m.id) === String(meetingId))) {
                meetingSelect.value = meetingId;
            } else if (meetings.length === 1) {
                setMeeting(meetings[0].id, false);
            } else {
                meetingId = null;
            }
        } catch (e) {
            if (meetingSelect) meetingSelect.innerHTML = `<option value="">Could not load meetings</option>`;
            status.textContent = `Could not load meetings: ${e.message}`;
        }
    }

    meetingSelect?.addEventListener("change", async () => {
        setMeeting(meetingSelect.value);
        await loadRecordings();
    });

    async function loadRecordings() {
        if (!meetingId || !authOrLogin()) {
            if (list && !meetingId) list.innerHTML = `<p class="text-muted">Select a meeting to view its recordings.</p>`;
            return;
        }
        try {
            const data = await apiRequest(`/recordings/meetings/${meetingId}/recordings`);
            list.innerHTML = "";
            const recordings = data.recordings || [];
            if (!recordings.length) {
                list.innerHTML = `<p class="text-muted">No recordings saved for this meeting.</p>`;
                return;
            }
            recordings.forEach(r => {
                const filename = String(r.file_path).split("\\").pop().split("/").pop();
                const card = document.createElement("div");
                card.className = "card mb-3 shadow-sm";
                card.innerHTML = `
                    <div class="card-body">
                        <div class="d-flex justify-content-between align-items-center mb-2">
                            <strong>Recording #${r.id}</strong>
                            <button class="btn btn-sm btn-outline-danger delete-recording" data-id="${r.id}">Delete</button>
                        </div>
                        <small class="text-muted d-block mb-2">${formatDate(r.created_at)} ${formatTime(r.created_at)}</small>
                        <video controls class="w-100" src="${API}/recording-files/${encodeURIComponent(filename)}"></video>
                    </div>`;
                list.appendChild(card);
            });
            list.querySelectorAll(".delete-recording").forEach(btn => btn.addEventListener("click", async () => {
                if (!confirm("Delete this recording?")) return;
                try { await apiRequest(`/recordings/${btn.dataset.id}`, { method: "DELETE" }); await loadRecordings(); }
                catch (e) { alert(e.message); }
            }));
        } catch (e) {
            list.innerHTML = `<p class="text-danger">${esc(e.message)}</p>`;
        }
    }

    cameraBtn?.addEventListener("click", async () => {
        if (!meetingId) { status.textContent = "Select a meeting first."; return; }
        try {
            cameraStream = await navigator.mediaDevices.getUserMedia({ video: true, audio: true });
            preview.srcObject = cameraStream;
            startBtn.disabled = false;
            status.textContent = "Camera and microphone enabled.";
            cameraBtn.disabled = true;
        } catch (e) { status.textContent = "Camera/microphone permission denied."; }
    });

    screenBtn?.addEventListener("click", async () => {
        if (!meetingId) { status.textContent = "Select a meeting first."; return; }
        try {
            screenStream = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: false });
            preview.srcObject = screenStream;
            screenBtn.disabled = true;
            status.textContent = "Screen sharing enabled.";
            screenStream.getVideoTracks()[0].addEventListener("ended", () => {
                screenStream = null;
                preview.srcObject = cameraStream;
                screenBtn.disabled = false;
                status.textContent = "Screen sharing stopped.";
            });
        } catch (e) { status.textContent = "Screen sharing cancelled."; }
    });

    startBtn?.addEventListener("click", () => {
        if (!meetingId) { status.textContent = "Select a meeting first."; return; }
        if (!cameraStream || !screenStream) {
            status.textContent = "Enable Camera & Mic and Share Screen first.";
            return;
        }
        canvas = document.createElement("canvas");
        canvas.width = 1280; canvas.height = 720;
        ctx = canvas.getContext("2d");
        const screenVideo = document.createElement("video");
        const cameraVideo = document.createElement("video");
        screenVideo.srcObject = screenStream; cameraVideo.srcObject = cameraStream;
        screenVideo.muted = true; cameraVideo.muted = true;
        screenVideo.play(); cameraVideo.play();
        const draw = () => {
            ctx.drawImage(screenVideo, 0, 0, 1280, 720);
            ctx.drawImage(cameraVideo, 1010, 565, 240, 135);
            animationId = requestAnimationFrame(draw);
        };
        draw();
        canvasStream = canvas.captureStream(30);
        cameraStream.getAudioTracks().forEach(t => canvasStream.addTrack(t));
        chunks = [];
        recorder = new MediaRecorder(canvasStream, { mimeType: "video/webm" });
        recorder.ondataavailable = e => { if (e.data.size) chunks.push(e.data); };
        recorder.onstart = () => { status.textContent = "Recording..."; startBtn.disabled = true; stopBtn.disabled = false; };
        recorder.onstop = async () => {
            cancelAnimationFrame(animationId);
            stopBtn.disabled = true;
            const blob = new Blob(chunks, { type: "video/webm" });
            status.textContent = "Uploading recording...";
            const form = new FormData();
            form.append("file", blob, `smartmeet-recording-${Date.now()}.webm`);
            try {
                if (!meetingId) throw new Error("Select a meeting first.");
                await apiRequest(`/recordings/meetings/${meetingId}/recordings`, { method: "POST", body: form });
                status.textContent = "Recording saved successfully in the backend.";
                startBtn.disabled = false;
                await loadRecordings();
            } catch (e) {
                status.textContent = `Upload failed: ${e.message}`;
                startBtn.disabled = false;
            }
        };
        recorder.start();
    });

    stopBtn?.addEventListener("click", () => {
        if (recorder?.state === "recording") recorder.stop();
    });

    (async () => {
        await loadMeetingOptions();
        await loadRecordings();
    })();
}

// -----------------------------
// ATTENDANCE PAGE
// -----------------------------
const attendanceBody = document.getElementById("attendanceBody");
if (attendanceBody) {
    const select = document.getElementById("attendanceMeetingSelect");
    const meetingIdFromUrl = new URLSearchParams(location.search).get("meeting_id");
    async function loadAttendanceMeetings() {
        if (!authOrLogin()) return;
        try {
            const meetings = await apiRequest("/meetings");
            select.innerHTML = meetings.map(m => `<option value="${m.id}">${esc(m.title)} — ${formatDate(m.scheduled_at)}</option>`).join("");
            if (meetingIdFromUrl) select.value = meetingIdFromUrl;
            await loadAttendance();
        } catch (e) { attendanceBody.innerHTML = `<tr><td colspan="7" class="text-danger">${esc(e.message)}</td></tr>`; }
    }
    async function loadAttendance() {
        const id = select.value;
        if (!id) return;
        try {
            const data = await apiRequest(`/attendance/meetings/${id}/attendance`);
            attendanceBody.innerHTML = "";
            const rows = data.attendance || [];
            if (!rows.length) { attendanceBody.innerHTML = `<tr><td colspan="7" class="text-center text-muted">No attendance yet.</td></tr>`; return; }
            rows.forEach(a => {
                const start = a.joined_at ? new Date(a.joined_at) : null;
                const end = a.left_at ? new Date(a.left_at) : null;
                const mins = start && end ? Math.max(0, Math.round((end-start)/60000)) : null;
                const tr = document.createElement("tr");
                tr.innerHTML = `<td>${a.user_id}</td><td>User ${a.user_id}</td><td>${start ? start.toLocaleTimeString([], {hour:"2-digit",minute:"2-digit"}) : "—"}</td><td>${end ? end.toLocaleTimeString([], {hour:"2-digit",minute:"2-digit"}) : "—"}</td><td>${mins === null ? "Active" : mins + " min"}</td><td>—</td><td><span class="badge ${end ? "bg-success" : "bg-warning text-dark"}">${end ? "Present" : "Active"}</span></td>`;
                attendanceBody.appendChild(tr);
            });
        } catch (e) { attendanceBody.innerHTML = `<tr><td colspan="7" class="text-danger">${esc(e.message)}</td></tr>`; }
    }
    select?.addEventListener("change", loadAttendance);
    loadAttendanceMeetings();
}

loadTeacherMeetings();
loadStudentMeetings();


// Existing UI controls preserved from the original frontend
const micButton = document.getElementById("micButton");
const cameraButton = document.getElementById("cameraButton");

if (micButton) {

    let micOn = true;

    micButton.addEventListener("click", function () {

        micOn = !micOn;

        if (micOn) {
            micButton.textContent = "🎤";
            micButton.title = "Mute microphone";
        } else {
            micButton.textContent = "🔇";
            micButton.title = "Unmute microphone";
        }

    });
}


if (cameraButton) {

    let cameraOn = true;

    cameraButton.addEventListener("click", function () {

        cameraOn = !cameraOn;

        if (cameraOn) {
            cameraButton.textContent = "📹";
            cameraButton.title = "Turn off camera";
        } else {
            cameraButton.textContent = "🚫";
            cameraButton.title = "Turn on camera";
        }

    });
}

// ==============================
// Leave Meeting
// ==============================

const leaveMeetingButton =
    document.getElementById("leaveMeetingButton");

if (leaveMeetingButton) {

    leaveMeetingButton.addEventListener("click", function () {

        const confirmLeave =
            confirm("Are you sure you want to leave the meeting?");

        if (confirmLeave) {
            window.location.href = "student-dashboard.html";
        }

    });
}


// ===============================
// Teacher Management
// ===============================

const addTeacherButton = document.getElementById("addTeacherButton");
const addTeacherForm = document.getElementById("addTeacherForm");
const cancelTeacherButton = document.getElementById("cancelTeacherButton");

if (addTeacherButton && addTeacherForm) {

    addTeacherButton.addEventListener("click", function () {

        addTeacherForm.style.display = "block";

        addTeacherButton.style.display = "none";

    });

}

if (cancelTeacherButton && addTeacherForm && addTeacherButton) {

    cancelTeacherButton.addEventListener("click", function () {

        addTeacherForm.style.display = "none";

        addTeacherButton.style.display = "block";

    });

}
// ===============================
// Add / Update Teacher
// ===============================

const teacherForm = document.getElementById("teacherForm");
const teacherTableBody = document.getElementById("teacherTableBody");
const teacherMessage = document.getElementById("teacherMessage");

let editingRow = null;

if (teacherForm) {

    teacherForm.addEventListener("submit", function (event) {

        event.preventDefault();

        const name =
            document.getElementById("teacherName").value.trim();

        const email =
            document.getElementById("teacherEmail").value.trim();

        const department =
            document.getElementById("teacherDepartment").value.trim();

        const status =
            document.getElementById("teacherStatus").value;


        // Check required fields
        if (name === "" || email === "" || department === "") {

            teacherMessage.textContent =
                "Please fill in all fields.";

            teacherMessage.className =
                "mt-3 text-danger";

            return;
        }


        // ===============================
        // UPDATE EXISTING TEACHER
        // ===============================

        if (editingRow) {

            editingRow.cells[1].textContent = name;

            editingRow.cells[2].textContent = email;

            editingRow.cells[3].textContent = department;

            editingRow.cells[4].innerHTML = `
                <span class="badge ${
                    status === "Active"
                        ? "bg-success"
                        : "bg-secondary"
                }">
                    ${status}
                </span>
            `;

            teacherMessage.textContent =
                "Teacher updated successfully!";

            teacherMessage.className =
                "mt-3 text-success";

            editingRow = null;

        }


        // ===============================
        // ADD NEW TEACHER
        // ===============================

        else {

            const teacherCount =
                teacherTableBody.rows.length + 1;

            const teacherId =
                "T" + String(teacherCount).padStart(3, "0");

            const newRow =
                document.createElement("tr");

            newRow.innerHTML = `
                <td>${teacherId}</td>

                <td>${name}</td>

                <td>${email}</td>

                <td>${department}</td>

                <td>
                    <span class="badge ${
                        status === "Active"
                            ? "bg-success"
                            : "bg-secondary"
                    }">
                        ${status}
                    </span>
                </td>

                <td>
                    <button class="btn btn-sm btn-outline-primary">
                        Edit
                    </button>

                    <button class="btn btn-sm btn-outline-danger">
                        Delete
                    </button>
                </td>
            `;

            teacherTableBody.appendChild(newRow);

            teacherMessage.textContent =
                "Teacher added successfully!";

            teacherMessage.className =
                "mt-3 text-success";
        }


        // Clear form
        teacherForm.reset();

        // Close form
        addTeacherForm.style.display = "none";

        // Show Add Teacher button
        addTeacherButton.style.display = "block";

        // Change button back
        teacherForm.querySelector(
            "button[type='submit']"
        ).textContent = "Add Teacher";

    });

}

// ===============================
// Delete Teacher
// ===============================

if (teacherTableBody) {

    teacherTableBody.addEventListener("click", function (event) {

        if (event.target.classList.contains("btn-outline-danger")) {

            const row = event.target.closest("tr");

            const teacherName = row.cells[1].textContent;

            const confirmDelete = confirm(
                "Are you sure you want to delete " + teacherName + "?"
            );

            if (confirmDelete) {

                row.remove();

            }

        }

    });

}



// ===============================
// Edit Teacher
// ===============================



if (teacherTableBody) {

    teacherTableBody.addEventListener("click", function (event) {

        if (event.target.classList.contains("btn-outline-primary")) {

            editingRow = event.target.closest("tr");

            // Get existing teacher details
            const name = editingRow.cells[1].textContent.trim();
            const email = editingRow.cells[2].textContent.trim();
            const department = editingRow.cells[3].textContent.trim();
            const status = editingRow.cells[4].textContent.trim();

            // Open form
            addTeacherForm.style.display = "block";
            addTeacherButton.style.display = "none";

            // Fill form
            document.getElementById("teacherName").value = name;
            document.getElementById("teacherEmail").value = email;
            document.getElementById("teacherDepartment").value = department;
            document.getElementById("teacherStatus").value = status;

            // Change button text
            teacherForm.querySelector("button[type='submit']").textContent = "Update Teacher";

        }

    });

}


// ===============================
// Student Management - Form
// ===============================

const addStudentButton =
    document.getElementById("addStudentButton");

const addStudentForm =
    document.getElementById("addStudentForm");

const cancelStudentButton =
    document.getElementById("cancelStudentButton");


if (addStudentButton && addStudentForm) {

    addStudentButton.addEventListener("click", function () {

        addStudentForm.style.display = "block";

        addStudentButton.style.display = "none";

    });

}


if (cancelStudentButton && addStudentForm && addStudentButton) {

    cancelStudentButton.addEventListener("click", function () {

        addStudentForm.style.display = "none";

        addStudentButton.style.display = "block";

    });

}

// ===============================
// Add Student
// ===============================

const studentForm =
    document.getElementById("studentForm");

const studentTableBody =
    document.getElementById("studentTableBody");

const studentMessage =
    document.getElementById("studentMessage");


if (studentForm) {

    studentForm.addEventListener("submit", function (event) {

        event.preventDefault();


        const name =
            document.getElementById("studentName").value.trim();

        const email =
            document.getElementById("studentEmail").value.trim();

        const course =
            document.getElementById("studentCourse").value.trim();

        const year =
            document.getElementById("studentYear").value;

        const status =
            document.getElementById("studentStatus").value;


        // Check required fields

        if (
            name === "" ||
            email === "" ||
            course === "" ||
            year === ""
        ) {

            studentMessage.textContent =
                "Please fill in all fields.";

            studentMessage.className =
                "mt-3 text-danger";

            return;

        }


        // Generate Student ID

        const studentCount =
            studentTableBody.rows.length + 1;

        const studentId =
            "S" + String(studentCount).padStart(3, "0");


        // Create new row

        const newRow =
            document.createElement("tr");


        newRow.innerHTML = `

            <td>${studentId}</td>

            <td>${name}</td>

            <td>${email}</td>

            <td>${course}</td>

            <td>${year}</td>

            <td>

                <span class="badge ${
                    status === "Active"
                        ? "bg-success"
                        : "bg-secondary"
                }">

                    ${status}

                </span>

            </td>

            <td>

                <button
                    class="btn btn-sm btn-outline-primary">

                    Edit

                </button>

                <button
                    class="btn btn-sm btn-outline-danger">

                    Delete

                </button>

            </td>

        `;


        // Add student to table

        studentTableBody.appendChild(newRow);


        // Success message

        studentMessage.textContent =
            "Student added successfully!";

        studentMessage.className =
            "mt-3 text-success";


        // Clear form

        studentForm.reset();


        // Close form

        addStudentForm.style.display = "none";

        addStudentButton.style.display = "block";

    });

}

// ===============================
// Delete Student
// ===============================

if (studentTableBody) {

    studentTableBody.addEventListener("click", function (event) {

        if (event.target.classList.contains("btn-outline-danger")) {

            const row = event.target.closest("tr");

            const studentName =
                row.cells[1].textContent.trim();

            const confirmDelete =
                confirm(
                    "Are you sure you want to delete " +
                    studentName +
                    "?"
                );

            if (confirmDelete) {

                row.remove();

            }

        }

    });

}
// ===============================
// Edit Student
// ===============================

let editingStudentRow = null;

if (studentTableBody) {

    studentTableBody.addEventListener("click", function (event) {

        if (
            event.target.classList.contains(
                "btn-outline-primary"
            )
        ) {

            editingStudentRow =
                event.target.closest("tr");


            // Get existing student details

            const name =
                editingStudentRow.cells[1].textContent.trim();

            const email =
                editingStudentRow.cells[2].textContent.trim();

            const course =
                editingStudentRow.cells[3].textContent.trim();

            const year =
                editingStudentRow.cells[4].textContent.trim();

            const status =
                editingStudentRow.cells[5].textContent.trim();


            // Open form

            addStudentForm.style.display = "block";

            addStudentButton.style.display = "none";


            // Fill form

            document.getElementById(
                "studentName"
            ).value = name;

            document.getElementById(
                "studentEmail"
            ).value = email;

            document.getElementById(
                "studentCourse"
            ).value = course;

            document.getElementById(
                "studentYear"
            ).value = year;

            document.getElementById(
                "studentStatus"
            ).value = status;


            // Change button text

            studentForm.querySelector(
                "button[type='submit']"
            ).textContent = "Update Student";

        }

    });

}
// ===============================
// Update Student
// ===============================

if (studentForm) {

    studentForm.addEventListener("submit", function (event) {

        if (!editingStudentRow) {
            return;
        }

        event.preventDefault();

        const name =
            document.getElementById("studentName").value.trim();

        const email =
            document.getElementById("studentEmail").value.trim();

        const course =
            document.getElementById("studentCourse").value.trim();

        const year =
            document.getElementById("studentYear").value;

        const status =
            document.getElementById("studentStatus").value;


        if (
            name === "" ||
            email === "" ||
            course === "" ||
            year === ""
        ) {

            studentMessage.textContent =
                "Please fill in all fields.";

            studentMessage.className =
                "mt-3 text-danger";

            return;
        }


        // Update table row

        editingStudentRow.cells[1].textContent = name;

        editingStudentRow.cells[2].textContent = email;

        editingStudentRow.cells[3].textContent = course;

        editingStudentRow.cells[4].textContent = year;

        editingStudentRow.cells[5].innerHTML = `
            <span class="badge ${
                status === "Active"
                    ? "bg-success"
                    : "bg-secondary"
            }">
                ${status}
            </span>
        `;


        // Success message

        studentMessage.textContent =
            "Student updated successfully!";

        studentMessage.className =
            "mt-3 text-success";


        // Reset

        editingStudentRow = null;

        studentForm.reset();

        addStudentForm.style.display = "none";

        addStudentButton.style.display = "block";

        studentForm.querySelector(
            "button[type='submit']"
        ).textContent = "Add Student";

    });

}