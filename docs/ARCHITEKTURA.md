# Dokumentacja techniczna — Blueprint Minions

Stan opisany: **3 grudnia 2026 r.** Bazowy commit implementacji: `b2ba439`.
Instrukcja przejęcia pracy: [KONTYNUACJA.md](KONTYNUACJA.md).






## Synchronizacja repozytorium — 3 grudnia 2026

Aktualny zestaw zmian obejmuje uruchomienie lokalne, wdrożony backend Cloudflare, publiczny dostęp bez hasła, reset demonstracji, automatyczne wyszukiwanie literówki, OpenAI/Gemini, poprawkę redirect=manual, testy i diagramy blueprintu. Repozytorium sylwester-steuer-bot/blueprint-minions, gałąź main. Sekrety agent/.env, dane .local/ i .wrangler/ oraz node_modules/dist nie należą do commita. Na kolejnym komputerze wykonaj npm ci; konfigurację prywatną przygotuj według .env.example. 83 testy Node i build sprawdzone przed zapisem. Nie scalano gałęzi Miniona i zachowano celową literówkę.

## Poprawka wywołania LLM w Cloudflare — 3 grudnia 2026

- Zgłoszony przebieg 1b74f8b6-279e-45cb-93e5-61f573a0036d kończył się przy plannerze (próba 1, znaleziony plik, brak zmian i kontroli). Klucze były skonfigurowane. Rzeczywista lokalna analiza Gemini zwróciła HTTP 200 / action=fix, natomiast diagnostyka Worker zgłosiła natychmiastowy TypeError dotyczący redirect.
- Przyczyna: redirect=error obsługiwany przez Node.js nie działał w runtime Workers. Adaptery OpenAI/Gemini używają teraz redirect=manual i odrzucają odpowiedzi 3xx, bez przekazywania kluczy pod inny adres. Publisher GitHub też jawnie blokuje śledzenie przekierowań.
- Dodano agent/src/errors.js: bezpieczne kody i etapy błędu, HTTP status bez surowych odpowiedzi dostawcy. Runner i widok raportu rozróżniają błąd modelu, timeout, ucięcie odpowiedzi i publikację GitHub. Nowe runy podają konkretniejszą przyczynę; raporty historyczne nie są nadpisywane.
- Wewnętrzny POST /__minion/model-check wymaga sekretu operatora i odrzuca Origin. Może sprawdzić samo połączenie albo scenario=last-run: klon, wyszukanie kandydatów i rzeczywistą decyzję LLM, bez zapisu plików, runów, commita i PR. Po resecie korzysta z początkowego zgłoszenia. Nie wystawia sekretów ani dowolnego wykonania kodu.
- Przeszło 83 testy. Poprawkę opublikowano na Cloudflare (123e6d74-9bbd-44e6-b46c-7535742437cb). Rzeczywista diagnostyka w chmurze przeszła: Gemini gemini-3.8-flash zwrócił action=fix dla jednego znalezionego kandydata, w około 55 sekund; nie zapisano plików ani PR. Dowód w .local/cloud-model-diagnosis.json. Lokalny sposób startu i klucze zachowane. Klucza nie trzeba ponownie podawać w formularzu; w razie zmiany są to sekrety Workera blueprint-minions, Settings / Variables and Secrets.

## Cloudflare i zachowany start lokalny — wdrożenie 3 grudnia 2026

Końcowa wersja Workera: ec263db3-606e-4d91-b36e-8a62e22c2faa. Potwierdzono ponownie ready=true i brak sekretów w odpowiedziach stron/API. Dla publikacji PR dodano jawny User-Agent GitHub API; osiem odpowiednich testów integracji/publikacji przeszło po tej zmianie.

Użytkownik wyraźnie zlecił publikację pod minion.e-steuer.cloud, z zachowaniem dotychczasowego npm start. Starszy zakaz wdrażania już nie obowiązuje. Lokalny Worker i Node/Docker pozostają oddzielnym wariantem; blueprint SKILL.md oraz grafika nadal opisują wersję lokalną.

