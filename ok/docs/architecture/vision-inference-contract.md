# Vision inference contract (version 1)

This contract prepares the Python ML service and TypeScript API boundary. The API remains the farmer-facing trust boundary. The Python service is internal, has no direct user access, and does not currently exist as a live endpoint.

## Transport

- `POST /v1/vision/analyse` over authenticated TLS.
- `Authorization: Bearer <ML_SERVICE_TOKEN>`: a dedicated service credential, stored only by the API and inference service. Rotate it and compare in constant time. Do not reuse Supabase credentials.
- `Content-Type: multipart/form-data`, with `metadata` as JSON and `image` as binary. Metadata contains `contractVersion: "1"`, UUID `requestId`, supported `crop` (`cassava` or `maize`), and lowercase/uppercase SHA-256 `imageSha256`.
- The API verifies the farmer owns the private Storage object before fetching and streaming bytes. Do not pass a public URL, arbitrary URL, object key, or caller-controlled storage path to Python; this avoids cross-user access and SSRF.
- Maximum image size 10 MiB. Accepted formats JPEG, PNG, WebP. Verify actual decoded format and hash bytes server-side; never trust client MIME or hash alone.

## Response

JSON includes `contractVersion`, matching `requestId`, `status`, nullable `model`, `imageQuality` (`acceptable`, `uncertain`, `poor` plus reasons), `predictions`, and `limitations`. Each prediction has a label, score in `[0,1]`, and explicit score type (`uncalibrated_model_score` or `calibrated_score`).

`prediction_available` requires a `production_approved` model, acceptable image quality, and one or more predictions. All other statuses contain no predictions and explain the limitation. A model identity includes stable ID, immutable version, and stage (`experimental`, `evaluated`, `production_approved`).

## Errors

Errors use `{ contractVersion, requestId?, error }` with one of `unauthorized`, `invalid_request`, `unsupported_media_type`, `image_too_large`, `image_integrity_failed`, `model_unavailable`, `inference_failed`, or `rate_limited`. Recommended HTTP mapping: 401, 400, 415, 413, 422, 503, 500, 429 respectively. Responses must not contain stack traces, credentials, local paths, or raw farmer media.

## Source of truth and safeguards

The TypeScript Zod schemas are in `api/src/modules/vision/vision-contract.ts`; matching Pydantic schemas are in `ml/src/agritalk_ml/contracts/vision_v1.py`. Unit tests cover schema invariants on both sides. Contract drift still needs an automated cross-language fixture check. Do not deploy a service or return fabricated predictions; an endpoint is appropriate only after a reviewed model and real inference implementation exist.
