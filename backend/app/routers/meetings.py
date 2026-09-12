from datetime import date
from datetime import datetime

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from sqlalchemy import func

from app.database import get_db
from app.models import User, Meeting
from app.schemas import MeetingCreate, MeetingUpdate, MeetingResponse
from app.utils.dependencies import get_current_user


router = APIRouter(
    prefix="/meetings",
    tags=["Meetings"]
)


# =========================
# CREATE MEETING
# =========================

@router.post(
    "",
    response_model=MeetingResponse,
    status_code=status.HTTP_201_CREATED
)
def create_meeting(
    meeting_data: MeetingCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    if current_user.role not in ["admin", "teacher"]:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only admin or teacher can create meetings"
        )

    new_meeting = Meeting(
        title=meeting_data.title,
        description=meeting_data.description,
        scheduled_at=meeting_data.scheduled_at,
        created_by=current_user.id
    )

    db.add(new_meeting)
    db.commit()
    db.refresh(new_meeting)

    return new_meeting


# =========================
# GET ALL MEETINGS
# =========================

@router.get(
    "",
    response_model=list[MeetingResponse]
)
def get_meetings(
    date_filter: date | None = None,
    host_id: int | None = None,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    query = db.query(Meeting)

    if current_user.role == "teacher":
        query = query.filter(
            Meeting.created_by == current_user.id
        )

    if host_id is not None:
        query = query.filter(
            Meeting.created_by == host_id
        )

    if date_filter is not None:
        query = query.filter(
            func.date(Meeting.scheduled_at) == date_filter
        )

    return query.order_by(
        Meeting.scheduled_at
    ).all()


# =========================
# GET MEETING BY ID
# =========================

@router.get(
    "/{meeting_id}",
    response_model=MeetingResponse
)
def get_meeting(
    meeting_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    meeting = db.query(Meeting).filter(
        Meeting.id == meeting_id
    ).first()

    if meeting is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Meeting not found"
        )

    if (
        current_user.role == "teacher"
        and meeting.created_by != current_user.id
    ):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You do not have permission to access this meeting"
        )

    return meeting


# =========================
# UPDATE MEETING
# =========================

@router.put(
    "/{meeting_id}",
    response_model=MeetingResponse
)
def update_meeting(
    meeting_id: int,
    meeting_data: MeetingUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    meeting = db.query(Meeting).filter(
        Meeting.id == meeting_id
    ).first()

    if meeting is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Meeting not found"
        )

    if current_user.role not in ["admin", "teacher"]:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only admin or teacher can update meetings"
        )

    if (
        current_user.role == "teacher"
        and meeting.created_by != current_user.id
    ):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You can only update your own meetings"
        )

    if meeting_data.title is not None:
        meeting.title = meeting_data.title

    if meeting_data.description is not None:
        meeting.description = meeting_data.description

    if meeting_data.scheduled_at is not None:
        meeting.scheduled_at = meeting_data.scheduled_at

    db.commit()
    db.refresh(meeting)

    return meeting


# =========================
# DELETE MEETING
# =========================

@router.delete(
    "/{meeting_id}"
)
def delete_meeting(
    meeting_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    meeting = db.query(Meeting).filter(
        Meeting.id == meeting_id
    ).first()

    if meeting is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Meeting not found"
        )

    if current_user.role not in ["admin", "teacher"]:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only admin or teacher can delete meetings"
        )

    if (
        current_user.role == "teacher"
        and meeting.created_by != current_user.id
    ):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You can only delete your own meetings"
        )

    db.delete(meeting)
    db.commit()

    return {
        "message": "Meeting deleted successfully"
    }

@router.get("/upcoming")
def get_upcoming_meetings(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    now = datetime.utcnow()

    query = db.query(Meeting).filter(
        Meeting.scheduled_at >= now
    )

    role = current_user.role.strip().lower()

    if role == "teacher":
        query = query.filter(
            Meeting.created_by == current_user.id
        )

    return query.order_by(
        Meeting.scheduled_at.asc()
    ).all()