- Dodano wrangler.cloud.jsonc i src/cloud-worker.js. Chmura korzysta z istniejącego portalu/formularza oraz wspólnego runnera/polityki/LLM. src/cloud/queue.js: Durable Object z alarmem, kolejka rekordów D1, cron co minutę, watchdog 12 minut i zakończenie przerwanych runów bez ponawiania publikacji.
- src/cloud/workspace.js i sandbox.js: osobne kontenery do Git i testów. Testowy bez sieci i sekretów; setpriv usuwa capabilities, ustawia UID/GID 1000 i no-new-privs. Obraz agent/cloud/Dockerfile zawiera Git, Chromium i zaufane testy; Dockerfile.dockerignore dopuszcza tylko pliki obrazu, bez env i lokalnych danych.
- scripts/deploy-cloud.mjs / npm run cloud:deploy: eksport zdalnej bazy i przypisania domeny do .local/cloud-backups/, migracje zachowujące dane, Worker na adresie technicznym, sekrety backendu, rzeczywiste sprawdzenie kontenerów bez LLM/PR, dopiero potem zmiana przypisania minion.e-steuer.cloud. Instrukcja: docs/CLOUDFLARE.md. npm run cloud:build to dry-run, cloud:logs to logi. Lokalne npm start i rootowy wrangler.jsonc nie przechodzą na backend chmurowy.
- Sprawdzono konto: Workers Paid aktywny; docelowa domena przed zmianą należała do Workera polaris-claims, portal tasks.e-steuer.cloud do minion-tasks. Zdalny D1 minion-tasks zawierał jedno zgłoszenie; wykonano eksport i zastosowano migracje do 0007 bez resetu. Cloudflare-config używa tego D1, lokalna baza pozostaje w .wrangler/state/.
- Przeszło 76 testów Node, build lokalny i chmurowy dry-run. W osobnych kontenerach Docker adapter chmurowy przeszedł diff/składnię/build/regresję na klonie GitHub bez modelu i PR; probe potwierdził brak sieci, sekretów i capabilities. Natywny podgląd kontenerów Wrangler na Windows wymaga WSL, dlatego sprawdzenie natywnego API jest etapem wdrożenia na adres techniczny, przed przełączeniem domeny.
- Wdrożenie ukończone: https://minion.e-steuer.cloud, Worker blueprint-minions. /tasks, /formularz/, /demo/reset i /api/minion/status sprawdzone HTTP; runtime=cloudflare, ready=true, Gemini zgodny z lokalną konfiguracją, publikacja PR włączona. Zachowano jedno istniejące zgłoszenie i celową literówkę. Techniczny workers.dev jest wyłączony. Kontrola natywnego wykonania przeszła (diff, składnia, build, regresja), w tym brak sieci/sekretów/capabilities w kontenerze testowym. Nie wywoływano LLM i nie tworzono PR w ramach testu wdrożenia. Dowód i ścieżka kopii w .local/cloud-deployment.json, log przełączenia w .local/cloud-cutover.log.

## Mapa wykonania agenta — aktualizacja 3 grudnia 2026

W agent/README.md dodano sekcję „Gdzie działa agent i jak komunikuje się z LLM”: mapa modułów, przepływ local → runner → planner, argumenty input/candidates/failures/attempt i odpowiedź modelu. Rozróżniono opisowy SKILL.md od rzeczywistych instrukcji w planner-contract.js oraz wybór wystąpień przez LLM od deterministycznej zamiany i kontroli. Zmiana wyłącznie dokumentacyjna.

## Blueprint lokalny — aktualizacja 3 grudnia 2026

Na prośbę użytkownika agent/SKILL.md opisuje teraz faktyczną implementację lokalną: Node.js i lokalny most D1, kolejkę w pamięci, osobne klony/gałęzie, kontrole w Dockerze, OpenAI/Gemini, automatyczne wyszukiwanie pliku, dwie próby i opcjonalną publikację PR. Dokument rozróżnia status raportu human_required od statusu zgłoszenia Otwarte oraz opisuje odzyskanie po restarcie, zakres US-01 i reset. Cloudflare Sandbox pozostaje przyszłym etapem. Poprawiono odnośniki po zmianie nazwy z SKILL.ms na SKILL.md; starego pliku nie ma już w repozytorium. Zmieniono wyłącznie dokumentację, bez uruchamiania serwera, modelu, resetu ani publikacji.

