# Portfolio Edition Scope (Current)

- This is the separate, public, offline-only KiriNet Portfolio Edition. Historical messenger rules below are context, not permission to develop or access the original service.
- Never contact production, Atlas, Cloudflare, EAS or real accounts. No FastAPI, MongoDB, Android SDK, APK or signing credentials are required here.
- Reuse the existing React Native Web UI, theme, audio engine, gestures and account-scoped stores. Keep all demo data fictional and local to IndexedDB.
- Never add real authentication, secrets, remote APIs, telemetry or mandatory external runtime resources. Demo role/session checks are presentation boundaries, not a security boundary against a local browser operator.
- Kiri Customization UI is deliberately excluded by the owner. Preserve shared default tokens/components, but do not build new customization features or allocate new implementation work to them for this edition.
- The historical read-only KIRINET_STATUS.md, when present locally, must not be changed. It is excluded from this public repository. Do not create it or require access to the private registry in a clean checkout.
- Do not update historical Android status/checklists from browser results. Portfolio verification is web-only; document physical-device/browser gaps honestly.
- Run the portfolio unit/core/browser suites, TypeScript, ESLint and static build. Preserve reproducible receipts and screenshots; never mark untested features as verified.

# KiriNet Development Rules (Historical)

- Preserve existing messaging, account isolation, and Emergency Hotfix #3 history safeguards.
- Every regular development pass must allocate approximately 10-15% of engineering effort to reusable Kiri Customization foundations. Pass #4 Part 1 allocates 10%; Part 2 allocates 15%.
- Emergency P0 hotfixes allocate 0% unless customization code directly causes the critical defect.
- Extend existing theme tokens and shared presentation components; do not create duplicate token systems, fake settings, or unrelated refactors. Functionality and stability take precedence.
- Document foundation work, intentionally deferred capabilities, risks, and actual verification in each pass report.
- Do not build APK/AAB or deploy production without explicit user authorization.

## Workspace Hygiene & Artifact Cleanup

- After each completed task, inspect the heavy temporary artifacts created or used by that task. Remove owned disposable test databases, intermediate outputs and caches that are no longer needed; do not accumulate gigabytes between stages.
- Establish origin, size, resolved absolute workspace path and non-use before deletion. On Windows use one native PowerShell deletion flow; refuse reparse points and targets outside the approved workspace.
- Preserve source, real user data, production media/database files, .env/secrets, working dependencies/assets, rollback/recovery materials, reports, manifests and test receipts. Do not delete unknown or user-owned artifacts.
- Do not create whole-project backups for cleanup. Changes or deletion outside the project require separate owner permission.
- Retain enough evidence to reproduce/verify checks. Report deleted categories, logical bytes removed and observed disk-space delta separately; if safe cleanup is blocked, state the exact reason instead of guessing.

## Project Status Registry (Read-Only)

- Read the complete root `KIRINET_STATUS.md` before planning or starting every development pass. When these rules arrive during an existing pass, read it for context and continue that pass without restarting, interrupting implementation or expanding its scope.
- Treat the registry as the authoritative record of user-reported feature status, confirmed bugs, pending tasks and project decisions. Implementation reports and automated checks do not override user-reported device results.
- `KIRINET_STATUS.md` is maintained exclusively by the project owner and ChatGPT, not Codex. It is strictly read-only for Codex: NEVER edit, overwrite, regenerate, delete or automatically update it, including through scripts, formatters or generated reports. If unavailable, report that fact rather than creating a replacement.
- Never change feature statuses based solely on code inspection, passing tests or successful builds. Only the project owner can confirm correct behavior on a physical Android device; report code implementation and device verification separately.
- If the registry contradicts current code or an implementation report, describe the discrepancy without modifying the registry or inferring a new device status.
- Registry entries are context, not authorization to implement every feature or fix every listed bug. Implement only tasks explicitly assigned in the current pass; pending, proposed or unconfirmed additions do not automatically expand scope.
- At the end of each pass, identify the registry sections/items addressed, those still unresolved and those requiring physical-device verification. Put this information in the pass report or response, never in the registry.
- Preserve all existing project instructions, UI references, Kiri Customization allocations and Emergency Hotfix #3 safeguards when applying these rules.

