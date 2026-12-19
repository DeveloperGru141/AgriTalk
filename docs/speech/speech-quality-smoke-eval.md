# Speech quality smoke evaluation

**Run:** 2026-12-19, live provider calls from the development environment
**Purpose:** Check that the configured speech providers work end to end and get an initial, repeatable signal on transcription quality. This is a smoke evaluation, not a production acceptance test.

## Results

| Audio set | Speech path | Samples | Mean per-clip WER |
|---|---|---:|---:|
| Nigerian Pidgin Research v1.0 test split, first five available records | Public natural Pidgin WAV → Groq `whisper-large-v3` | 5 | 0.305 |
| Three authored crop-investigation prompts | YarnGPT `idera` MP3 → Groq `whisper-large-v3` | 3 | 0.133 |

The first set contains ordinary Pidgin, not agricultural speech. The second set is synthetic speech and is useful only for a provider-chain smoke check; the ASR could share language and pronunciation biases with the TTS. Do not combine these numbers into one score or interpret them as farmer speech quality.

The live calls succeeded. YarnGPT returned three non-empty MP3 files. Groq transcribed all eight recordings. In the synthetic set, the maize prompt had zero word errors, the cassava prompt had several content-word errors, and the pepper prompt had one inflection error. This is too few samples to support a reliability claim.

## Dataset and method

- Source: [Nigerian Pidgin ASR dataset v1.0](https://huggingface.co/datasets/asr-nigerian-pidgin/nigerian-pidgin-1.0), test split. Its card reports 892 test utterances and CC BY 4.0. Attribute Rufai et al., “Towards End-to-End Training of Automatic Speech Recognition for Nigerian Pidgin” (2025); source data lists 10 native speakers aged 20–28. The first five returned rows were used; this convenience sample is not a randomized or stratified sample.
- Prompts: Three short authored farmer-style utterances covering cassava, maize and pepper. The TTS MP3s were saved outside the repository at `/tmp/agritalk-speech-eval/` for listening review.
- Scoring: Existing `ml/src/agritalk_ml/evaluation/speech_metrics.py` normalized case and punctuation and computed per-utterance WER. The reported mean is the unweighted mean of the clip WERs. It does not include human transcript correction or human ratings of pronunciation, intelligibility, naturalness, timing, or voice preference.
- STT prompt: Asked Whisper to preserve Nigerian Pidgin/Nigerian English and common crop/farm terms. The corpus clips themselves did not contain the target agricultural vocabulary, so crop-term recall was not measured.
- No raw public audio or transcripts were added to Git. Provider credentials were read locally and were not printed.

## What to do next

For a useful MVP quality gate, have at least two fluent Nigerian Pidgin speakers rate the three generated clips for intelligibility, naturalness, agricultural-term pronunciation, and preference, and record disagreements. Then collect a small consented set of real agricultural utterances from multiple speakers and environments. Score WER, crop-term recall, transcript edit rate, latency, and failure rate on a fixed speaker-held-out set. Keep farmer edits in the loop until that evaluation supports a stronger claim.