## Dostęp publiczny bez hasła — aktualizacja 3 grudnia 2026

Ta decyzja zastępuje wcześniejszy wybór wspólnego konta. Użytkownik polecił całkowicie usunąć logowanie. Bieżące ustawienie MINION_AUTH_MODE=public obowiązuje w rootowym wrangler.jsonc, agent/.env.example, lokalnym prywatnym agent/.env oraz domyślnym starcie. Nie przywracaj konta lub Cloudflare Access bez kolejnego zlecenia.

- src/public-access.js obsługuje tryb publiczny; wspólny i starszy Worker portalu stosują go przed routami. operator-auth przyznaje automatyczną obsługę naprawy/resetu bez sesji i hasła. Każdy z adresem instancji ma te możliwości. Nadal wymagany jest zgodny Origin przy zmianach danych, a klucz operatora pozostaje wewnętrznym sekretem backendu.
- Usunięto Wyloguj z menu. /login i /logout w trybie publicznym przekierowują odczyt na stronę główną. Wyczyszczono lokalne DEMO_LOGIN_USERNAME/DEMO_PASSWORD_HASH/DEMO_SESSION_SECRET oraz usunięto ignorowany .local/shared-account.txt. Klucze LLM/GitHub i flagi PR zachowane. Starszy kod konta i migracja 0007 pozostają opcjonalne dla zgodności, bez aktywnego logowania.
- Reset nadal wymaga potwierdzenia, tworzy kopię i blokuje queued/running. 70 testów Node oraz build przeszły, w tym publiczny dostęp do stron/API/naprawy/resetu bez sesji i odrzucanie obcego lub brakującego Origin. Nie resetowano danych użytkownika, nie wywoływano modelu i nie publikowano PR ani Cloudflare.
- Jeśli Access już chroni docelową domenę na koncie, trzeba go wyłączyć przy właściwym wdrożeniu. Sama zmiana kodu nie modyfikuje konta Cloudflare. Docelowy adres nadal minion.e-steuer.cloud.

## Wyszukiwanie literówki bez wskazywania pliku — aktualizacja 3 grudnia 2026

- Formularz Napraw z AI ma pole pageContext („Formularz lub miejsce na stronie”) zamiast wymaganego location. Domyślna podpowiedź bierze naturalny opis z kryteriów albo serwis/tytuł zgłoszenia. Błędna i poprawna treść nadal są potwierdzane. Backend zapisuje kontekst razem z opisem zgłoszenia do input_json, bez sekretu operatora.
- validateRepair normalizuje brak/puste location do config.sourceRoot. pageContext ma limit 500 znaków; przy braku korzysta z opisu. Stare API ze ścieżką działa, a walidacja traversal/obcego repo/pliku poza zakresem pozostaje. Ta zmiana nie rozszerza sourceRoot: nadal formularz/public/ oraz JSON/HTML/TXT.
- Nowy agent/src/discovery.js dodaje do kandydatów translationKey i pageHints (tytuły, formularze, nagłówki, fragmenty odwołań data-i18n). Analiza jest statyczna, ograniczona do 20 stron i maksymalnie 40 wystąpień; nie wykonuje skryptów i nie pobiera URL użytkownika. Model OpenAI/Gemini otrzymuje kontekst i ma zwrócić human przy niejednoznaczności, zamiast poprawiać wszystkie takie same teksty.
- Runner raportuje discovery: zakres, opis miejsca, liczbę kandydatów i pliki; portal wyświetla to w raporcie. Brak wyniku, nadmiar wyników i decyzja human proszą o doprecyzowanie. Nadal maksymalnie dwie próby, oddzielna gałąź, kontrola diff, brak merge/deploy. Weryfikacja wizualna pozostaje profilem US-01 — nie uogólniono jej przez wyłączenie kontroli.
- Weryfikacja: 67 testów Node, build i składnia agenta przeszły. Nowe testy obejmują dwa formularze z tą samą literówką, wybór jednego przez kontekst, API bez pliku, zgodność starszego API, ochronę zakresu i brak zmian przy niejednoznaczności. Sprawdzono rzeczywiste lokalne źródła: bez wskazywania pliku odnaleziono pl.json, claim.submit i formularz szkody. Obejrzano nowy formularz desktop/mobile bez przewijania poziomego. Nie wywoływano prawdziwego LLM, nie utworzono PR, nie poprawiano celowej literówki i nie wdrażano Cloudflare. Serwera nie uruchamiano.

