# Dokumentacja techniczna — Blueprint Minions

Stan opisany: **3 grudnia 2026 r.** Bazowy commit implementacji: `b2ba439`.
Instrukcja przejęcia pracy: [KONTYNUACJA.md](KONTYNUACJA.md).

## 1. Cel systemu i stan wdrożeń

Projekt jest materiałem do ćwiczeń z AI w SDLC. Zawiera aplikację z celową
literówką, własny portal zgłoszeń i lokalnego agenta przygotowującego poprawki
do przeglądu przez człowieka. Stripe Minions stanowi inspirację procesu;
projekt nie integruje się z usługami Stripe. Katalog `youtrack` zawiera własną
aplikację, bez integracji z produktem JetBrains YouTrack.

| Element | Technologia | Stan |
| --- | --- | --- |
| Formularz `polaris-claims` | HTML, CSS, JS, statyczny słownik JSON | Wdrożony na `minion.e-steuer.cloud` |
| Portal Minion Desk | Cloudflare Worker, HTML renderowany na serwerze, D1 | Wdrożony na `tasks.e-steuer.cloud`; tworzenie, edycja i sześć statusów |
| Minion | Node.js, OpenAI Responses API, Git, GitHub REST API, Docker | Implementacja lokalna, bez wdrożenia na Cloudflare |
| Przycisk „Napraw z AI” i raporty | Nowy kod portalu, lokalny binding Miniona | Dostępne lokalnie; nie zostały opublikowane |

Kod na `main` zawiera więcej funkcji niż aktualny portal produkcyjny. Produkcja
portalu odpowiada etapowi `2737e90`; etap `b2ba439` dodaje lokalną integrację AI.
Ostatnie polecenie użytkownika zabrania na razie wdrażania agenta na Cloudflare.

## 2. Struktura repozytorium

| Ścieżka | Odpowiedzialność |
| --- | --- |
| `formularz/public/index.html`, `styles.css`, `app.js` | Formularz i jego walidacja w przeglądarce |
| `formularz/public/locales/pl.json` | Tłumaczenia; klucz `claim.submit` zawiera celowy błąd |
| `formularz/scripts/` | Serwer lokalny i budowanie statycznych zasobów |
| `youtrack/src/tasks.js` | Walidacja, odczyt, zapis, edycja, statusy i eksport Markdown |
| `youtrack/src/worker.js` | Routing HTTP portalu i API |
| `youtrack/src/views.js` | Lista, szczegóły i formularz tworzenia/edycji |
| `youtrack/src/minion.js` | Autoryzacja operatora, walidacja i przyjęcie naprawy |
| `youtrack/src/minion-views.js` | Formularz naprawy i raport przebiegu |
| `youtrack/migrations/` | Wersjonowany schemat SQLite/D1 |
| `youtrack/scripts/local-db.mjs` | Lokalny adapter D1 oparty o `node:sqlite` |
| `youtrack/scripts/serve.mjs` | Lokalny serwer portalu i podłączenie agenta |
| `agent/src/policy.js` | Ograniczenia wejścia, wyszukiwanie i dokładne zamiany tekstu |
| `agent/src/runner.js` | Przebieg naprawy, dwie próby i decyzja o publikacji |
| `agent/src/local.js` | Kolejka lokalna, gotowość, raporty i aktualizacja statusu zgłoszenia |
| `agent/src/sandbox.js` | Osobny klon Git, kontrole w Dockerze, commit i push |
| `agent/src/openai.js` | Planowanie poprawki przez Responses API i JSON Schema |
| `agent/src/github.js` | Tworzenie Pull Request |
| `agent/config.json` | Zaufany profil repozytorium i komendy weryfikacji |
| `agent/SKILL.ms` | Blueprint procesu D/A/H dostarczony przez użytkownika |

## 3. Formularz szkody i US-01

Formularz działa bez backendu zgłoszeń szkód. Poprawne wypełnienie daje lokalny
komunikat; dane nie są wysyłane ani przechowywane. Jedyny fetch pobiera statyczne
tłumaczenia. Dane wprowadzane do ćwiczeń powinny być fikcyjne.

Przedmiot ćwiczenia:

| Właściwość | Wartość |
| --- | --- |
| Zgłoszenie | `agent1`, tytuł zaczynający się od `US-01` |
| Serwis | `polaris-claims` |
| Plik | `formularz/public/locales/pl.json` |
| Klucz | `claim.submit` |
| Błędna treść | `Zgłoś szkodęę` |
| Oczekiwana treść | `Zgłoś szkodę` |

