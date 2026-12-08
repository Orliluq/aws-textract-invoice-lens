"""Shared in-memory S3 and Textract test doubles for backend unit tests."""

import io
from typing import Any


class FakeS3Exceptions:
    class NoSuchKey(Exception):
        pass


class FakeS3Client:
    exceptions = FakeS3Exceptions

    def __init__(self) -> None:
        self.objects: dict[str, dict[str, Any]] = {}
        self.presigned_calls: list[dict[str, Any]] = []

    def generate_presigned_url(
        self,
        ClientMethod: str,
        Params: dict[str, Any],
        ExpiresIn: int,
    ) -> str:
        self.presigned_calls.append(
            {"method": ClientMethod, "params": Params, "expires": ExpiresIn}
        )
        return f"https://example-s3.local/{Params['Bucket']}/{Params['Key']}?sig={ClientMethod}"

    def put_object(
        self,
        Bucket: str,
        Key: str,
        Body: bytes,
        ContentType: str = "application/octet-stream",
    ) -> None:
        self.objects[Key] = {
            "Body": Body,
            "ContentType": ContentType,
            "ContentLength": len(Body),
        }

    def get_object(self, Bucket: str, Key: str) -> dict[str, Any]:
        if Key not in self.objects:
            raise self.exceptions.NoSuchKey(Key)
        item = self.objects[Key]
        return {
            "Body": io.BytesIO(item["Body"]),
            "ContentType": item["ContentType"],
        }

    def head_object(self, Bucket: str, Key: str) -> dict[str, Any]:
        if Key not in self.objects:
            raise self.exceptions.NoSuchKey(Key)
        item = self.objects[Key]
        return {
            "ContentType": item["ContentType"],
            "ContentLength": item["ContentLength"],
        }

    def list_objects_v2(
        self,
        Bucket: str,
        Prefix: str,
        MaxKeys: int = 1000,
    ) -> dict[str, Any]:
        matched = [{"Key": k} for k in sorted(self.objects) if k.startswith(Prefix)][:MaxKeys]
        return {"Contents": matched}

    def delete_objects(self, Bucket: str, Delete: dict[str, Any]) -> dict[str, Any]:
        for obj in Delete.get("Objects", []):
            self.objects.pop(obj["Key"], None)
        return {"Deleted": Delete.get("Objects", [])}


class FakeTextractExceptions:
    class UnsupportedDocumentException(Exception):
        pass

    class DocumentTooLargeException(Exception):
        pass

    class InvalidParameterException(Exception):
        pass

    class ProvisionedThroughputExceededException(Exception):
        pass

    class ThrottlingException(Exception):
        pass


class FakeTextractClient:
    exceptions = FakeTextractExceptions

    def __init__(self, response: dict | None = None, error: Exception | None = None) -> None:
        self.response = response or {"ExpenseDocuments": []}
        self.error = error
        self.calls: list[dict] = []

    def analyze_expense(self, Document: dict) -> dict:
        self.calls.append(Document)
        if self.error:
            raise self.error
        return self.response