## Wspólne konto — aktualizacja 3 grudnia 2026

Ta sekcja zastępuje wcześniejszy plan obowiązkowego logowania przez Cloudflare Access. Użytkownik wybrał jedno wspólne konto bez kodów e-mail. Docelowy adres całej aplikacji: minion.e-steuer.cloud (portal /tasks, formularz /formularz/, reset /demo/reset). Użytkownik rozpoczął przygotowanie wdrożenia, ale w tej zmianie niczego nie publikowano.

- Nowe moduły src/shared-account.js, account-routes.js i account-view.js: /login, /logout, sesja oraz ochrona całej aplikacji, w tym API i zasobów. Publiczny jest tylko formularz logowania i jego CSS. Starszy worker portalu też sprawdza shared-account. operator-auth traktuje poprawną sesję jako automatyczną autoryzację naprawy/resetu, bez ujawniania klucza operatora.
- Migracja 0007_shared_account.sql: shared_sessions (HMAC tokenu, expires_at) i shared_login_attempts. Hasło: PBKDF2-SHA256/100000 z losową solą. Token sesji: losowe 256 bitów, HttpOnly/SameSite=Lax, Secure i prefiks __Host- pod HTTPS, czas 12 godzin. Wylogowanie usuwa sesję w D1, GET wymaga potwierdzenia POST. Zmiana loginu/hashu hasła/sekretu unieważnia sesje; restart i reset demonstracji je zachowują. HTTPS wymagane poza loopback.
- Limit: 10 prób/15 minut na HMAC adresu CF-Connecting-IP (nagłówki proxy ignorowane lokalnie). Licznik jest atomowy w D1; po sukcesie zerowany, po upływie okna usuwany. POST wymaga Origin aplikacji, formularz ma ograniczony rozmiar, przekierowania pozostają lokalne. Brak sekretów albo błąd D1 oznacza odmowę dostępu.
- npm run account:setup generuje prywatną konfigurację, ustawia shared-account w agent/.env i zapisuje jawne dane do przekazania operatorowi w ignorowanym .local/shared-account.txt. Nie drukuje hasła. Domyślnie nie nadpisuje istniejącego konta; --rotate generuje nowe hasło/sekret. W Git wyłącznie placeholdery .env.example. Istniejących kluczy LLM/GitHub i flag PR nie zmieniono. W ramach tej zmiany nie uruchamiano ani nie restartowano głównego serwera. Wykryto serwer uruchomiony przez użytkownika; konfiguracja konta zostanie wczytana po jego kolejnym restarcie.
- Rootowy wrangler.jsonc używa shared-account; domyślny nowy .env.example nadal pozwala uruchomić local. scripts/start.mjs przekazuje konfigurację konta jako prywatne bindingi, bez kluczy dostawców LLM/GitHub w Workerze. Do wdrożenia trzeba dodać Worker Secrets DEMO_LOGIN_USERNAME, DEMO_PASSWORD_HASH, DEMO_SESSION_SECRET oraz osobny MINION_OPERATOR_TOKEN i zastosować migracje. Backend agenta w chmurze nadal wymaga implementacji; samo wrangler deploy nie zapewni napraw AI.
- Weryfikacja: 62 testy Node i build przeszły. Na osobnej rzeczywistej bazie Workers/D1 sprawdzono PBKDF2, logowanie, sesję, dostęp do portalu/resetu i wylogowanie. Obejrzano formularz na desktop/mobile, bez przewijania poziomego. Testy obejmują zmianę hasła, expiry, błędną sesję, CSRF, limit prób, blokadę przy awarii oraz zachowanie sesji po resecie. Nie resetowano danych użytkownika, nie wywoływano modelu i nie tworzono PR.

## Reset demonstracji ze strony — aktualizacja 3 grudnia 2026

