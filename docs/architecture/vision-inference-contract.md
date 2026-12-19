# Vision inference contract (version 1)

The Python ML service and TypeScript API are implemented as separate processes. The API remains the farmer-facing trust boundary; the Python service is internal and requires a dedicated service token.

## Transport

- Farmer API: `POST /api/v1/vision/analyze` with authenticated multipart fields `crop` and `image`. Internal service: `POST /v1/vision/analyze`.
- `Authorization: Bearer <ML_SERVICE_TOKEN>`: a dedicated service credential, stored only by the API and inference service. Rotate it and compare in constant time. Do not reuse Supabase credentials.
- Active model crops are `cassava`, `maize` and `pepper`. The API authenticates the farmer, enforces the per-user request limit, accepts a multipart upload, caps it at 10 MiB, calculates SHA-256, and forwards only image bytes and fixed metadata to the internal service. It does not accept arbitrary URLs or object paths.
- Accepted formats are JPEG, PNG and WebP. The service verifies the image hash and decodes the image. It currently checks minimum dimensions only; it does not reliably assess blur, lighting or framing.
- The service loads local versioned checkpoints and verifies each weight-file SHA-256 against its immutable snapshot before first inference.

## Response

JSON includes `contractVersion`, matching `requestId`, `status`, nullable `model`, `imageQuality` (`acceptable`, `uncertain`, `poor` plus reasons), `predictions`, and `limitations`. Each prediction has a label, score in `[0,1]`, and explicit score type (`uncalibrated_model_score` or `calibrated_score`).

`experimental_prediction` can return up to three uncalibrated model scores and requires an experimental model identity plus explicit limitations. It is not a diagnosis or treatment recommendation. `prediction_available` remains reserved for a production-approved model; none exists. Pepper responses warn that the pepper model has no healthy class. Low-resolution images abstain.

## Errors

Errors use `{ contractVersion, requestId?, error }` with one of `unauthorized`, `invalid_request`, `unsupported_media_type`, `image_too_large`, `image_integrity_failed`, `model_unavailable`, `inference_failed`, or `rate_limited`. Recommended HTTP mapping: 401, 400, 415, 413, 422, 503, 500, 429 respectively. Responses must not contain stack traces, credentials, local paths, or raw farmer media.

## Source of truth and safeguards

The TypeScript Zod schemas are in `api/src/modules/vision/vision-contract.ts`; matching Pydantic schemas are in `ml/src/agritalk_ml/contracts/vision_v1.py`. Unit tests cover both contracts. Python integration tests load the actual cassava, maize and pepper checkpoints using locked test-split images; an API-to-service integration test exercises the live internal endpoint. Model scores remain experimental and must not be described as validated crop diagnoses.
