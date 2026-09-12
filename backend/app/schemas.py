from datetime import datetime
from pydantic import BaseModel, field_validator


class UserRegister(BaseModel):
    name: str
    email: str
    password: str



class UserLogin(BaseModel):
    email: str
    password: str


class UserResponse(BaseModel):
    id: int
    name: str
    email: str
    role: str

    class Config:
        from_attributes = True


class UserUpdate(BaseModel):
    name: str | None = None
    email: str | None = None


class AdminUserUpdate(BaseModel):
    name: str | None = None
    email: str | None = None
    role: str | None = None

    @field_validator("role")
    @classmethod
    def validate_role(cls, value):
        if value is not None:
            value = value.strip().lower()

            if value not in {"admin", "teacher", "student"}:
                raise ValueError(
                    "Role must be admin, teacher, or student"
                )

        return value


class Token(BaseModel):
    access_token: str
    token_type: str


# =========================
# MEETING SCHEMAS
# =========================

class MeetingCreate(BaseModel):
    title: str
    description: str | None = None
    scheduled_at: datetime | None = None


class MeetingUpdate(BaseModel):
    title: str | None = None
    description: str | None = None
    scheduled_at: datetime | None = None


class MeetingResponse(BaseModel):
    id: int
    title: str
    description: str | None
    created_by: int
    scheduled_at: datetime | None
    created_at: datetime | None

    class Config:
        from_attributes = True