- Menu portalu prowadzi do /demo/reset. GET pokazuje zakres i wymaga potwierdzenia w formularzu; POST /demo/reset przywraca dane i przekierowuje na wynik. Alternatywny endpoint JSON: POST /api/demo/reset (confirmation=RESET i requestId UUID v4). Żadna operacja GET nie resetuje danych.
- Migracja 0006_demo_reset.sql dodaje demo_backups i demo_state. Moduły src/demo-{data,reset,reset-view,routes}.js implementują seed US-01, transakcję D1.batch, widok i routing. Seed używa bieżącego origin dla adresu formularza, również pod przyszłą domeną Cloudflare.
- Jeden atomowy batch zapisuje pełne zgłoszenia, raporty i numerację do kopii JSON, czyści dane, przywraca agent1/open/pusty PR oraz ustawienie etykiety. queued/running blokują zapis. requestId jest idempotentny: ponowienie ukończonego resetu nie usuwa późniejszych danych. Błąd w środku operacji cofa również zapis kopii.
- GET /demo/backups/{UUID} pobiera autoryzowaną kopię JSON. Kopie zostają w D1 po kolejnych resetach; strona pokazuje pięć ostatnich. Nie dodano importu kopii. Reset jest wspólny dla wszystkich użytkowników instancji; ekran wyraźnie o tym informuje.
- Dostęp: wyłącznie automatyczny tryb local lub cloudflare-access. POST wymaga zgodnego Origin, potwierdzenia i poprawnego UUID; klucz operatora nie trafia do HTML. Tryb operator-token nie udostępnia resetu ze strony. Przy przyszłym udostępnieniu znajomym należy dodać ich do polityki Access; niczego jeszcze nie opublikowano.
- Formularz pobiera słownik bez cache. Serwowany /formularz/locales/pl.json uwzględnia demo_state.label_override; reset strony przywraca widoczną literówkę bez modyfikowania niezmiennych zasobów Workera i Git. To reset scenariusza, nie rollback wdrożenia. CLI nadal tworzy kopię SQL i słownika, a dodatkowo czyści runtime override; zachowuje kopie z UI. Pozostawiaj PR-y bez merge dla kolejnych pokazów agenta.
- Weryfikacja: 56 testów Node, build i 4 testy regresji wizualnej przeszły. Na osobnej rzeczywistej bazie Workers/D1 sprawdzono reset, kopię, etykietę, origin i bezpieczne ponowienie POST. Obejrzano widok desktop/mobile bez poziomego przewijania. Bieżące dane użytkownika nie były resetowane, nie wywoływano modelu i nie utworzono PR.

## Klucz operatora po stronie serwera — aktualizacja 3 grudnia 2026

- Domyślne `npm start` ustawia `MINION_AUTH_MODE=local`. Formularz naprawy nie zawiera pola ani wartości operatorToken; klucz jest brany z env dopiero po serwerowej autoryzacji. Nie trafia do danych runu, raportu ani przeglądarki.
- Local wymaga pełnego lokalnego mostu oraz loopback URL. POST wymaga zgodnego Origin; cross-site, obcy host i brak Origin są odrzucane. Ręczny tryb `operator-token` pozostaje dostępny, także dla dotychczasowych klientów API.
- Dodano `youtrack/src/operator-auth.js`, zależność jose 6.2.19 i tryb `cloudflare-access`: weryfikacja RS256, kluczy z /cdn-cgi/access/certs, issuer, AUD, exp, iat i nbf. `CF_ACCESS_TEAM_DOMAIN` jest ograniczony do poprawnej domeny zespołu cloudflareaccess.com, a brak/niepoprawny token oznacza odmowę dostępu.
- Rootowy wrangler.jsonc ma domyślnie cloudflare-access. Skrypt lokalny nadpisuje go na local (albo jawny tryb z agent/.env). W trybie Access wspólny Worker chroni całą aplikację; run_worker_first pozostaje true. Legacy portal ma weryfikację również przed samym uruchomieniem naprawy.
- W prywatnym .env dodano wyłącznie brakujące ustawienia trybu i placeholdery Access; istniejących sekretów i flag publikacji nie zmieniano. Przyszłe wartości operatora trzeba dodać do Cloudflare jako Worker Secret. Nie skonfigurowano ani nie opublikowano aplikacji Access na koncie użytkownika.
- Przeszło 51 testów Node oraz build i składnia. Tokeny podpisane testowymi kluczami sprawdzono lokalnie: prawidłowy zaakceptowany; zły podpis, issuer, AUD, exp, nbf oraz brak/niepełna konfiguracja odrzucane. Test lokalnego POST bez klucza potwierdził przyjęcie naprawy na atrapach bez ujawnienia sekretu.
- Dalsze przygotowanie Cloudflare obejmuje rzeczywisty backend agenta/sandbox, kolejkę, migracje i konfigurację Access. Obecna zmiana nie jest wdrożeniem; dotychczasowy zakaz wdrażania pozostaje aktualny.

