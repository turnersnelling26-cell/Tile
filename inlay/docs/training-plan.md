# Training plan

## The loop
1. **Generate** candidate designs in the part format: by Claude now, by the fine-tuned model later.
2. **Filter** with the rule engine (`tools/check-designs.js`).
3. **Rate** on the rating page: keep, almost, reject, plus reasons and a note.
4. **Keep** the approved designs and their descriptions as training examples. Rejected ones with reasons can train preferences.
5. **Fine-tune**, then generate the next batch with the improved model. Repeat.

## Sources of examples
- Generated and rated batches (main source).
- Variations of every kept design: stone swaps, sizes, repeat counts.
- Conversion of open vector datasets into the part format, to teach general drawing (check licenses first; MMSVG-2M has no stated license that we found).
- Public-domain ornament, such as Owen Jones's *Grammar of Ornament* (1856).
- Later: licensed cut files from waterjet shops, and freelance designers using the editor.

## Base model candidates (updated November 2026)
- **First choice: a current open-weight general LLM** with a permissive license, fine-tuned directly on the part format. General LLMs now lead SVG drawing benchmarks (Design Arena SVG board), and some open models ship under MIT-style licenses (for example GLM-5.2). Pick one by license, size and cost to fine-tune.
- **OmniSVG** (2025, Fudan University and StepFun) and **StarVector** (ServiceNow): dedicated SVG models, now older than the leading general models.
- **MMSVG** datasets are CC BY-NC-SA 4.0 (non-commercial, share-alike): fine for testing a converter, not for training a commercial model.

## Rule for data
Train only on your own designs, generated ones you approved, licensed work and public-domain sources. Reference photos of commercial products are for describing style, not for tracing.
