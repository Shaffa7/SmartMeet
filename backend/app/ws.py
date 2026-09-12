from fastapi import APIRouter, WebSocket, WebSocketDisconnect

router = APIRouter()

meeting_connections = {}


@router.websocket("/ws/meetings/{meeting_id}")
async def meeting_websocket(
    websocket: WebSocket,
    meeting_id: int
):
    await websocket.accept()

    if meeting_id not in meeting_connections:
        meeting_connections[meeting_id] = []

    connections = meeting_connections[meeting_id]

    # Add new participant
    connections.append(websocket)

    try:
        # Tell existing participants that someone joined
        join_message = {
            "type": "participant_joined"
        }

        for connection in connections:
            if connection != websocket:
                try:
                    await connection.send_json(join_message)
                except Exception:
                    pass

        while True:

            message = await websocket.receive_text()

            # Forward signaling message to everyone else
            for connection in list(connections):

                if connection != websocket:

                    try:
                        await connection.send_text(message)
                    except Exception:
                        pass

    except WebSocketDisconnect:

        if meeting_id in meeting_connections:

            if websocket in meeting_connections[meeting_id]:
                meeting_connections[meeting_id].remove(websocket)

            # Tell remaining participants that someone left
            leave_message = {
                "type": "participant_left"
            }

            for connection in list(meeting_connections[meeting_id]):
                try:
                    await connection.send_json(leave_message)
                except Exception:
                    pass

            if not meeting_connections[meeting_id]:
                del meeting_connections[meeting_id]