## Regresja wizualna US-01 — aktualizacja 3 grudnia 2026

Ta sekcja zastępuje starsze zapisy o `visualCheck: null` i braku testów wizualnych/CI.

- Przyczyna podanego niepowodzenia runu: brak skonfigurowanej regresji, przy trzech poprawnych kontrolach. Dodano rzeczywisty test Playwright/Chromium i wzorce PNG desktop/mobile w `agent/visual/`.
- `npm run sandbox:build` buduje obraz `blueprint-minion:visual` z przypiętym Node base digest i Playwright 1.65.2. Kontekst budowania nie zawiera agent/.env. `npm run test:visual` wykonuje 4 testy bez sieci i sekretów; raporty są w .local/visual-reports/.
- Profil agenta ma `visualCheck.command = ["node", "/opt/visual/check.mjs"]`. Weryfikator i wzorce są zaufaną częścią obrazu, a aplikacja pochodzi z klonu; nowe testy nie muszą najpierw trafić na zdalne main, żeby sprawdzić istniejącą poprawkę. Domyślny obraz oraz dotychczasową standardową wartość MINION_SANDBOX_IMAGE zmieniono na blueprint-minion:visual, bez modyfikacji sekretów i flagi publikacji PR.
- Zrzut normalizuje tylko dozwoloną etykietę US-01 do „Zgłoś szkodę” po sprawdzeniu jej wartości. Nie maskuje elementów. Faktyczną poprawkę w źródle nadal sprawdza osobna polityka diff agenta. Pozostałe piksele są porównywane z utrwalonym wzorcem; aktualizacja wzorców dostępna jest wyłącznie jako świadome narzędzie operatora.
- Obejrzano oba wzorce. 4 testy przeszły; kontrolnie potwierdzono odrzucenie zmiany koloru formularza i niepoprawnej etykiety. 47 testów Node oraz build i składnia również przeszły. Usunięto z ogólnego testu statycznego wymóg trwałego istnienia literówki, który blokowałby prawidłowy PR w CI; sama literówka pozostała w lokalnej aplikacji.
- Istniejący klon podanego runu z gałęzi minion/agent1-ba437a00-bc30-4a65-8eea-4c26f0c58fb8 przeszedł wszystkie 4 kontrole, w tym nową regresję. Nie wywoływano ponownie Gemini ani nie publikowano PR. Poprzedni raport nie został nadpisany; kolejne uruchomienie tworzy nowy run.
- Dodano lokalnie workflow GitHub Actions `.github/workflows/verify.yml`: testy, build, obraz i regresja, artefakty różnic przy błędzie. Nie został jeszcze uruchomiony na GitHub ani wdrożony na Cloudflare.
- Kontenery: 1 GiB RAM, 1 CPU, 256 PID, tmpfs 512 MiB, źródła tylko do odczytu. Po zmianie obrazu/profilu konieczny restart aplikacji.
- Instrukcja utrzymania wzorców i zakresu testu: `agent/visual/README.md`.

## Obsługa Gemini — aktualizacja 3 grudnia 2026

