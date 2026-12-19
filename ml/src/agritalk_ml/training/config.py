from __future__ import annotations

from pydantic import BaseModel, ConfigDict, Field


class TrainingConfig(BaseModel):
    model_config = ConfigDict(extra="forbid", frozen=True)

    experiment_name: str = Field(min_length=3, max_length=120)
    random_seed: int = Field(ge=0, le=2**32 - 1)
    dataset_id: str = Field(min_length=3, max_length=120)
    dataset_version: str = Field(min_length=1, max_length=120)
    model_architecture: str = Field(min_length=3, max_length=120)
    image_size: int = Field(ge=32, le=4096)
    batch_size: int = Field(ge=1, le=4096)
    epochs: int = Field(ge=1, le=100_000)
    learning_rate: float = Field(gt=0, le=1)
