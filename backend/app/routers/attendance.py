from datetime import datetime

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import Attendance, Meeting, User
from app.utils.dependencies import get_current_user


router = APIRouter(
    prefix="/attendance",
    tags=["Attendance"]
)


# ============================================================
# JOIN MEETING / START ATTENDANCE
# ============================================================

@router.post("/meetings/{meeting_id}/attendance")
def join_meeting(
    meeting_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    # 1. Only students can mark their own attendance
    if current_user.role.strip().lower() != "student":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only students can mark attendance"
        )

    # 2. Check that the meeting exists
    meeting = db.query(Meeting).filter(
        Meeting.id == meeting_id
    ).first()

    if not meeting:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Meeting not found"
        )

    # 3. Check for an already-active attendance session
    active_attendance = db.query(Attendance).filter(
        Attendance.meeting_id == meeting_id,
        Attendance.user_id == current_user.id,
        Attendance.left_at.is_(None)
    ).first()

    # 4. If an old session is still active,
    #    automatically close it instead of giving
    #    "You are already attending this meeting"
    if active_attendance:
        active_attendance.left_at = datetime.utcnow()
        db.commit()
        db.refresh(active_attendance)

    # 5. Create a new attendance session
    attendance = Attendance(
        meeting_id=meeting_id,
        user_id=current_user.id,
        joined_at=datetime.utcnow(),
        left_at=None
    )

    # 6. Save to database
    db.add(attendance)
    db.commit()
    db.refresh(attendance)

    # 7. Return created attendance
    return {
        "message": "Attendance started",
        "attendance": {
            "id": attendance.id,
            "meeting_id": attendance.meeting_id,
            "user_id": attendance.user_id,
            "joined_at": attendance.joined_at,
            "left_at": attendance.left_at
        }
    }


# ============================================================
# LEAVE MEETING / END ATTENDANCE
# ============================================================

@router.put("/{attendance_id}")
def leave_meeting(
    attendance_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    # 1. Find attendance record
    attendance = db.query(Attendance).filter(
        Attendance.id == attendance_id
    ).first()

    if not attendance:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Attendance record not found"
        )

    # 2. Only the owner can modify their attendance
    if attendance.user_id != current_user.id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You cannot modify another user's attendance"
        )

    # 3. If already ended, don't allow another update
    if attendance.left_at is not None:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Attendance session has already ended"
        )

    # 4. Set leave time
    attendance.left_at = datetime.utcnow()

    # 5. Save changes
    db.commit()
    db.refresh(attendance)

    return {
        "message": "Attendance ended",
        "attendance": {
            "id": attendance.id,
            "meeting_id": attendance.meeting_id,
            "user_id": attendance.user_id,
            "joined_at": attendance.joined_at,
            "left_at": attendance.left_at
        }
    }


# ============================================================
# GET MEETING ATTENDANCE
# ============================================================

@router.get("/meetings/{meeting_id}/attendance")
def get_meeting_attendance(
    meeting_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    # 1. Check meeting exists
    meeting = db.query(Meeting).filter(
        Meeting.id == meeting_id
    ).first()

    if not meeting:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Meeting not found"
        )

    # Normalize role
    role = current_user.role.strip().lower()

    # 2. Students cannot view everyone's attendance
    if role == "student":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Students cannot view meeting attendance"
        )

    # 3. Teacher can only view attendance for their own meetings
    if role == "teacher":
        if meeting.created_by != current_user.id:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="You can only view attendance for your own meetings"
            )

    # 4. Get attendance records
    attendance_records = db.query(Attendance).filter(
        Attendance.meeting_id == meeting_id
    ).all()

    # 5. Return attendance
    return {
        "meeting_id": meeting_id,
        "attendance": [
            {
                "id": attendance.id,
                "user_id": attendance.user_id,
                "joined_at": attendance.joined_at,
                "left_at": attendance.left_at
            }
            for attendance in attendance_records
        ]
    }


# ============================================================
# DELETE ATTENDANCE
# ============================================================

@router.delete("/{attendance_id}")
def delete_attendance(
    attendance_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    # 1. Find attendance
    attendance = db.query(Attendance).filter(
        Attendance.id == attendance_id
    ).first()

    if not attendance:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Attendance record not found"
        )

    # Normalize role
    role = current_user.role.strip().lower()

    # 2. Admin can delete any attendance
    if role == "admin":
        db.delete(attendance)
        db.commit()

        return {
            "message": "Attendance deleted successfully"
        }

    # 3. Teacher can delete student attendance
    if role == "teacher":

        # Optional safety check:
        # teacher can delete attendance only from their own meeting
        meeting = db.query(Meeting).filter(
            Meeting.id == attendance.meeting_id
        ).first()

        if not meeting:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Meeting not found"
            )

        if meeting.created_by != current_user.id:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="You can only delete attendance from your own meetings"
            )

        db.delete(attendance)
        db.commit()

        return {
            "message": "Attendance deleted successfully"
        }

    # 4. Students cannot delete attendance
    if role == "student":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Students cannot delete attendance"
        )

    # 5. Any other role
    raise HTTPException(
        status_code=status.HTTP_403_FORBIDDEN,
        detail="You do not have permission to delete attendance"
    )