US-01 nie zostało zrealizowane. Literówka pozostaje celowo w kodzie i aplikacji.
Kryteria obejmują zmianę samej etykiety, brak zmiany walidacji/danych/API oraz
budowanie i regresję wizualną w CI/CD. Regresja wizualna i pipeline CI/CD nie są
jeszcze przygotowane; udany build nie stanowi dowodu spełnienia całego zgłoszenia.

## 4. Portal i model danych

Portal renderuje HTML na serwerze i obsługuje formularze bez JavaScript.
Identyfikator `agentN` powstaje z liczbowego klucza `number`; nadaje go baza,
a klient nie może go nadpisać. Edycja zachowuje ID, adres i datę utworzenia.

### Migracje

| Plik | Zmiana | Produkcja |
| --- | --- | --- |
| `0001_tasks.sql` | Tabela `tasks`, początkowe statusy, seed US-01 | Zastosowana |
| `0002_task_statuses.sql` | Rozszerzenie CHECK o Code Review, Testy, Odrzucone; zachowanie danych i sekwencji numerów | Zastosowana |
| `0003_minion_runs.sql` | Przebiegi agenta i unikalny indeks aktywnego runu dla zgłoszenia | Przygotowana lokalnie, niezastosowana zdalnie |

Tabela `tasks` przechowuje: `number`, `title`, `story`, `acceptance`, `service`,
`priority`, `status`, `created_at`. Czas jest zapisany w UTC, a interfejs pokazuje
datę dla Europe/Warsaw. Priorytety: `low`, `normal`, `high`.

| Kod statusu | Etykieta |
| --- | --- |
| `open` | Otwarte |
| `in_progress` | W realizacji |
| `code_review` | Code Review |
| `testing` | Testy |
| `done` | Zamknięte |
| `rejected` | Odrzucone |

Tabela `minion_runs` przechowuje UUID, numer zgłoszenia, stan, wejście JSON,
raport JSON oraz daty utworzenia i aktualizacji. Raport obejmuje m.in. gałąź,
próby, pliki, wyniki kontroli i URL PR. Klucz operatora nie trafia do tabeli.
Indeks częściowy dopuszcza najwyżej jeden run `queued`/`running` na zgłoszenie.
Klucz obcy wskazuje `tasks(number)`; trzeba go uwzględniać w przyszłych migracjach.

## 5. Kontrakty HTTP

### Portal i API dostępne w produkcji

| Metoda i ścieżka | Wynik |
| --- | --- |
| `GET /tasks` | Lista, wyszukiwanie i filtry |
| `GET /tasks/new` | Nowe zgłoszenie |
| `POST /tasks` | Zapis formularza i przekierowanie |
| `GET /tasks/agentN` | Szczegóły |
| `GET /tasks/agentN/edit` | Edycja |
| `POST /tasks/agentN/edit` | Aktualizacja i przekierowanie |
| `GET /api/tasks` | `{ tasks, total, limit, offset }` |
| `POST /api/tasks` | Utworzenie, `201` i `Location` |
| `GET /api/tasks/agentN` | Obiekt zgłoszenia |
| `PUT /api/tasks/agentN` | Aktualizacja kompletu pól, `200` |
| `GET /api/tasks/agentN.md` | Treść Markdown |

Lista przyjmuje `q`, `status`, `limit` i `offset`. Domyślny limit to 50,
maksymalny 100; porządek od najnowszego numeru. Błędne dane zapisu dają `422`,
nieistniejące ID `404`. Cały payload zapisu zgłoszenia ma limit 64 KiB.

### Integracja Miniona dostępna lokalnie

| Metoda i ścieżka | Wynik |
| --- | --- |
| `GET /tasks/agentN/repair` | Potwierdzenie lokalizacji i zamiany tekstu |
| `POST /tasks/agentN/repair` | Autoryzowane uruchomienie z formularza |
| `POST /api/tasks/agentN/repair` | Uruchomienie przez JSON; `202` z `runId` |
| `GET /api/tasks/agentN/runs` | `{ run }`, ostatni przebieg albo `null` |

