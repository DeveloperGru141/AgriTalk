# Agent module boundary

The orchestrator will own a bounded crop-investigation loop and select typed tools such as profile lookup, image inspection, and reviewed-knowledge retrieval. Provider adapters and policy checks should be introduced behind interfaces. Do not expose chain-of-thought or return a diagnosis without validated evidence and source provenance.
