# PRD / History — Reliable transcript source coverage (2026-12-28)

## Product decision
Keep the existing standalone transcript splitter. A traceable source segmentation contract can also support optional knowledge workflows later; do not replace the existing application or create another knowledge database. Source coverage and summary correctness are separate. Personal use is not proof of external demand or willingness to pay. No pricing claim.

## Evidence and acceptance
- Baseline: main `3d7de3f940e2a89192f29a7d5bf5242c53d47209`. Examined the original source/config, installed the locked dependency set without editing the lockfile.
- Original `analyzeAndSegment` trimmed input and omitted slices of 50 characters or fewer; length enforcement and chunk separators could also violate exact source ranges.
- AC1: every parsed, newline-normalized line belongs to exactly one inclusive, 1-based range. Joining segment content with newline restores the parsed text, including headings, short answers, repeated text, blank lines, indentation, Unicode, and final newline.
- AC2: each segment stays within 6,428 UTF-16 code units (existing estimated duration formula, not measured speaking time). A single longer line cannot be represented faithfully by the existing range model; reject explicitly before any LLM invocation or replacement of stored segments. Keep the original and supply a separately prepared copy if needed.
- AC3: preserve purely blank segments without AI interpretation; send the complete bounded segment to summarization. Summary is not evidence of its accuracy.
- AC4: `chunkText` concatenation preserves literal separators and whitespace. It is a line-boundary chunker, so a single long line may exceed its requested chunk size; exact segment bounds are enforced separately.
- AC5: actual TXT job entrypoint passes complete normalized source to storage and exact inline range records to persistence. On invalid input it reports failure without replacing existing segments or invoking the LLM.

## Reproducible verification
Run `pnpm test`, `pnpm check`, `pnpm build` using the checked-in lockfile.
- Original existing suite: 27/27. New source-level contract suite against original: 1/14 passes; 13 fail. Two job-entrypoint regressions against original: 0/2. Candidate: all 43/43 Vitest tests pass; TypeScript no-emit and both production bundlers pass.
- Job pipeline tests use the real enqueueJob, TXT parser and segmentation functions. Storage, DB, notification, and LLM are mocks, not actual credentials, network services or persistent database readback. No real source or private data was used; fixtures are synthetic.
- Build emits an existing large-chunk warning; no claim of browser, real MySQL/S3, DOCX/PDF fidelity, OCR or third-party LLM validation. This is parsed-text integrity, not binary-file preservation. Draft until the remaining application integration checks are verified. Never silently rewrite actual input.
- No API schema/DB migration, Notion writes, deployment, or external testing with real transcripts. Version hash/manifest is a separate follow-on candidate, not shipped here.

## Product/engineering review and next experiment
Two product-review rounds distinguished exact range integrity from summary quality and from market validation. Preserve existing tool and optional integration instead of another platform. Verify real persistent readback with isolated services and synthetic TXT before release. Measure matched manual/tool tasks on the same material, including setup/fixes/retries; record elapsed time, missing text, incorrect ranges and human ability to locate evidence. Do not claim time savings or payment intent until measured. Do not use external real materials or paid APIs without separate permission.

## Decisions / commits
1. Preserve literal source slices, verify exact line coverage before AI; fail closed for oversized indivisible line.
2. Preserve text chunk separators without inventing final newline.
3. Add deterministic unit and job-entrypoint regression tests.
4. Document implementation, limits, product rationale and remaining gates here.