- Agent obsługuje OpenAI Responses i Google Gemini generateContent. Nowe moduły: `agent/src/gemini.js`, `agent/src/llm.js`, `agent/src/planner-contract.js`.
- `LLM_PROVIDER=auto`: pojedynczy `OPENAI_API_KEY` wybiera OpenAI, pojedynczy `GEMINI_API_KEY` wybiera Gemini. Przy obu kluczach wymagany jest jawny wybór `openai` lub `gemini`; brak cichego priorytetu i brak przełączania po błędzie dostawcy.
- Modele: `OPENAI_MODEL` (domyślnie gpt-4.1-mini) i `GEMINI_MODEL` (domyślnie gemini-3.8-flash, zgodnie ze sprawdzoną listą Google). Nazwy są konfigurowalne. Po zmianie .env konieczny restart.
- Stan `/agent` i raport wskazują dostawcę/model bez wartości kluczy. Gotowość wymaga wyłącznie klucza wybranego dostawcy; GitHub i operator pozostają niezależnymi wymaganiami.
- Oba modele mają wspólne instrukcje, JSON Schema i lokalną walidację decyzji. Gemini używa klucza w nagłówku x-goog-api-key; odpowiedzi z blokadą, ucięciem lub niepoprawnym JSON nie prowadzą do poprawki. Klucze obu dostawców usuwane są ze środowiska przekazywanego Wranglerowi.
- Weryfikacja: 47 testów przeszło, build i składnia poprawne. Testy Gemini bez rzeczywistych wywołań API.
- Uzupełniono .env.example oraz brakujące pozycje w istniejącym prywatnym .env; istniejących kluczy nie zmieniano. Testy używają atrap, bez realnego wywołania modelu. Regresja wizualna US-01 i publikacja PR pozostają na dotychczasowych zasadach.

## Agent podłączony do aplikacji — aktualizacja 3 grudnia 2026

Ta sekcja zastępuje wcześniejsze wzmianki o braku integracji z nowym uruchomieniem Wrangler.

- `npm start` uruchamia lokalny proces Node (Git/OpenAI/Docker) oraz Workers/D1. Przekazywanie zadań i raportów działa przez uwierzytelniony most na 127.0.0.1. Publiczny adres aplikacji nadal jest jeden.
- Nowe moduły: `agent/src/bridge.js` (HTTP i adapter D1), `agent/src/queries.js` (siedem dozwolonych operacji bazy), `agent/src/readiness.js`, `src/local-bridge.js`, `src/agent-view.js`.
- `GET /agent` i `GET /api/minion/status` pokazują gotowość, bez wartości sekretów. Widok naprawy jest zablokowany przed gotowością. `/__minion/db` jest lokalnym endpointem wewnętrznym, wymaga losowego klucza mostu, nie przyjmuje dowolnego SQL ani żądań z Origin.
- `npm run agent:setup` tworzy brakujący `agent/.env` i losowy klucz operatora bez nadpisywania istniejącego pliku. Zmiany konfiguracji wymagają restartu. OpenAI i GitHub pozostają poza Workerem oraz kontenerami; Worker dostaje jedynie konfigurację naprawy, klucz operatora i klucz mostu w ignorowanym pliku `.local/minion-dev.env`.
- Proces jest podłączony nawet bez kluczy; wtedy diagnostyka wskazuje braki, a naprawy nie są uruchamiane. Publikacja PR pozostaje domyślnie wyłączona. Nie wykonano rzeczywistego wywołania OpenAI ani publikacji PR.
- Na tym komputerze uruchomiono silnik Linux Docker Desktop i pobrano `node:24-bookworm-slim`. W `agent/.env` utworzono klucz operatora; klucze OpenAI/GitHub wymagają prywatnego uzupełnienia przez użytkownika.
- Sprawdzono rzeczywistą kontrolę diff, składni i builda w Dockerze na osobnym repozytorium testowym. Wykryto i naprawiono zanieczyszczanie stdout przez stderr (ostrzeżenie Git for Windows o /dev/null) oraz fałszywe błędy whitespace dla zachowanych CRLF. Standardowe testy nie wymagają Dockera ani kluczy.
- Przeszły 42 testy, build i kontrola składni. Rzeczywisty Workers potwierdził połączenie z procesem agenta; w bieżącym środowisku brakuje jedynie kluczy OpenAI i GitHub do gotowości uruchomienia. Testy obejmują cały przepływ HTTP portal → Node → D1, tryb bez PR i zapis URL po symulowanej publikacji, blokadę nieautoryzowanego SQL, odzyskanie przerwanych runów oraz diagnostykę. To nadal nie jest dowód pełnego przebiegu z prawdziwym modelem.
- Regresja wizualna US-01 pozostaje nieskonfigurowana (`visualCheck: null`). Brak wymaganej regresji blokuje PR; tego warunku nie obchodzono. Celowa literówka pozostała w rzeczywistym formularzu.
- Niczego nie wdrożono na Cloudflare, nie wykonano resetu bieżących danych i nie wysłano zmian do GitHub.

