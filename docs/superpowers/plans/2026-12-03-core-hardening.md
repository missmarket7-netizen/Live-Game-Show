# Core Live Game Show Hardening Implementation Plan

**Goal:** إصلاح فجوات الأمان والاعتمادية والأداء في البرنامج الأساسي مع الحفاظ على الأسئلة والجولات والاستديو ومخرج العرض والحماية، وتأجيل أي عمل يخص ساحة الفضاء.

**Architecture:** تنفيذ إصلاحات صغيرة متوافقة مع البنية الحالية بدل إعادة بناء التطبيق. نبدأ بعقد أخطاء ورؤوس حماية ومحددات payload، ثم نعالج تكرار logger وتدفق بوابة الأسئلة، ونضيف اختبارات انحدار HTTP/browser حيث تسمح الأدوات. لا نلمس `public/space-station/**` ولا ملفات أداء المحطة.

**Tech Stack:** Node.js, Express 4, JavaScript browser modules/scripts, existing `npm run test:quality`, HTTP integration tests.

**Spec:** تقرير التدقيق `/home/ubuntu/live-game-show-audit-ar.md` ومتطلبات المستخدم الحالية.

## Global Constraints

- لا تعديل أو حذف لأي ملف تحت `public/space-station/`.
- لا تغيير لعقد الأسئلة والجولات والنقاط والاستديو و`/output` وSSE القائم إلا بإضافة متوافقة.
- لا إزالة للحماية الحالية؛ أي كتابة تحت `/api` وعمليات LIVE المحمية تبقى fail-closed.
- لا أسرار في الملفات أو السجلات أو ردود HTTP.
- لا حذف لأي ملف دون إثبات imports وscript references وdynamic references واختبار إعادة التحميل.
- لا force-push ولا تعديل مباشر للبيئة الإنتاجية أثناء التنفيذ.

## Review Focus

1. طلبات POST غير صالحة أو ضخمة يجب أن تفشل برسالة عامة دون تسريب `err.message`.
2. صفحات `/`, `/studio`, `/studio-control`, `/output` يجب ألا تحمل logger مرتين.
3. تدفق «ابدأ من البنك» يجب أن يصل إلى شاشة السؤال بعد reload وبدون اعتماد على patch timing غير مثبت.
4. media/avatar/username/chat القادمة من LIVE يجب ألا تنفذ HTML أو بروتوكولًا غير مسموح.
5. رؤوس الأمان يجب ألا تكسر Google Fonts أو مسار الاستديو أو SSE أو واجهة المحطة المؤجلة.

---

### Task 1: Harden HTTP error boundaries and security headers

**Files:**
- Modify: `world-challenges-live/server/server.js`
- Modify: `world-challenges-live/server/operator-auth.js` only if required by tests
- Test: existing `scripts/test-operator-auth-http.mjs` plus a focused new test under `scripts/`

**Interfaces:**
- Preserve all existing JSON error codes and success payloads.
- Add a stable `requestId` response header and JSON field only on server errors where compatible.
- Keep `OPERATOR_WRITE_KEY` behavior unchanged.

- [ ] Add a red-capable HTTP test asserting malformed/oversized API input returns a generic error without provider/file/stack details.
- [ ] Run the focused test and record the current failure if present.
- [ ] Add centralized non-sensitive error mapping and request ID generation; disable `x-powered-by`; add conservative headers that do not block existing resources.
- [ ] Keep public GET behavior and SSE headers unchanged.
- [ ] Run focused tests and `npm run test:quality`.
- [ ] Review diff for secrets and commit as one atomic security fix.

### Task 2: Remove duplicate logger loads without changing logging behavior

**Files:**
- Modify: `world-challenges-live/public/index.html`
- Modify: `world-challenges-live/public/studio.html`
- Modify: `world-challenges-live/public/studio-control.html`
- Modify: `world-challenges-live/public/output.html`
- Test: new static assertion script under `scripts/`

**Interfaces:**
- Each page loads `/logger/logger-client.js` at most once.
- Existing logger endpoint and UI remain unchanged.

- [ ] Write a static test that extracts script sources and asserts one logger load per page.
- [ ] Run it before the edit and confirm it fails on the current duplicate markup.
- [ ] Remove only duplicate tags; do not reorder game scripts.
- [ ] Run the static test, syntax checks, and quality suite.
- [ ] Commit as a separate cleanup fix.

### Task 3: Stabilize the main portal question flow

**Files:**
- Modify only the smallest required subset of `public/app.js`, `public/index.html`, and existing patch scripts.
- Test: new regression script under `scripts/` using the existing HTTP test seam; add browser test only if Playwright is already available.

**Interfaces:**
- `studioStartBtn` still starts from the local question bank.
- Existing question, answer, round, score, and operator-key contracts remain unchanged.

- [ ] Add a red-capable regression check for the exact portal action and expected question-screen state.
- [ ] Run the check before changes and capture failure or prove the current seam is unavailable.
- [ ] Remove only ordering/timing dependency or duplicate wrapper responsible for the failure; avoid broad refactor.
- [ ] Verify bank start, studio entry, answer reveal, next question, and reload.
- [ ] Run quality and focused HTTP tests.
- [ ] Commit the flow fix separately.

### Task 4: Reduce security risk in dynamic public data sinks

**Files:**
- Modify only confirmed non-space files where external fields reach HTML or URL sinks.
- Test: focused sanitizer/payload tests under `scripts/`.

**Interfaces:**
- Arabic names, comments, gift labels, media paths, and avatars continue rendering normally.
- Reject or fallback unsafe schemes and preserve current visual fallback.

- [ ] Add tests for `<img onerror>`, `<script>`, quoted attributes, `javascript:`, and cross-origin avatar/media cases.
- [ ] Run before changes.
- [ ] Apply existing escape helpers consistently and add one URL allowlist helper if needed.
- [ ] Run tests and inspect generated DOM strings.
- [ ] Commit only confirmed sink fixes.

### Task 5: Verify and document non-space delivery

**Files:**
- Modify: `world-challenges-live/README.md` or a core hardening doc only if needed.
- Test: full existing quality command and focused scripts.

- [ ] Run `npm run test:quality`.
- [ ] Run `git diff --check` and inspect changed paths, explicitly confirming no `public/space-station/**` changes.
- [ ] Run production read-only checks with GET and safe HEAD expectations.
- [ ] Record remaining gaps: real device performance, live TikTok/Euler, OBS rehearsal, distributed rate limits, and deletion candidates.
- [ ] Create a final atomic documentation/verification commit only if documentation changed.

## Execution order

Task 1 → Task 2 → Task 3 → Task 4 → Task 5. After each task: focused test, full relevant suite, diff review, atomic commit. No deployment or push is included until all tests pass and the user explicitly requests publishing.