JSON uruchomienia zawiera `location`, `incorrectText`, `correctText`.
Nagłówek `Authorization: Bearer KLUCZ_OPERATORA` jest wymagany dla API;
formularz ma pole hasłowe. Pozostały kontekst pobierany jest ze zgłoszenia,
a repozytorium pochodzi z konfiguracji serwera. Limit payloadu naprawy to 8 KiB.
Brak autoryzacji daje `403`, konflikt `409`, brak gotowego agenta `503`.

## 6. Przepływ lokalnego Miniona

```mermaid
flowchart TD
  UI[Przeglądarka: Napraw z AI] --> Portal[Portal lokalny: Worker handler]
  Portal --> DB[(SQLite: tasks i minion_runs)]
  Portal --> Dispatcher[Binding MINION.fetch i kolejka Node]
  Dispatcher --> Runner[Orkiestrator: maksymalnie dwie próby]
  Runner --> Git[Osobny klon Git i gałąź minion/agentN-UUID]
  Runner --> Model[OpenAI: wybór wystąpień tekstu]
  Model --> Patch[Deterministyczna zamiana tekstu]
  Patch --> Docker[Kontrole w Dockerze bez sieci]
  Docker --> Decision{Weryfikacja poprawna?}
  Decision -->|Nie| Retry[Druga próba albo raport dla człowieka]
  Decision -->|Tak, publikacja włączona| PR[Commit, push gałęzi i GitHub PR]
  Decision -->|Tak, publikacja wyłączona| Verified[Raport verified bez PR]
  PR --> DB
  Verified --> DB
  Retry --> DB
```

1. Operator potwierdza dane naprawy. Lokalizacja i teksty US-01 są podpowiadane
   z kryteriów akceptacji; nie jest to dowolne wykonywanie instrukcji z opisu.
2. System sprawdza operatora, gotowość usług, zakres literówki i status zgłoszenia.
   Naprawę można rozpocząć dla `open`, `in_progress` lub `rejected`.
3. Atomowe przyjęcie runu sprawdza, czy treść zgłoszenia się nie zmieniła i czy
   nie istnieje inna aktywna instancja. Aktywny run blokuje edycję i powtórne kliknięcie.
4. Zgłoszenie przechodzi do `in_progress`. Kolejka lokalnego procesu wykonuje runy po kolei.
5. Osobny klon pobiera aktualną gałąź bazową z GitHub. Model wybiera wystąpienia
   z dostarczonej listy, a kod wykonuje ścisłą zamianę błędnego tekstu na poprawny.
6. Weryfikacja sprawdza diff, wynikowy tekst, składnię i build. Dla wymaganego
   testu wizualnego brak konfiguracji oznacza niepowodzenie, nie pominięcie testu.
7. Po pierwszej nieudanej weryfikacji model otrzymuje nazwy nieudanych kontroli.
   Kolejna próba powstaje względem oryginalnego kodu. Po dwóch próbach run wymaga człowieka.
8. Udana publikacja tworzy PR i ustawia `code_review`. Minion nie wykonuje merge ani deploy.

### Stany przebiegu

| Stan runu | Znaczenie i status zgłoszenia |
| --- | --- |
| `queued` / `running` | Oczekiwanie lub realizacja; zgłoszenie `in_progress` |
| `succeeded` | PR utworzony; zgłoszenie `code_review` |
| `verified` | Kontrole poprawne, publikacja wyłączona; zgłoszenie wraca do `open` |
| `human_required` | Niejednoznaczność, błąd lub limit prób; zgłoszenie wraca do `open`, raport wymaga człowieka |
| `rejected` | Nieprawidłowe wejście wykryte przez runner; raport odrzucenia |

Stan runu i status zgłoszenia są odrębne. `human_required` nie jest dodatkowym
statusem na liście zgłoszeń. Odrzucenie przed przyjęciem runu nie tworzy przebiegu.
Po restarcie przerwane runy są oznaczane jako wymagające człowieka, bez automatycznej
powtórki. Jest to celowe: gałąź lub PR mogły powstać przed awarią.

## 7. Konfiguracja, bezpieczeństwo i granice izolacji

`agent/config.json` to profil zaufanego operatora: repozytorium, `main`,
`formularz/public/`, limit dwóch prób oraz listy poleceń weryfikacji.
Model ani zgłoszenie nie dostarczają poleceń do wykonania.

`agent/.env` zawiera wartości lokalne. Szablon: `agent/.env.example`.