## Reset demonstracji i pole PR — aktualizacja 3 grudnia 2026

- Dodano `npm run demo:reset`: po zatrzymaniu serwera i potwierdzeniu RESET wykonuje kopię D1 i słownika, czyści lokalne zgłoszenia/raporty, przywraca seed US-01, numerację oraz celową literówkę. Reset dotyczy tylko wspólnej aplikacji Wrangler, nie starego serwera Node na 4180.
- Kopie: `.local/demo-backups/`, poza Git. Aktywny serwer, run queued/running lub błąd eksportu blokuje reset. Nie resetuje Git, GitHub, sekretów, pozostałych plików ani lokalnych klonów agenta.
- Pokazy należy powtarzać bez merge PR do zdalnego main: agent klonuje GitHub, a reset nie zmienia zdalnej gałęzi bazowej.
- Migracja `0004_task_pull_request.sql` dodaje `tasks.pull_request_url` i przenosi adres z ostatniego udanego raportu. Stosować na razie wyłącznie lokalnie.
- DTO/API używa `pullRequestUrl`; szczegóły pokazują stałą sekcję PR, edycja pozwala wpisać lub wyczyścić URL GitHub. Dispatcher zapisuje URL po sukcesie. Agent pozostaje niepodłączony w nowym trybie Wrangler.
- `DockerWorkspace` tworzy nazwę gałęzi z nowym losowym UUID, niezależnym od identyfikatora runu. Raport zachowuje obie wartości.
- Dodano `npm stop`: zatrzymuje zapisany proces serwera po sprawdzeniu jego polecenia i czasu utworzenia. `npm start` zapisuje metadane w `.local/`.
- Weryfikacja: 34 testy, build i składnia agenta przeszły. Reset oraz odtworzenie eksportu SQL sprawdzono dodatkowo przez rzeczywisty Wrangler na osobnej bazie, bez resetu bieżących danych.
- Główne instrukcje resetu znajdują się w README. Nie wykonano resetu bieżącej aplikacji ani zmian na GitHub.

## Aktualizacja — wspólny lokalny serwer (3 grudnia 2026)

Nowy podstawowy tryb pracy to JavaScript + Workers + D1 uruchamiane przez Wrangler.
Rootowe `package.json`, `package-lock.json` i `wrangler.jsonc` zapewniają powtarzalne uruchomienie na innym komputerze.
`npm start` wykonuje lokalne migracje D1, buduje zasoby i uruchamia serwer na `127.0.0.1:3000`.
Nie wymaga konta Cloudflare ani kluczy API. Nigdy nie stosuje migracji zdalnych.

`src/worker.js` obsługuje stronę startową `/`, formularz `/formularz/` i przekazuje trasy portalu/API do `youtrack/src/worker.js`.
Zasoby są kopiowane do głównego `dist/`: portal pod `/assets/`, formularz pod `/formularz/`.
Formularz używa względnych ścieżek, a słownik ładuje względem adresu modułu JavaScript, więc nadal działa także jako osobna witryna.

Binding `DB` wskazuje lokalną instancję D1 w `.wrangler/state/`; migracje pochodzą z `youtrack/migrations/`.
Identyfikator istniejącej zdalnej bazy pozostaje w konfiguracji na przyszłość, lecz lokalne polecenia nie łączą się z nią.
To osobny magazyn od starej bazy Node `youtrack/.local/tasks.sqlite`; nie ma automatycznego importu danych.

Nowy serwer nie podłącza bindingu `MINION`. Istniejące widoki naprawy pokazują brak połączenia, a uruchomienie nie jest dostępne.
Dotychczasowa implementacja agenta i jej starszy serwer pozostają w repozytorium do późniejszej integracji.
Opis przepływu agenta poniżej dotyczy tej wcześniejszej implementacji, nie nowego uruchomienia Wrangler.
Nie wykonano wdrożenia; konfiguracje produkcyjne w podkatalogach i aktualne domeny pozostają niezależne.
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
| `agent/SKILL.md` | Blueprint procesu D/A/H dostarczony przez użytkownika |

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
