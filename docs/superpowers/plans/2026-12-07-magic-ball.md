# План реалізації «Кулі 60»

> Виконання через `superpowers:executing-plans` або `superpowers:subagent-driven-development`. Прапорці позначають кроки, які перевіряються окремо.

**Мета** — випустити двомовну PWA, яка після питання й струшування або натискання показує відповідь у віконці кулі.

**Архітектура** — одна статична сторінка Next.js. Клієнтський стан приймає події від форми, мікрофона й датчика, вибирає грань та передає її до 2D і Three.js. Service worker зберігає узгоджену статичну збірку для запуску з підшляху GitHub Pages.

**Стек** — Next.js 16.5.1, React 19.3.1, TypeScript, Node.js 24, pnpm 10.33.3, Turbopack, Three.js, браузерні Speech, Web Audio та Device Motion API, Node Test Runner і Playwright.

**Специфікація** — [«Куля 60»](../specs/2026-12-07-magic-ball-design.md).

## Загальні обмеження

- Перед змінами коду прочитати відповідні настанови в `node_modules/next/dist/docs/` і виконати застосовні інструкції `AGENTS.md`.
- Один стартовий URL, `output: 'export'`, GitHub Pages, `cacheComponents` і `partialPrefetching` вимкнені.
- Українська й англійська. Перший підтримуваний браузерний пріоритет, англійська за відсутності збігу, ручний вибір зберігається локально.
- Голосовий фінальний результат одразу відкриває кидок і показує «Можна струшувати» / «Ready to shake». Введений або відредагований текст потребує підтвердження.
- Після першого кешування текстовий сценарій працює офлайн у 2D. Аудіо й питання не зберігаються. Three.js використовується напряму.

## Що перевірити окремо

| Умова | Очікувана поведінка | Крок |
| --- | --- | --- |
| Сховище налаштувань недоступне | Перемикач працює в поточному сеансі. | 1 |
| Датчик і кнопка спрацьовують разом | Вибирається одна грань, результат оголошується один раз. | 2, 3 |
| Запит доступу завершився після скасування диктування | Пізній потік зупиняється, стан кулі та чернетка не змінюються. | 3 |
| WebGL зникає під час кидка | Збережений результат стає видимим у 2D. | 4 |
| Деплой частково недоступний, поки встановлюється новий кеш | Остання робоча збірка лишається повністю придатною до запуску. | 5 |

## 1. Мова, стартова сторінка й перевірки

**Файли** — змінити `package.json`, `pnpm-lock.yaml`, `tsconfig.json`, `next.config.ts`, `app/layout.tsx`, `app/page.tsx`, `app/globals.css`. Додати `app/ball/locale.ts`, `app/ball/ball-app.tsx`, `tests/locale.test.mjs`, `tests/e2e/locale.spec.ts`, `playwright.config.ts`. Оновити `.gitignore` для звітів браузерних тестів.

**Контракт** — `Locale = 'uk' | 'en'`, `resolveLocale(saved: string | null, preferred: readonly string[], fallback?: string): Locale`, `messages: Record<Locale, Messages>`. `BallApp` володіє мовою та інтерактивним станом. Статичний документ починається з `lang="en"`, клієнт після монтування встановлює визначену мову.

- [ ] Додати Playwright і налаштувати `pnpm test` як `node --test tests/*.test.mjs`, `pnpm test:e2e` як `playwright test`. Увімкнути `allowImportingTsExtensions` для прямих імпортів `.ts` у тестах. Браузерний тест за замовчуванням відкриває `pnpm dev` на `127.0.0.1:3100`.
- [ ] Написати тести `prefers the first supported browser language` і `manual choice works with blocked storage`. Зафіксувати `['fr-FR', 'uk-UA', 'en-US'] → 'uk'`, `['en-GB', 'uk'] → 'en'`, `[]` з `uk-UA` → `'uk'`, `['de-DE'] → 'en'`, збережене `'en'` має пріоритет. У браузері перевірити HTML `lang`, зміну мови, збереження після перезавантаження та перемикання, коли доступ до localStorage кидає виняток.
- [ ] Запустити `pnpm test` і `pnpm test:e2e tests/e2e/locale.spec.ts`. Очікувані причини падіння — відсутні модуль мови й перемикач.
- [ ] Реалізувати локалізацію одним словником і меню «Українська / English». Зберігати тільки ручний вибір під ключем `ball60.locale`. Прибрати шаблонний контент та мережевий імпорт шрифту зі стартового layout. Задати `output: 'export'`, `trailingSlash: true` і спільний для конфігурації та клієнта `NEXT_PUBLIC_BASE_PATH`, зі значенням `''` для локального кореня.
- [ ] Запустити `pnpm test`, цільовий браузерний тест, `pnpm lint`, `pnpm build`. Очікувати прохід і файл `out/index.html`.
- [ ] Закомітити `feat: add bilingual static app shell`.

