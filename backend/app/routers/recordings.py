from fastapi import (
    APIRouter,
    Depends,
    HTTPException,
    status,
    UploadFile,
    File
)
from fastapi.staticfiles import StaticFiles
import os
import uuid
import shutil

from sqlalchemy.orm import Session

from app.database import get_db
from app.models import Recording, Meeting, User
from app.utils.dependencies import get_current_user


router = APIRouter(prefix="/recordings", tags=["Recordings"])


@router.post("/meetings/{meeting_id}/recordings")
def create_recording(
    meeting_id: int,
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    meeting = db.query(Meeting).filter(
        Meeting.id == meeting_id
    ).first()

    if not meeting:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Meeting not found"
        )

    role = current_user.role.strip().lower()

    if role == "admin":
        pass

    elif role == "teacher":
        if meeting.created_by != current_user.id:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="You can only add recordings to your own meetings"
            )

    else:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You do not have permission to create recordings"
        )

    # Create unique filename
    extension = os.path.splitext(file.filename)[1]

    filename = f"{uuid.uuid4()}{extension}"

    upload_dir = "recordings"

    os.makedirs(upload_dir, exist_ok=True)

    file_location = os.path.join(upload_dir, filename)

    # Save uploaded file
    with open(file_location, "wb") as buffer:
        shutil.copyfileobj(file.file, buffer)

    # Save recording metadata in database
    recording = Recording(
        meeting_id=meeting_id,
        file_path=file_location
    )

    db.add(recording)
    db.commit()
    db.refresh(recording)

    return {
        "message": "Recording created successfully",
        "recording": {
            "id": recording.id,
            "meeting_id": recording.meeting_id,
            "file_path": recording.file_path,
            "created_at": recording.created_at
        }
    }


@router.get("/meetings/{meeting_id}/recordings")
def get_meeting_recordings(
    meeting_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    meeting = db.query(Meeting).filter(
        Meeting.id == meeting_id
    ).first()

    if not meeting:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Meeting not found"
        )

    role = current_user.role.strip().lower()

    # Teachers can only view recordings of their own meetings
    if role == "teacher":
        if meeting.created_by != current_user.id:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="You can only view recordings of your own meetings"
            )

    # Students are allowed to view recordings
    elif role == "student":
        pass

    # Admins can view recordings for any meeting
    elif role == "admin":
        pass

    else:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You do not have permission to view recordings"
        )

    recordings = db.query(Recording).filter(
        Recording.meeting_id == meeting_id
    ).all()

    return {
        "meeting_id": meeting_id,
        "recordings": [
            {
                "id": recording.id,
                "file_path": recording.file_path,
                "created_at": recording.created_at
            }
            for recording in recordings
        ]
    }


@router.get("/{recording_id}")
def get_recording(
    recording_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    recording = db.query(Recording).filter(
        Recording.id == recording_id
    ).first()

    if not recording:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Recording not found"
        )

    meeting = db.query(Meeting).filter(
        Meeting.id == recording.meeting_id
    ).first()

    role = current_user.role.strip().lower()

    if role == "admin":
        pass

    elif role == "teacher":
        if meeting.created_by != current_user.id:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="You can only view recordings of your own meetings"
            )

    elif role == "student":
        pass

    else:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You do not have permission to view this recording"
        )

    return {
        "id": recording.id,
        "meeting_id": recording.meeting_id,
        "file_path": recording.file_path,
        "created_at": recording.created_at
    }


@router.delete("/{recording_id}")
def delete_recording(
    recording_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    recording = db.query(Recording).filter(
        Recording.id == recording_id
    ).first()

    if not recording:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Recording not found"
        )

    meeting = db.query(Meeting).filter(
        Meeting.id == recording.meeting_id
    ).first()

    role = current_user.role.strip().lower()

    if role == "admin":
        pass

    elif role == "teacher":
        if meeting.created_by != current_user.id:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="You can only delete recordings of your own meetings"
            )

    else:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You do not have permission to delete recordings"
        )

    # Delete physical recording file
    if os.path.exists(recording.file_path):
        os.remove(recording.file_path)

    # Delete database record
    db.delete(recording)
    db.commit()

    return {
        "message": "Recording deleted successfully"
    }