from fastapi import FastAPI
from app.routers import auth

from sqlalchemy import text

from app.database import engine, Base
from app import models

app = FastAPI(
    title="SMARTMEET API",
    description="AI Enabled Online Classroom Backend",
    version="1.0.0"
)
app.include_router(auth.router)

Base.metadata.create_all(bind=engine)

@app.get("/")
def root():
    return {
        "message": "SMARTMEET API is running",
        "status": "success"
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