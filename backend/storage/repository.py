import sqlite3
from contextlib import contextmanager
from datetime import datetime, timezone
from pathlib import Path
from uuid import UUID

from pydantic import ValidationError

from models import EventProject


class StorageError(Exception):
    """Safe, user-facing persistence failure."""


class ProjectRepository:
    def __init__(self, db_path: Path):
        self.db_path = Path(db_path)
        try:
            self.db_path.parent.mkdir(parents=True, exist_ok=True)
            with self._connect() as connection:
                connection.execute("""CREATE TABLE IF NOT EXISTS projects (
                    id TEXT PRIMARY KEY, name TEXT NOT NULL,
                    updated_at TEXT NOT NULL, payload TEXT NOT NULL)""")
        except OSError as exc:
            raise StorageError("无法创建数据目录，请检查目录权限。") from exc

    @contextmanager
    def _connect(self):
        connection = None
        try:
            connection = sqlite3.connect(self.db_path, timeout=10)
            with connection:
                yield connection
        except sqlite3.Error as exc:
            raise StorageError("本地数据库读写失败，请检查目录权限或稍后重试。") from exc
        finally:
            if connection is not None:
                connection.close()

    def save(self, project: EventProject, *, expected_updated_at: datetime | None = None) -> EventProject:
        # Revalidate nested objects as lists may have been mutated after creation.
        saved = EventProject.model_validate(project.model_dump())
        saved.updated_at = datetime.now(timezone.utc)
        with self._connect() as connection:
            if expected_updated_at is not None:
                cursor = connection.execute(
                    "UPDATE projects SET name=?, updated_at=?, payload=? WHERE id=? AND updated_at=?",
                    (saved.name, saved.updated_at.isoformat(), saved.model_dump_json(), str(saved.id), expected_updated_at.isoformat()),
                )
                if cursor.rowcount != 1:
                    raise StorageError("活动已在其他操作中更新，请重新加载后重试；本次未覆盖数据。")
                return saved
            connection.execute(
                """INSERT INTO projects (id, name, updated_at, payload) VALUES (?, ?, ?, ?)
                ON CONFLICT(id) DO UPDATE SET name=excluded.name,
                updated_at=excluded.updated_at, payload=excluded.payload""",
                (str(saved.id), saved.name, saved.updated_at.isoformat(), saved.model_dump_json()),
            )
        return saved

    def load(self, project_id: str | UUID) -> EventProject | None:
        with self._connect() as connection:
            row = connection.execute("SELECT payload FROM projects WHERE id = ?", (str(project_id),)).fetchone()
        if row is None:
            return None
        try:
            return EventProject.model_validate_json(row[0])
        except ValidationError as exc:
            raise StorageError("活动数据格式无效，无法加载。请保留数据库备份后检查数据。") from exc

    def list_projects(self) -> list[tuple[str, str]]:
        with self._connect() as connection:
            return connection.execute("SELECT id, name FROM projects ORDER BY updated_at DESC, id").fetchall()
