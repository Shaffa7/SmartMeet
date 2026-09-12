from fastapi import FastAPI
from fastapi.staticfiles import StaticFiles
from app import ws
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from sqlalchemy import text

from app.database import Base, engine
from app.routers import auth, users, meetings, attendance, recordings


Base.metadata.create_all(bind=engine)

app = FastAPI(
    title="SMARTMEET API",
    description="SMARTMEET Backend API",
    version="1.0.0"
)
app.mount("/recording-files", StaticFiles(directory="recordings"), name="recording-files")

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://127.0.0.1:5500",
        "http://localhost:5500"
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


app.include_router(auth.router)
app.include_router(users.router)
app.include_router(meetings.router)
app.include_router(attendance.router)
app.include_router(recordings.router)
app.include_router(ws.router)


app.mount(
    "/recording-files",
    StaticFiles(directory="recordings"),
    name="recording-files"
)


@app.get("/")
def root():
    return {
        "message": "SMARTMEET API is running"
    }

@app.get("/health")
def health_check():
    return {
        "status": "healthy"
    }


@app.get("/database-test")
def database_test():
    try:
        with engine.connect() as connection:
            result = connection.execute(text("SELECT 1"))
            result.fetchone()

        return {
            "database": "connected",
            "status": "success"
        }

    except Exception as error:
        return {
            "database": "connection failed",
            "error": str(error)
        }