## 2. Правила, стани та текстовий сценарій

**Файли** — додати `app/ball/answers.ts`, `app/ball/session.ts`, `app/ball/ball-2d.tsx`, `tests/answers.test.mjs`, `tests/session.test.mjs`, `tests/e2e/ball.spec.ts`. Оновити `ball-app.tsx`, `locale.ts` і `app/globals.css`.

**Контракти** — `classifyQuestion(text: string): 'empty' | 'open' | 'easter-egg' | 'standard'`, `chooseAnswer(kind: Exclude<QuestionKind, 'empty'>, random: () => number): AnswerId`, `answerText(id: AnswerId, locale: Locale): string`. Ідентифікатор — `0`…`19` для звичайних граней або `'open'` / `'easter-egg'`. `initialSession: Session` і `transition(state: Session, event: SessionEvent): Session`. Події `edit`, `submit`, `voice-start`, `voice-partial`, `voice-final`, `voice-end`, `shake`, `reveal`, `reset`. `shake` приймає значення `random` із діапазону `[0, 1)`, `reveal` — ідентифікатор поточного кидка. `Ball2D` приймає `phase`, `answerText` і `isEasterEgg`.

- [ ] Написати тести `classifies both languages in precedence order`, `uses all twenty slots`, `arms only on accepted input`, `ignores duplicate shake and stale reveal` і `preserves question across locale changes`. Зафіксувати всі приклади у спеці, включно з `Траса 600`, одними знаками пунктуації, вкладеним `where`, усіма 20 українсько-англійськими парами й перекладом вибраної грані після кидка. Перевірити `voice-partial → shake → listening`, `voice-final → ready`, `edit → shake → idle` та один вибір при двох подіях `shake`.
- [ ] Запустити `pnpm test` і `pnpm test:e2e tests/e2e/ball.spec.ts`. Очікувати падіння через відсутність модулів і елементів форми.
- [ ] Реалізувати чисті функції з пріоритетом `empty → easter-egg → open → standard`. Номер грані — `Math.floor(random() * 20)`. Використати чистий reducer, щоб конкурентні події `shake` оброблялися послідовно. Зібрати форму, 2D-кулю, кнопку кидка, нове питання, доступний статус і скорочене розкриття за `prefers-reduced-motion`. Вибір мови змінює лише локалізоване відображення наявного `AnswerId`.
- [ ] Запустити обидва набори тестів повторно. У браузері пройти сценарій клавіатурою, перевірити блокування порожнього питання, повідомлення «Можна струшувати» / «Ready to shake», дію «Нове питання» й одноразову появу тексту в доступному статусі.
- [ ] Закомітити `feat: implement text-to-shake ball interaction`.

## 3. Голос, хвиля, струшування та вібрація

**Файли** — додати `app/ball/voice.ts`, `app/ball/motion.ts`, `app/ball/waveform.tsx`, `tests/motion.test.mjs`, `tests/e2e/device-input.spec.ts`. Оновити `ball-app.tsx` і `locale.ts`.

**Контракти** — `speechLanguage(locale: Locale): 'uk-UA' | 'en-US'`, `startVoice(language: SpeechLanguage, callbacks: VoiceCallbacks): VoiceSession`. `VoiceCallbacks` має `onPartial(text)`, `onFinal(text)`, `onEnd(reason)` та `onAnalyser(node)`, `VoiceSession` має `abort()`. `createShakeDetector(onShake: () => void)` повертає `(event: DeviceMotionEvent) => void`, `requestMotionPermission(): Promise<'granted' | 'denied' | 'unavailable'>`. Адаптери повідомляють `BallApp`, який передає події до `transition`.