## UI v2 Design References

- `UI/` is the official KiriNet UI v2 design reference library. Before every UI change, read `UI/README.md` and inspect the relevant images at full resolution, including the entire board, captions, component states, and interaction examples.
- Treat concept PNGs as visual references, not runnable UI, implemented functionality, or evidence of technical feasibility. Verify current code and task scope; do not infer backend requirements or permissions from mockups.
- Preserve KiriNet UI v2: dark purple Dark Liquid Glass identity, selective glass surfaces, and two main tabs (Chats / Settings). Do not introduce mascots, panthers, or a central decorative navigation button.
- Match the relevant concepts' layout, visual hierarchy, compact density, proportions, and component states, not only their colors. Preserve readable typography and usable Android touch targets.
- When boards overlap, prefer the most recently approved feature-specific concept; follow the precedence notes in `UI/README.md`. Flag unresolved conflicts instead of silently redesigning.
- Respect Android platform constraints, performance, accessibility, safe areas, reduced motion, and the existing architecture.
- Never regress working message history reconciliation, Outbox, uploads, playback, or navigation for visual fidelity. Keep message-state and interaction logic separate from presentation changes.
- Rebuild functional UI with native components; do not use a concept screenshot as a functional screen. Icon-pack PNGs are visual examples, not ready-to-import SVG or icon-font sources.
- For each UI task, report the exact `UI/` references used, what matched, what differed, and why. Distinguish actual verification from conceptual or unverified native behavior.
- The regular-pass Kiri Customization allocation above remains mandatory. Implement and document concrete reusable tokens, configurable shared components, and separation of concerns using the existing theme architecture. Do not claim foundation work is complete solely because no visible UI changed; retain the stated pass-specific percentages and Emergency P0 exception.
- Do not implement unrequested future features just because they appear in concepts. Future customization, calls, KiriMind, anonymous mode, and other proposed capabilities require explicit task scope.

## UI Library Maintenance

- When new images are added to `UI/`, update the `UI/README.md` catalog and place them in the appropriate category.
- Never silently delete, replace, crop, or recompress approved references. Preserve older concepts unless their removal or replacement is explicitly authorized, and document any superseding reference.

## Pending Android Alpha Checks

- Read and maintain root `ANDROID_ALPHA_PENDING_TESTS.md` after every development stage without an APK. Preserve existing items and stable IDs, merge overlapping checks, and include confirmed changes from earlier unverified stages, not only the current task.
- This checklist is NOT a replacement for the read-only `KIRINET_STATUS.md`. Never edit the protected registry indirectly when updating the checklist.
- Before adding an item, verify its implementation in code, a report, tests or a commit. Planned ideas belong in a separate Planned / Not Implemented section, never the implemented checklist.
- Each item records evidence, actual changes, physical-device steps, backend/flag/role dependencies, risks and status (`Pending APK`, `Testing`, `Android Verified`, or `Blocked`). Mark uncertain inclusion in the last tested APK as `Baseline Unconfirmed` separately; do not guess build contents from dates or source alone.
- Only explicit owner-reported physical Android results can change an item to `Testing` or `Android Verified`. Passing tests, browser screenshots, exports or Codex implementation reports do not verify Android. Preserve the dated source of any owner confirmation.

# KiriNet Development Rule — Complete Implementation & Proactive Issue Resolution

**Priority: Mandatory | Applies to all future development passes**

## 1. Принцип завершённой реализации

При получении задачи Codex обязан выполнять её как целостную инженерную работу, а не ограничиваться написанием отдельных файлов.

Если в ходе реализации обнаруживаются ошибки, несовместимости, отсутствующие зависимости или препятствия, непосредственно связанные с текущей задачей, **Codex должен самостоятельно устранять их в рамках того же рабочего прохода**.

Не откладывать такие исправления на отдельные задания, если их можно безопасно выполнить сейчас.

## 2. Что проверять и исправлять

В рамках текущей задачи самостоятельно:

- Выявлять и исправлять связанные ошибки frontend и backend.
- Устранять несовместимости между существующими и новыми компонентами.
- Подготавливать необходимые конфигурации, серверные маршруты, feature flags и зависимости.
- Подготавливать миграции MongoDB, индексы и проверки совместимости данных.
- Проверять авторизацию, роли, права доступа и серверную интеграцию.
- Устранять обнаруженные регрессии, вызванные текущими изменениями.
- Проверять совместимость с существующим Android-клиентом.
- Выполнять релевантные тесты и исправлять их реальные причины, а не обходить проверки.

Если проблема выявлена во время реализации и непосредственно препятствует работе новой функции, она является частью текущего задания.

## 3. Проверка готовности до завершения

До объявления задачи выполненной:

1. Проверить все непосредственные зависимости новой функции.
2. Убедиться, что реализация совместима с существующей архитектурой.
3. Провести интеграционную проверку затронутых компонентов.
4. Подготовить необходимые изменения конфигурации и инфраструктуры.
5. Выполнить подходящие автоматизированные тесты.
6. Проверить, какие действия потребуются для запуска в целевой среде.

Не объявлять `Completed`, если код реализован, но остаются известные блокирующие технические проблемы.

Использовать точные состояния: `Implemented`, `Locally Verified`, `Ready for Deployment`, `Deployed`, `Android Verified`.

Не смешивать успешные автоматические тесты с подтверждением работы на физическом устройстве.

## 4. Автономность и экономия лимитов

Codex должен максимально эффективно использовать доступные рабочие проходы.

- Не запрашивать отдельное задание для исправления каждой связанной ошибки.
- Не останавливать работу после каждого небольшого изменения.
- Не повторять уже успешные проверки без технической причины.
- Не выполнять многократные полные аудиты, если достаточно целевых проверок.
- Использовать уже полученные диагностические данные и результаты тестирования.
- Самостоятельно принимать обратимые технические решения в пределах разрешённой задачи.
- Не перекладывать обычную инженерную диагностику на владельца проекта.

Один этап разработки должен по возможности включать реализацию, исправления, интеграцию и тестирование.

## 5. Границы самостоятельности

Автономность не означает право выполнять произвольные изменения.

Без необходимого разрешения запрещены:

- Изменения реальных пользовательских данных и административных ролей.
- Необратимые операции с MongoDB.
- Неавторизованные изменения production.
- Отключение механизмов безопасности.
- Публикация APK или запуск миграций, не входящих в согласованную задачу.

Связанные безопасные исправления выполняются автоматически. Опасные изменения подготавливаются заранее и выполняются только при наличии соответствующего разрешения.

Посторонние ошибки, не влияющие на текущую задачу, фиксируются в отчёте и не расширяют объём работы автоматически.

## 6. Совместимость с правилами KiriNet

Это правило дополняет действующие инструкции и не отменяет:

- Защиту Emergency Hotfix #3 и истории сообщений.
- Строгую изоляцию аккаунтов.
- Read-only статус `KIRINET_STATUS.md`.
- Ведение `ANDROID_ALPHA_PENDING_TESTS.md`.
- Требования Kiri Customization.
- Правила UI v2.
- Обязательную проверку реальной работоспособности на Android владельцем.

## 7. Критерий завершения

**Не просто написать функцию, а довести её до максимально готового к использованию состояния в рамках предоставленных полномочий.**

Если существует известная связанная проблема, которую можно безопасно исправить в текущем проходе, задача не должна считаться завершённой до её устранения.

Если завершение невозможно из-за внешнего ограничения или отсутствующего разрешения, Codex должен чётко указать единственный конкретный блокер, подготовить всё остальное и не выдавать частичную реализацию за полностью готовый результат.

## Применение

Добавь это правило в корневой `AGENTS.md` как постоянную инструкцию для всех будущих этапов разработки KiriNet.

Сохрани существующие правила без удаления и изменения их смысла.

Текущий Control Center Production Launch не перезапускай и не расширяй автоматически. Применяй новый принцип к дальнейшей работе и к безопасному устранению уже выявленных непосредственных блокеров.
