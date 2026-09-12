// SmartMeet - Live Meeting WebRTC
(() => {

    const params = new URLSearchParams(window.location.search);
    const meetingId = params.get("meeting_id");

    // -----------------------------
    // DOM ELEMENTS
    // -----------------------------

    const localVideo =
        document.getElementById("localVideo");

    const remoteVideos =
        document.getElementById("remoteVideos");

    const enableMediaBtn =
        document.getElementById("enableMediaBtn");

    const micBtn =
        document.getElementById("micBtn");

    const cameraBtn =
        document.getElementById("cameraBtn");

    const leaveBtn =
        document.getElementById("leaveRoomBtn");

    const shareScreenBtn =
        document.getElementById("shareScreenBtn");

    // Recording controls
    const startRecordingBtn =
        document.getElementById("startRecordingBtn");

    const stopRecordingBtn =
        document.getElementById("stopRecordingBtn");

    const status =
        document.getElementById("roomStatus");

    const participantCount =
        document.getElementById("participantCount");


    // -----------------------------
    // CHECK MEETING ID
    // -----------------------------

    if (!meetingId) {

        setStatus("Meeting ID is missing.");

        return;
    }


    // -----------------------------
    // VARIABLES
    // -----------------------------

    let localStream = null;

    let socket = null;

    let currentRole = "student";

    const clientId =
        crypto.randomUUID();


    const peers = new Map();

    const remoteVideosMap =
        new Map();


    let micOn = true;

    let cameraOn = true;


    // -----------------------------
    // RECORDING VARIABLES
    // -----------------------------

    let mediaRecorder = null;

    let recordedChunks = [];


    // -----------------------------
    // SCREEN SHARE VARIABLES
    // -----------------------------

    let screenStream = null;

    let isSharingScreen = false;


    // -----------------------------
    // STATUS
    // -----------------------------

    function setStatus(message) {

        if (status) {
            status.textContent = message;
        }
    }


    // -----------------------------
    // PARTICIPANT COUNT
    // -----------------------------

    function updateParticipantCount() {

        if (participantCount) {

            participantCount.textContent =
                String(peers.size + 1);

        }
    }


    // -----------------------------
    // SEND WEBSOCKET MESSAGE
    // -----------------------------

    function send(message) {

        if (
            !socket ||
            socket.readyState !== WebSocket.OPEN
        ) {
            return;
        }


        socket.send(
            JSON.stringify({

                ...message,

                senderId: clientId

            })
        );
    }


    // =========================================================
    // REMOTE VIDEO
    // =========================================================

    function createRemoteVideo(
        peerId,
        stream
    ) {

        let wrapper =
            remoteVideosMap.get(peerId);


        if (!wrapper) {

            wrapper =
                document.createElement("div");

            wrapper.className =
                "video-card";


            const video =
                document.createElement("video");


            video.autoplay = true;

            video.playsInline = true;


            const label =
                document.createElement("div");


            label.className =
                "video-label";

            label.textContent =
                "Participant";


            wrapper.appendChild(video);

            wrapper.appendChild(label);


            remoteVideos.appendChild(
                wrapper
            );


            remoteVideosMap.set(
                peerId,
                wrapper
            );
        }


        const video =
            wrapper.querySelector("video");


        if (video.srcObject !== stream) {

            video.srcObject =
                stream;
        }
    }


    function removeRemoteVideo(peerId) {

        const wrapper =
            remoteVideosMap.get(peerId);


        if (wrapper) {
            wrapper.remove();
        }


        remoteVideosMap.delete(peerId);
    }


    // =========================================================
    // PEER CONNECTION
    // =========================================================

    function createPeer(peerId) {

        if (peers.has(peerId)) {

            return peers.get(peerId);
        }


        console.log(
            "Creating peer:",
            peerId
        );


        const pc =
            new RTCPeerConnection({

                iceServers: [

                    {
                        urls:
                            "stun:stun.l.google.com:19302"
                    },

                    {
                        urls:
                            "stun:stun1.l.google.com:19302"
                    }

                ]

            });


        // -----------------------------
        // ADD LOCAL TRACKS
        // -----------------------------

        if (localStream) {

            localStream
                .getTracks()
                .forEach(track => {

                    pc.addTrack(
                        track,
                        localStream
                    );

                });
        }


        // -----------------------------
        // ICE
        // -----------------------------

        pc.onicecandidate =
            event => {

                if (event.candidate) {

                    send({

                        type:
                            "candidate",

                        targetId:
                            peerId,

                        candidate:
                            event.candidate

                    });
                }
            };


        // -----------------------------
        // REMOTE TRACK
        // -----------------------------

        pc.ontrack =
            event => {

                console.log(
                    "Remote track received from:",
                    peerId
                );


                if (
                    event.streams &&
                    event.streams[0]
                ) {

                    createRemoteVideo(
                        peerId,
                        event.streams[0]
                    );


                    setStatus(
                        "Participant connected. Audio and video are active."
                    );
                }
            };


        // -----------------------------
        // CONNECTION STATE
        // -----------------------------

        pc.onconnectionstatechange =
            () => {

                console.log(
                    "Peer",
                    peerId,
                    "state:",
                    pc.connectionState
                );


                if (
                    pc.connectionState ===
                    "connected"
                ) {

                    setStatus(
                        "Live meeting connected. Audio and video are active."
                    );
                }


                if (
                    pc.connectionState ===
                        "failed" ||

                    pc.connectionState ===
                        "closed"
                ) {

                    closePeer(peerId);
                }
            };


        peers.set(
            peerId,
            pc
        );


        updateParticipantCount();


        return pc;
    }


    // -----------------------------
    // CLOSE PEER
    // -----------------------------

    function closePeer(peerId) {

        const pc =
            peers.get(peerId);


        if (pc) {
            pc.close();
        }


        peers.delete(peerId);


        removeRemoteVideo(
            peerId
        );


        updateParticipantCount();
    }


    // =========================================================
    // OFFER
    // =========================================================

    async function makeOffer(peerId) {

        try {

            console.log(
                "Creating offer for:",
                peerId
            );


            const pc =
                createPeer(peerId);


            const offer =
                await pc.createOffer();


            await pc.setLocalDescription(
                offer
            );


            send({

                type:
                    "offer",

                targetId:
                    peerId,

                offer:
                    pc.localDescription

            });


        } catch (error) {

            console.error(
                "Offer creation failed:",
                error
            );
        }
    }


    // =========================================================
    // RECEIVE OFFER
    // =========================================================

    async function handleOffer(message) {

        try {

            const peerId =
                message.senderId;


            console.log(
                "Received offer from:",
                peerId
            );


            const pc =
                createPeer(peerId);


            await pc.setRemoteDescription(

                new RTCSessionDescription(
                    message.offer
                )

            );


            const answer =
                await pc.createAnswer();


            await pc.setLocalDescription(
                answer
            );


            send({

                type:
                    "answer",

                targetId:
                    peerId,

                answer:
                    pc.localDescription

            });


        } catch (error) {

            console.error(
                "Offer handling failed:",
                error
            );
        }
    }


    // =========================================================
    // RECEIVE ANSWER
    // =========================================================

    async function handleAnswer(message) {

        try {

            const peerId =
                message.senderId;


            console.log(
                "Received answer from:",
                peerId
            );


            const pc =
                peers.get(peerId);


            if (!pc) {

                console.warn(
                    "Peer not found for answer:",
                    peerId
                );

                return;
            }


            await pc.setRemoteDescription(

                new RTCSessionDescription(
                    message.answer
                )

            );


        } catch (error) {

            console.error(
                "Answer handling failed:",
                error
            );
        }
    }


    // =========================================================
    // ICE CANDIDATE
    // =========================================================

    async function handleCandidate(message) {

        try {

            const pc =
                peers.get(
                    message.senderId
                );


            if (!pc) {
                return;
            }


            if (message.candidate) {

                await pc.addIceCandidate(

                    new RTCIceCandidate(
                        message.candidate
                    )

                );
            }


        } catch (error) {

            console.warn(
                "ICE candidate failed:",
                error
            );
        }
    }


    // =========================================================
    // WEBSOCKET
    // =========================================================

    async function connectWebSocket() {

        const wsBase =
            API_URL
                .replace(
                    "http://",
                    "ws://"
                )
                .replace(
                    "https://",
                    "wss://"
                );


        const wsUrl =
            `${wsBase}/ws/meetings/${meetingId}`;


        console.log(
            "Connecting WebSocket:",
            wsUrl
        );


        socket =
            new WebSocket(wsUrl);


        socket.onopen =
            () => {

                console.log(
                    "WebSocket connected"
                );


                setStatus(
                    "Connected to meeting. Waiting for participants..."
                );


                send({

                    type:
                        "join"

                });

            };


        socket.onmessage =
            async event => {

                try {

                    const message =
                        JSON.parse(
                            event.data
                        );


                    console.log(
                        "WebSocket message:",
                        message.type
                    );


                    if (
                        !message.senderId ||
                        message.senderId === clientId
                    ) {

                        return;
                    }


                    switch (
                        message.type
                    ) {

                        case "join":

                            await makeOffer(
                                message.senderId
                            );

                            break;


                        case "offer":

                            await handleOffer(
                                message
                            );

                            break;


                        case "answer":

                            await handleAnswer(
                                message
                            );

                            break;


                        case "candidate":

                            await handleCandidate(
                                message
                            );

                            break;


                        case "leave":

                            closePeer(
                                message.senderId
                            );

                            break;

                    }


                } catch (error) {

                    console.error(
                        "WebRTC message error:",
                        error
                    );
                }
            };


        socket.onerror =
            error => {

                console.error(
                    "WebSocket error:",
                    error
                );


                setStatus(
                    "Meeting server connection error."
                );
            };


        socket.onclose =
            () => {

                console.log(
                    "WebSocket disconnected"
                );


                setStatus(
                    "Meeting signaling disconnected."
                );
            };
    }


    // =========================================================
    // CAMERA + MICROPHONE
    // =========================================================

    async function enableMedia() {

        if (localStream) {
            return;
        }


        try {

            setStatus(
                "Requesting camera and microphone..."
            );


            localStream =
                await navigator.mediaDevices.getUserMedia({

                    video: true,

                    audio: true

                });


            localVideo.srcObject =
                localStream;


            micOn = true;

            cameraOn = true;


            enableMediaBtn.disabled =
                true;


            micBtn.disabled =
                false;


            cameraBtn.disabled =
                false;


            if (
                currentRole === "teacher" &&
                shareScreenBtn
            ) {

                shareScreenBtn.disabled =
                    false;
            }


            setStatus(
                "Camera and microphone enabled."
            );


            await connectWebSocket();


        } catch (error) {

            console.error(
                "Camera/microphone error:",
                error
            );


            setStatus(
                "Camera/microphone permission denied. Please allow camera and microphone."
            );
        }
    }


    // =========================================================
    // MIC
    // =========================================================

    function toggleMic() {

        if (!localStream) {
            return;
        }


        micOn =
            !micOn;


        localStream
            .getAudioTracks()
            .forEach(track => {

                track.enabled =
                    micOn;

            });


        micBtn.textContent =
            micOn
                ? "Mute Mic"
                : "Unmute Mic";
    }


    // =========================================================
    // CAMERA
    // =========================================================

    function toggleCamera() {

        if (!localStream) {
            return;
        }


        cameraOn =
            !cameraOn;


        localStream
            .getVideoTracks()
            .forEach(track => {

                track.enabled =
                    cameraOn;

            });


        cameraBtn.textContent =
            cameraOn
                ? "Camera Off"
                : "Camera On";
    }


    // =========================================================
    // RECORDING
    // =========================================================

    function showRecordingControls() {

        if (
            currentRole === "teacher"
        ) {

            startRecordingBtn.style.display =
                "inline-block";


            stopRecordingBtn.style.display =
                "inline-block";


            stopRecordingBtn.disabled =
                true;
        }
    }


    function startRecording() {

        if (
            currentRole !== "teacher"
        ) {
            return;
        }


        if (!localStream) {

            setStatus(
                "Please enable Camera & Mic before recording."
            );

            return;
        }


        if (
            mediaRecorder &&
            mediaRecorder.state ===
                "recording"
        ) {

            return;
        }


        recordedChunks =
            [];


        let options = {};


        if (
            MediaRecorder.isTypeSupported(
                "video/webm;codecs=vp9,opus"
            )
        ) {

            options.mimeType =
                "video/webm;codecs=vp9,opus";

        } else if (
            MediaRecorder.isTypeSupported(
                "video/webm;codecs=vp8,opus"
            )
        ) {

            options.mimeType =
                "video/webm;codecs=vp8,opus";

        } else {

            options.mimeType =
                "video/webm";
        }


        try {

            mediaRecorder =
                new MediaRecorder(
                    localStream,
                    options
                );


            mediaRecorder.ondataavailable =
                event => {

                    if (
                        event.data &&
                        event.data.size > 0
                    ) {

                        recordedChunks.push(
                            event.data
                        );
                    }
                };


            mediaRecorder.onstop =
                async () => {

                    await uploadRecording();

                };


            mediaRecorder.start(
                1000
            );


            startRecordingBtn.disabled =
                true;


            stopRecordingBtn.disabled =
                false;


            setStatus(
                "🔴 Recording is in progress..."
            );


            console.log(
                "Recording started"
            );


        } catch (error) {

            console.error(
                "Recording start failed:",
                error
            );


            setStatus(
                "Could not start recording."
            );
        }
    }


    function stopRecording() {

        if (!mediaRecorder) {
            return;
        }


        if (
            mediaRecorder.state !==
                "recording"
        ) {

            return;
        }


        mediaRecorder.stop();


        startRecordingBtn.disabled =
            false;


        stopRecordingBtn.disabled =
            true;


        setStatus(
            "Recording stopped. Saving recording..."
        );
    }


    async function uploadRecording() {

        if (
            recordedChunks.length === 0
        ) {

            setStatus(
                "No recording data was created."
            );

            return;
        }


        try {

            const blob =
                new Blob(
                    recordedChunks,
                    {
                        type:
                            "video/webm"
                    }
                );


            console.log(
                "Recording size:",
                blob.size
            );


            const formData =
                new FormData();


            formData.append(
                "file",
                blob,
                `meeting-${meetingId}.webm`
            );


            const token =
                getAccessToken();


            const response =
                await fetch(

                    `${API_URL}/recordings/meetings/${meetingId}/recordings`,

                    {

                        method:
                            "POST",

                        headers: {

                            Authorization:
                                `Bearer ${token}`

                        },

                        body:
                            formData

                    }

                );


            if (!response.ok) {

                const errorText =
                    await response.text();


                console.error(
                    "Recording upload failed:",
                    response.status,
                    errorText
                );


                throw new Error(
                    `Upload failed: ${response.status}`
                );
            }


            const result =
                await response.json();


            console.log(
                "Recording saved:",
                result
            );


            setStatus(
                "✅ Recording saved successfully."
            );


            recordedChunks =
                [];


        } catch (error) {

            console.error(
                "Recording upload error:",
                error
            );


            setStatus(
                "❌ Recording stopped, but saving failed."
            );
        }
    }


    // =========================================================
    // SCREEN SHARING
    // =========================================================

    async function toggleScreenShare() {

        if (
            currentRole !== "teacher"
        ) {

            setStatus(
                "Only the teacher can share the screen."
            );

            return;
        }


        try {

            // -----------------------------
            // STOP SCREEN SHARING
            // -----------------------------

            if (isSharingScreen) {

                if (screenStream) {

                    screenStream
                        .getTracks()
                        .forEach(track => {

                            track.stop();

                        });
                }


                screenStream =
                    null;


                isSharingScreen =
                    false;


                const cameraStream =
                    await navigator.mediaDevices.getUserMedia({

                        video: true,

                        audio: false

                    });


                const cameraTrack =
                    cameraStream
                        .getVideoTracks()[0];


                const oldVideoTrack =
                    localStream
                        .getVideoTracks()[0];


                if (oldVideoTrack) {

                    oldVideoTrack.stop();

                    localStream.removeTrack(
                        oldVideoTrack
                    );
                }


                localStream.addTrack(
                    cameraTrack
                );


                localVideo.srcObject =
                    localStream;


                // Send camera to students
                for (
                    const peerId
                    in Object.fromEntries(peers)
                ) {

                    const pc =
                        peers.get(peerId);


                    const sender =
                        pc
                            .getSenders()
                            .find(
                                s =>
                                    s.track &&
                                    s.track.kind ===
                                        "video"
                            );


                    if (sender) {

                        await sender.replaceTrack(
                            cameraTrack
                        );
                    }
                }


                shareScreenBtn.textContent =
                    "🖥️ Share Screen";


                setStatus(
                    "Camera restored."
                );


                return;
            }


            // -----------------------------
            // START SCREEN SHARING
            // -----------------------------

            screenStream =
                await navigator.mediaDevices.getDisplayMedia({

                    video: true,

                    audio: true

                });


            const screenTrack =
                screenStream
                    .getVideoTracks()[0];


            // Show screen on teacher
            localVideo.srcObject =
                screenStream;


            // Send screen to students
            for (
                const peerId
                in Object.fromEntries(peers)
            ) {

                const pc =
                    peers.get(peerId);


                const sender =
                    pc
                        .getSenders()
                        .find(
                            s =>
                                s.track &&
                                s.track.kind ===
                                    "video"
                        );


                if (sender) {

                    await sender.replaceTrack(
                        screenTrack
                    );
                }
            }


            isSharingScreen =
                true;


            shareScreenBtn.textContent =
                "🛑 Stop Sharing";


            setStatus(
                "🖥️ Your screen is being shared with participants."
            );


            // Browser Stop Sharing button
            screenTrack.onended =
                async () => {

                    if (
                        isSharingScreen
                    ) {

                        await toggleScreenShare();

                    }
                };


        } catch (error) {

            console.error(
                "Screen sharing failed:",
                error
            );


            setStatus(
                "Screen sharing cancelled."
            );
        }
    }


    // =========================================================
    // ATTENDANCE RECOVERY
    // =========================================================

    async function recoverPreviousAttendance() {

        const attendanceId =
            localStorage.getItem(
                `attendance_${meetingId}`
            );


        if (!attendanceId) {

            console.log(
                "No previous attendance session found."
            );

            return;
        }


        console.log(
            "Previous attendance found:",
            attendanceId
        );


        try {

            await apiRequest(

                `/attendance/${attendanceId}`,

                {
                    method:
                        "PUT"
                }

            );


            console.log(
                "Previous attendance closed successfully."
            );


            localStorage.removeItem(
                `attendance_${meetingId}`
            );


        } catch (error) {

            console.warn(
                "Could not recover previous attendance:",
                error
            );
        }
    }


    // =========================================================
    // LEAVE
    // =========================================================

    async function leaveMeeting() {

        // Stop screen sharing first
        if (isSharingScreen) {

            if (screenStream) {

                screenStream
                    .getTracks()
                    .forEach(track => {

                        track.stop();

                    });
            }

            screenStream =
                null;

            isSharingScreen =
                false;
        }


        // Stop recording if still active
        if (
            mediaRecorder &&
            mediaRecorder.state ===
                "recording"
        ) {

            mediaRecorder.stop();
        }


        send({

            type:
                "leave"

        });


        for (
            const peerId
            of peers.keys()
        ) {

            closePeer(
                peerId
            );
        }


        if (localStream) {

            localStream
                .getTracks()
                .forEach(track => {

                    track.stop();

                });


            localStream =
                null;
        }


        if (socket) {

            socket.close();

            socket =
                null;
        }


        const attendanceId =
            localStorage.getItem(
                `attendance_${meetingId}`
            );


        if (
            attendanceId &&
            typeof apiRequest ===
                "function"
        ) {

            try {

                await apiRequest(

                    `/attendance/${attendanceId}`,

                    {
                        method:
                            "PUT"
                    }

                );


                localStorage.removeItem(
                    `attendance_${meetingId}`
                );


            } catch (error) {

                console.error(
                    "Attendance leave failed:",
                    error
                );
            }
        }


        if (
            currentRole ===
                "teacher"
        ) {

            window.location.href =
                "teacher-dashboard.html";

        } else {

            window.location.href =
                "student-dashboard.html";
        }
    }


    // =========================================================
    // CURRENT USER
    // =========================================================

    async function loadCurrentUser() {

        try {

            // ---------------------------------
            // CLOSE OLD ATTENDANCE SESSION
            // ---------------------------------

            await recoverPreviousAttendance();


            // ---------------------------------
            // GET CURRENT USER
            // ---------------------------------

            const user =
                await apiRequest(
                    "/auth/me"
                );


            currentRole =
                (
                    user.role ||
                    "student"
                ).toLowerCase();


            console.log(
                "Current role:",
                currentRole
            );


            // ---------------------------------
            // TEACHER RECORDING CONTROLS
            // ---------------------------------

            showRecordingControls();


            // ---------------------------------
            // TEACHER SCREEN SHARE
            // ---------------------------------

            if (
                currentRole ===
                    "teacher" &&
                shareScreenBtn
            ) {

                shareScreenBtn.style.display =
                    "inline-block";


                shareScreenBtn.disabled =
                    true;

            } else if (
                shareScreenBtn
            ) {

                shareScreenBtn.style.display =
                    "none";
            }


        } catch (error) {

            console.error(
                "Could not load current user:",
                error
            );
        }
    }


    // =========================================================
    // EVENTS
    // =========================================================

    enableMediaBtn?.addEventListener(
        "click",
        enableMedia
    );


    micBtn?.addEventListener(
        "click",
        toggleMic
    );


    cameraBtn?.addEventListener(
        "click",
        toggleCamera
    );


    shareScreenBtn?.addEventListener(
        "click",
        toggleScreenShare
    );


    leaveBtn?.addEventListener(
        "click",
        leaveMeeting
    );


    startRecordingBtn?.addEventListener(
        "click",
        startRecording
    );


    stopRecordingBtn?.addEventListener(
        "click",
        stopRecording
    );


    // -----------------------------
    // INITIALIZE
    // -----------------------------

    updateParticipantCount();


    loadCurrentUser();

})();