- [ ] Написати тести `arms only on the final transcript`, `switches language and cancels old input`, `releases late mic access`, `rejects gravity and empty sensor data` і `keeps button access after denied permissions`. Синтетично відтворити частковий і фінальний текст, скасування перед завершенням `getUserMedia`, відмову, порожні осі, стабільні ≈9,81 м/с², повільну зміну орієнтації та короткий сильний імпульс. Перевірити, що на екрані з’являється «Ready to shake» одразу після фінального англійського результату й до будь-якого натискання «Ask a question».
- [ ] Запустити `pnpm test` і `pnpm test:e2e tests/e2e/device-input.spec.ts`. Очікувати падіння через відсутність адаптерів.
- [ ] Реалізувати браузерний адаптер розпізнавання з проміжними результатами та незалежний аналізатор амплітуди. Після фінального результату зупинити розпізнавання, аудіотреки та цикл хвилі. Скасування, зміна мови, приховування сторінки й розмонтування також звільняють ресурси. Пізні події скасованого запису ігноруються, а отримані із запізненням треки зупиняються. `getUserMedia` для хвилі не має блокувати фінальний текст. Під час ручного введення завершити активне диктування.
- [ ] Прив’язати `devicemotion` лише в `ready`. Використати прискорення без гравітації, де доступне, і зміну вектора `accelerationIncludingGravity` як резерв. Початкові пороги підлягають калібруванню на iPhone та Android. Запит доступу до руху має виконуватися в обробнику кнопки, а кнопка «Струсити» завжди працює в `ready`. Викликати вібрацію один раз після прийняття кидка, для пасхалки використати `[100, 80, 250]` за підтримки.
- [ ] Повторити цільові тести. Синтетичні події перевіряють маршрутизацію, реальні дозволи й пороги перевіряються у кроці 6.
- [ ] Закомітити `feat: add voice and motion inputs`.

## 4. 3D-куля та перемикання на 2D

**Файли** — додати `app/ball/ball-view.tsx`, `app/ball/scene.ts`, `tests/e2e/rendering.spec.ts`. Оновити `ball-app.tsx`, `ball-2d.tsx`, `app/globals.css`, `package.json`, `pnpm-lock.yaml`.

**Контракти** — `BallView({ phase, rollId, answerText, isEasterEgg, reducedMotion, onReveal }: BallViewProps)`. `onReveal(rollId: number)` завершує конкретний кидок. `createBallScene(canvas: HTMLCanvasElement, onContextLost: () => void): BallScene`, де `BallScene.update(frame: SceneFrame): void` і `BallScene.dispose(): void`. `SceneFrame` містить стан, перекладений текст, тему й номер кидка. Керування часом переходу лишається у `BallView` для обох представлень.

- [ ] Написати тести `starts in 2D before scene load`, `can finish without WebGL`, `preserves the chosen result after context loss` і `reveals without animation with reduced motion`. Для контрольованого кидка використати пасхалку, перевірити «Безсумнівно» / «Without a doubt», 2D-тему й один результат після події `webglcontextlost`.
- [ ] Запустити `pnpm test:e2e tests/e2e/rendering.spec.ts`. Очікувати падіння сценаріїв, яким потрібні 3D і перемикання.
- [ ] Підключити `three` і `@types/three`, зафіксувати залежності в lockfile. Завантажувати сцену динамічно після першого кадру. Зібрати зовнішню сферу, лінзу, темно-синю глибину та 20-гранник. Текст активної грані будується з локалізованого рядка. Після занурення обернути потрібну грань до лінзи, після спливання повідомити про завершення кидка. Додати тему пасхалки й забезпечити очищення кадрів, обробників, текстур, геометрії та рендерера. За втрати контексту або помилки завантаження `BallView` лишається в 2D й розкриває поточний результат без повторного вибору.
- [ ] Запустити цільові браузерні тести й оглянути реальний кадр у Chromium з WebGL. Перевірити читабельність короткої та найдовшої відповіді обома мовами, а також орієнтацію грані під час спливання.
- [ ] Закомітити `feat: render the ball with Three.js and 2D fallback`.