| Zmienna | Znaczenie |
| --- | --- |
| `OPENAI_API_KEY` | Klucz OpenAI API |
| `OPENAI_MODEL` | Model; szablon wpisuje `gpt-4.1-mini` |
| `GITHUB_TOKEN` | Token tylko do wskazanego repo, Contents i Pull requests: write |
| `MINION_OPERATOR_TOKEN` | Minimum 32 znaki; autoryzacja uruchomienia |
| `MINION_SANDBOX_IMAGE` | Domyślnie `node:24-bookworm-slim` |
| `MINION_PUBLISH_PR` | Domyślnie `false`; `true` włącza publikację po pozytywnej weryfikacji |

Tryb bez publikacji nadal wywołuje OpenAI i pobiera repozytorium. Nie jest atrapą modelu.
Natomiast automatyczne testy projektu używają atrap i nie tworzą realnych PR.

Kontrole w Dockerze dostają kopię kodu, nie dostają kluczy agenta i nie mają sieci.
Źródło jest montowane tylko do odczytu. Limity obejmują pamięć, CPU, PID i czas.
Orkiestracja, Git i zamiana tekstu nadal działają na hoście w osobnym katalogu;
nie jest to pełny Cloudflare Sandbox. Gałąź główną trzeba dodatkowo chronić
regułami GitHub — token Contents sam z siebie nie ogranicza zapisu do jednej gałęzi.

Obsługiwane poprawki dotyczą JSON/HTML/TXT w dozwolonym katalogu. Zmiany
logiki JS/TS, zależności i konfiguracji nie są obsługiwane automatycznie.
Model otrzymuje kontekst tekstowy jako dane, z zakazem wykonywania zawartych tam instrukcji.

Portal produkcyjny jest demonstracyjny i nie ma logowania do odczytu, tworzenia
ani edycji zgłoszeń. Klucz operatora dotyczy lokalnej funkcji uruchomienia agenta.
Nie należy utożsamiać go z kompletnym systemem uwierzytelniania portalu.

## 8. Weryfikacja i znane braki

Na bazowym etapie przeszło **27 testów** agenta i portalu. Sprawdzono składnię,
build, lokalne endpointy HTTP oraz bundlowanie portalu przez Wrangler `--dry-run`.
Nie wykonano realnego wywołania modelu, testu kontenera ani utworzenia PR przez Miniona.
Na poprzednim komputerze nie było skonfigurowanych kluczy agenta, a silnik Docker
Desktop nie działał. Są to fakty o tamtym środowisku, nie założenia o nowym komputerze.

Do dokończenia:

- Rzeczywista regresja wizualna i powtarzalne środowisko jej wykonywania.
- Konfiguracja sekretów, Docker i pierwszy kontrolowany przebieg end-to-end.
- Sprawdzenie uprawnień tokena i ochrony gałęzi na GitHub.
- Ewentualna migracja do Cloudflare Sandbox, trwałej kolejki i mechanizmu odzyskiwania.
- Przed publicznym uruchamianiem agenta: tożsamość użytkowników, autoryzacja i limity uruchomień.

Brak `visualCheck` blokuje PR dla obecnego US-01. Nie zastępuj tego testem,
który zawsze kończy się powodzeniem. Kolejka lokalna w pamięci nie jest docelowym
rozwiązaniem dla awarii i rozproszonego wykonania.

## 9. Cloudflare i dalsze wdrożenia

Konfiguracje: `formularz/wrangler.jsonc` i `youtrack/wrangler.jsonc`.
Nazwy Workerów: `polaris-claims`, `minion-tasks`. Binding bazy: `DB`, nazwa D1:
`minion-tasks`. Istniejący identyfikator bazy i konta są w konfiguracji; nie są sekretami.
Nie twórz drugiej bazy w ramach zwykłej aktualizacji.

Dotychczas publikowano ręcznie Wranglerem `4.170.0`. W repozytorium nie ma
skonfigurowanego pipeline CI/CD. Push do GitHub jest zapisem kodu, a nie krokiem
wdrożenia wykonywanym przez naszą implementację.

Nie publikuj aktualnego portalu bez świadomego planu integracji AI: nowy kod
odczytuje tabelę `minion_runs`, której nie ma jeszcze w produkcyjnym D1.
Przyszłe wdrożenie wymaga migracji `0003`, właściwego backendu Miniona i autoryzacji.
Do tego czasu używaj lokalnego serwera. Polecenia wdrożeniowe z istniejących README
nie stanowią zgody na wdrożenie teraz.
