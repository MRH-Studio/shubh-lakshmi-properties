"""Admin account, session-less auth bodies, image metadata and storage models."""

from __future__ import annotations

import re
from datetime import datetime
from typing import List, Literal

from pydantic import BaseModel, EmailStr, Field, field_validator, model_validator


class AdminAccount(BaseModel):
    id: str
    email: EmailStr
    passwordHash: str
    role: Literal["admin"] = "admin"
    createdAt: datetime
    updatedAt: datetime


class LoginIn(BaseModel):
    email: EmailStr
    password: str = Field(min_length=1, max_length=128)


class ChangeEmailIn(BaseModel):
    currentPassword: str = Field(min_length=1, max_length=128)
    newEmail: EmailStr


class ChangePasswordIn(BaseModel):
    currentPassword: str = Field(min_length=1, max_length=128)
    newPassword: str = Field(min_length=8, max_length=128)

    @model_validator(mode="after")
    def strength(self) -> "ChangePasswordIn":
        pw = self.newPassword
        if not re.search(r"[A-Za-z]", pw) or not re.search(r"\d", pw):
            raise ValueError("new password must contain at least one letter and one digit")
        return self


class ImageMeta(BaseModel):
    id: str
    relPath: str
    category: Literal["properties", "branding", "content"]
    propertyId: str = ""
    originalName: str = ""
    sizeBytes: int = 0
    width: int = 0
    height: int = 0
    mimeType: str = ""
    alt: str = Field("", max_length=200)
    isCover: bool = False
    sortOrder: int = 0
    createdAt: datetime


class ImageUpdateIn(BaseModel):
    alt: str | None = Field(None, max_length=200)
    isCover: bool | None = None
    sortOrder: int | None = Field(None, ge=0, le=1000)


class StorageCategoryUsage(BaseModel):
    name: str
    bytes: int
    files: int


class StorageFile(BaseModel):
    relPath: str
    bytes: int


class StorageStats(BaseModel):
    root: str
    limitBytes: int
    usedBytes: int
    remainingBytes: int
    percentUsed: float
    fileCount: int
    reservedBytes: int
    diskFreeBytes: int
    imageCount: int
    byCategory: List[StorageCategoryUsage]
    largestFiles: List[StorageFile]
    orphanCount: int
    orphanBytes: int
    missingFiles: list[str] = []
    missingCount: int = 0
    orphans: List[StorageFile]
    warnings: List[str]
    quotaMechanism: str
    hardQuotaActive: bool
    quotaNote: str
    checkedAt: str


class CleanupResult(BaseModel):
    deleted: int
    freedBytes: int