## 5. Маніфест, офлайн і GitHub Pages

**Файли** — додати `app/manifest.ts`, `public/icons/ball-192.png`, `public/icons/ball-512.png`, `public/icons/ball-maskable-512.png`, `app/ball/register-worker.ts`, `scripts/build-worker.mjs`, `scripts/service-worker.js`, `scripts/serve-export.mjs`, `tests/e2e/pwa.spec.ts`, `.github/workflows/deploy.yml`. Замінити `app/favicon.ico`. Оновити `package.json`, `playwright.config.ts` і `ball-app.tsx`.

**Контракти** — `registerWorker(basePath: string): Promise<ServiceWorkerRegistration | undefined>`, `app/manifest.ts` експортує `manifest(): MetadataRoute.Manifest`, `node scripts/build-worker.mjs` генерує `out/sw.js` після `next build`. `pnpm test:e2e:pwa` збирає `/magic-ball`, подає його локально на `127.0.0.1:3101` і запускає `pwa.spec.ts` окремим Playwright-проєктом. Звичайний `test:e2e` використовує dev server без воркера.

- [ ] Налаштувати окремий Playwright-проєкт і скрипт подачі статичного експорту. Написати тести `resolves manifest and worker inside the project scope`, `reopens the text flow offline` і `keeps build A if build B cannot precache`. Для офлайн-тесту дочекатися контролю воркера, примусово вимкнути WebGL, закрити сторінку, відкрити `/magic-ball/` у тому самому контексті без мережі, ввести нове питання й отримати результат. У тесті оновлення підмінити набір файлів на сервері, спричинити помилку завантаження одного обов’язкового ресурсу збірки B, підтвердити запуск A, потім повернути валідну B і перевірити її після закриття вкладок A.
- [ ] Запустити `pnpm test:e2e:pwa`. Очікувати падіння через відсутні маніфест, воркер або офлайн-артефакти.
- [ ] Реалізувати маніфест «Ball 60» і локальні іконки. Після експорту зібрати інвентар стартового документа, маніфесту, іконок, потрібних публічних файлів і `out/_next/static/`, включно з хешованими ресурсами. Версія кешу походить від вмісту інвентарю. Якщо обов’язковий файл недоступний чи його ревізія відрізняється, відхилити встановлення нового воркера. Активний воркер обслуговує стартову навігацію й відповідні ресурси з одного знімка. Застарілі кеші видаляти лише після активації успішно підготовленого воркера, коли попередні вкладки закриті. Підшлях застосувати до документа, іконок і URL воркера. Виключити dev-реєстрацію.
- [ ] Додати workflow для `main`, який встановлює за lockfile, перевіряє збірку й завантажує `out/` до Pages із підшляхом, отриманим із конфігурації Pages. Публікацію перевіряти після налаштування GitHub Pages для репозиторію.
- [ ] Запустити `pnpm test:e2e:pwa`, `pnpm lint` і кореневий `pnpm build`. Перевірити обидва варіанти `basePath`, ізоляцію scope та успішне офлайн-оновлення.
- [ ] Закомітити `feat: add offline support and GitHub Pages deployment`.

## 6. Приймання

**Файл** — оновити `README.md` з командами локального запуску, збірки, тестів і порядком перевірки встановлення.

- [ ] Запустити `pnpm lint`, `pnpm test`, `pnpm test:e2e`, `pnpm test:e2e:pwa`. Кожна команда має завершитися з кодом 0.
- [ ] На Safari iPhone і Chrome Android перевірити запит дозволів, фінальне розпізнавання в обох мовах, готовність без додаткового натискання, фізичний струс, випадки відмови й установлення. За наявності реальної HTTPS-адреси повторити офлайн-перезапуск у встановленій PWA. Окремо пройти десктопний сценарій із клавіатурою й зменшеним рухом.
- [ ] Внести результати перевірки до підсумку реалізації. Якщо пристрій або Pages недоступні, вказати конкретні неперевірені сценарії. Зафіксувати команди і спосіб запуску в `README.md` та закомітити `docs: describe Magic Ball setup and acceptance checks`.
