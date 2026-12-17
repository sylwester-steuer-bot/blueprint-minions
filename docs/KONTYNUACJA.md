# Przekazanie projektu na drugi komputer

Aktualizacja: **3 grudnia 2026 r.** To techniczne podsumowanie ustaleń rozmowy,
a nie pełny zapis czatu. Ma umożliwić kontynuację bez dostępu do poprzedniego wątku.
Szczegóły: [ARCHITEKTURA.md](ARCHITEKTURA.md), [instrukcja agenta](../agent/README.md).

Pierwotny blueprint z usuniętego `agent/SKILL.ms` przywrócono jako
[agent/AGENT.md](../agent/AGENT.md), z zachowaniem oryginalnej treści.
Aktualny opis implementacji pozostaje w `agent/SKILL.md`.

Specyfikacja biznesowa utworzenia formularza (US-FORM-01, kryteria akceptacji
i przypadki użycia): [formularz zgłoszenia szkody](../specyfikacja/formularz_zgloszenia_szkody.md).
Zgodnie z korektą użytkownika specyfikacja opisuje wymagania docelowego systemu
produkcyjnego: trwałą rejestrację szkody, numer sprawy, uprawnienia i obsługę
błędów. Jest podstawą do implementacji, a nie odzwierciedleniem ograniczeń
obecnego formularza. Zmiana dokumentu nie oznacza realizacji US-01 ani wdrożenia
produkcyjnej obsługi szkód. Założenia wymagające potwierdzenia są w sekcji 6 specyfikacji.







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

## Diagram blueprintu

Diagram Mermaid zapisano w agent/BLUEPRINT.md i podlinkowano z agent/README.md. Eksport JPG znajduje się w agent/BLUEPRINT.jpg (3200 × 9592 px); obejrzano wynik renderowania. To graficzny skrót lokalnego SKILL.md, nie dodatkowy kod wykonawczy.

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

## Adres US-01 — aktualizacja 3 grudnia 2026

US-01 wskazuje obecnie lokalny formularz: `http://127.0.0.1:3000/formularz/`. Migracja `0005_local_demo_target.sql` aktualizuje początkowe zgłoszenie na nowych bazach; reset demonstracji również zachowuje lokalny adres. Domeny produkcyjne pozostają bez zmian.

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

## Nowe ustalenie — wspólna aplikacja lokalna (3 grudnia 2026)

Ta sekcja zastępuje poniższe instrukcje uruchamiania dwóch serwerów jako główny sposób pracy.
Użytkownik zaakceptował JavaScript + Cloudflare Workers + D1 + Wrangler, z możliwością późniejszego wdrożenia.

- W głównym katalogu: `npm ci`, następnie `npm start`.
- Node.js 24 zalecany, minimum 22.13. Wrangler jest przypięty w lockfile.
- Jeden serwer: `http://127.0.0.1:3000/`, portal `/tasks`, formularz `/formularz/`.
- Wspólny punkt wejścia: `src/worker.js`; korzysta z istniejącego kodu portalu w `youtrack/src/`.
- Start automatycznie stosuje wszystkie migracje **lokalnie**, buduje zasoby i uruchamia Wrangler.
- D1 przechowuje dane w ignorowanym `.wrangler/state/`. Nowy komputer dostaje seed US-01, bez własnych lokalnych zgłoszeń ze starego komputera.
- Stara baza `youtrack/.local/tasks.sqlite` nie jest importowana. Starszy serwer Node pozostaje opcją dla istniejącej implementacji agenta.
- Docker, sekrety i logowanie Cloudflare nie są potrzebne do uruchomienia stron.
- Agent nie jest podłączony do uruchomienia Wrangler. Dalsza integracja jest kolejnym zadaniem. Blueprint faktycznie znajduje się w `agent/SKILL.md` (nie `skills.md`).
- Niczego nie wdrażamy i nie naprawiamy celowej literówki US-01. Produkcja pozostaje bez zmian.
- Komendy kontroli nowej aplikacji: `npm test` i `npm run build`.
- Główna instrukcja uruchomienia i przenoszenia: `README.md`. Starszy tekst „do nowego czatu” poniżej należy czytać z uwzględnieniem tej sekcji.
## 1. Co użytkownik chce zbudować

Projekt do pracy domowej o Minionach w SDLC: agent uruchamiany na żądanie z systemu
zgłoszeń ma poprawiać literówki w istniejącej aplikacji i przygotowywać PR do review.
Proces jest hybrydowy: D — deterministyczny, A — agentowy, H — człowiek.
Pełny blueprint użytkownika jest w `agent/SKILL.md`; aktualny plik używa rozszerzenia `.md`. Starsza nazwa `.ms` jest historyczna.

Najważniejsze ustalenia:

- Jedno zgłoszenie uruchamia jedną instancję Miniona.
- Agent ogranicza zmiany do literówki i ma najwyżej dwie próby.
- Po pozytywnej weryfikacji może utworzyć PR; nie scala i nie wdraża kodu.
- Niejednoznaczność i nieudana weryfikacja trafiają do człowieka.
- Użytkownik polecił **na razie nie wdrażać agenta na Cloudflare**.
  Integracja przycisku jest również pozostawiona lokalnie.
- Kod i dokumentację zapisujemy w GitHub. To odrębna czynność od publikacji aplikacji.

## 2. Stan projektu

| Obszar | Stan |
| --- | --- |
| Repozytorium | `https://github.com/sylwester-steuer-bot/blueprint-minions`, gałąź `main` |
| Formularz | Wdrożony: `https://minion.e-steuer.cloud/` |
| Portal zgłoszeń | Wdrożony: `https://tasks.e-steuer.cloud/tasks` |
| Pierwsze zgłoszenie | `https://tasks.e-steuer.cloud/tasks/agent1` |
| Tworzenie i edycja zgłoszeń | Działają w produkcji |
| Statusy | Otwarte, W realizacji, Code Review, Testy, Zamknięte, Odrzucone |
| Agent i Napraw z AI | Kod lokalny i na GitHub; bez wdrożenia |
| Sekrety agenta | Brak wartości w repo; do ustawienia na nowym komputerze |
| Pełny przebieg z modelem i PR | Jeszcze niewykonany |
| Testy automatyczne | 27 testów z atrapami usług przeszło przy implementacji |
| Regresja wizualna / CI/CD | Do przygotowania |

Dawny pomysł adresu `minion.e-steuer.eu` został zastąpiony `tasks.e-steuer.cloud`:
dostępne konto Cloudflare miało strefę `e-steuer.cloud`, bez `e-steuer.eu`.

## 3. Celowy błąd — nie poprawiać przy odtwarzaniu środowiska

US-01 / `agent1` dotyczy `formularz/public/locales/pl.json`, klucza `claim.submit`.
Błąd: **Zgłoś szkodęę**. Docelowo: **Zgłoś szkodę**.
Ta literówka jest nadal potrzebna do demonstracji. Sama konfiguracja środowiska,
pisanie dokumentacji lub uruchomienie testów nie oznacza zlecenia jej naprawienia.

US-01 wymaga regresji wizualnej. `agent/config.json` ma obecnie `visualCheck: null`.
Agent ma wykryć brak tej kontroli i przekazać zadanie człowiekowi, bez PR.
Nie obchodzić tego wymagania, aby uzyskać pozorny sukces demonstracji.

## 4. Odtworzenie środowiska

Wymagane: Git, Node.js 24, Docker Desktop / Docker Engine z kontenerami Linux.
Nie trzeba instalować zależności npm do bieżącego lokalnego uruchomienia.

```powershell
git clone https://github.com/sylwester-steuer-bot/blueprint-minions.git
cd blueprint-minions
git status
node --version
```

Jeżeli repozytorium jest już sklonowane, sprawdź stan roboczy przed `git pull`.
Nie nadpisuj lokalnych zmian. Ścieżka katalogu na nowym komputerze może być dowolna;
nie trzeba odtwarzać dawnej ścieżki `C:\Projekty\ArchitekturaAI\AIwSDLC\blueprint-minions`.

### Testy bez kluczy i bez Docker Engine

```powershell
node agent/scripts/check.mjs
node --test agent/tests/*.test.mjs youtrack/tests/*.test.mjs
node youtrack/scripts/build.mjs
node formularz/scripts/build.mjs
```

Testy używają atrap OpenAI, GitHub i workspace. Nie wysyłają poprawek i nie tworzą PR.

### Portal lokalny

```powershell
node youtrack/scripts/serve.mjs
```

Adres: http://127.0.0.1:4180/tasks/agent1.
Serwer zakłada lokalną bazę w `youtrack/.local/tasks.sqlite`, stosuje migracje
i dodaje seed US-01 do nowej bazy. To oddzielna baza od produkcyjnego D1.
Opcja `--memory` uruchamia bazę tymczasową, tracącą dane po zatrzymaniu procesu.

### Formularz lokalny — w drugim terminalu

```powershell
node formularz/scripts/serve.mjs
```

Adres: http://127.0.0.1:4173/.

### Konfiguracja rzeczywistego agenta

Na Windows, z głównego katalogu repozytorium:

```powershell
Copy-Item agent/.env.example agent/.env
```

Wypełnij prywatnie `agent/.env`: `OPENAI_API_KEY`, `OPENAI_MODEL`, `GITHUB_TOKEN`
i `MINION_OPERATOR_TOKEN` (minimum 32 znaki). Nie wklejaj wartości do czatu ani commita.
Szczegóły uprawnień i konfiguracji są w `agent/README.md`.

Uruchom Docker Engine i pobierz obraz:

```powershell
docker version
docker pull node:24-bookworm-slim
```

Uruchom ponownie portal po zmianie `.env`. Domyślnie `MINION_PUBLISH_PR=false`:
model i weryfikacja mogą działać, ale commit/push/PR są wyłączone.
Przejdź do „Napraw z AI”, potwierdź teksty i podaj klucz operatora.

Na poprzednim komputerze silnik Docker nie działał, a klucze nie były skonfigurowane.
Sprawdź to na nowym komputerze zamiast zakładać, że problem występuje nadal.

## 5. Czego Git nie przenosi

- `agent/.env` i pozostałych sekretów.
- Logowania Wrangler/OAuth do Cloudflare ani poświadczeń GitHub.
- `youtrack/.local/tasks.sqlite`, raportów lokalnych i przebiegów testowych.
- `agent/.local/workspaces/`, czyli klonów z poprawkami.
- Obrazów i uruchomionych kontenerów Dockera oraz procesów serwerów.
- Historii czatu i stanu narzędzi/przeglądarki aplikacji Codex.

Lokalną bazę przenoś osobno tylko wtedy, gdy jest potrzebna: zatrzymaj korzystające
z niej procesy i wykonaj spójną kopię bazy. Nie dodawaj jej do Git. Produkcyjny D1
pozostaje na Cloudflare, a jego zawartość nie jest importowana przez zwykły clone.
Sekrety odtwórz z menedżera haseł lub bezpiecznego magazynu.

## 6. Najbliższe kroki

1. Przeczytać dokumentację i potwierdzić stan repozytorium oraz testów.
2. Skonfigurować Docker i sekrety lokalnie; pozostawić publikację PR wyłączoną.
3. Przygotować rzeczywistą regresję wizualną i obraz zawierający jej zależności.
4. Wykonać kontrolowany przebieg z prawdziwym modelem i zweryfikować raport.
5. Po decyzji operatora włączyć publikację PR i sprawdzić pełny przepływ GitHub.
6. Dopiero na wyraźne polecenie wrócić do wdrożenia agenta na Cloudflare.

Docelowe Cloudflare wymaga jeszcze adaptera sandboxa, trwałej kolejki i autoryzacji.
Nie ma gotowego wdrożonego Workera Miniona. Migracja `0003_minion_runs.sql` nie
została zastosowana do produkcyjnego D1; nowej wersji portalu nie należy publikować
samym `wrangler deploy` bez przygotowania schematu i integracji.

## 7. Gotowy tekst do nowego czatu

Po otwarciu repozytorium na drugim komputerze wklej:

> Kontynuujemy projekt Blueprint Minions z tego repozytorium. Przeczytaj AGENTS.md,
> docs/KONTYNUACJA.md, docs/ARCHITEKTURA.md oraz agent/README.md. Sprawdź bieżący stan
> Git i testy. Formularz i podstawowy portal są wdrożone, natomiast agent oraz
> przycisk Napraw z AI mają pozostać lokalne — na razie niczego nie wdrażaj na
> Cloudflare. Nie poprawiaj jeszcze celowej literówki US-01. Pomóż przygotować
> środowisko lokalne i ustalić kolejny krok na podstawie tych plików.

Nowy czat może odczytać te pliki z repozytorium. To przeniesienie wiedzy o projekcie,
nie obietnica automatycznej synchronizacji pełnej historii poprzedniego czatu.

## 8. Ważne etapy Git

| Commit | Zmiana |
| --- | --- |
| `d20978c` | Formularz demonstracyjny i inicjalizacja repozytorium |
| `b473278` | Portal zgłoszeń z API i trwałym zapisem |
| `7ad5b1b` | Konfiguracja wdrożeń i zaakceptowane domeny |
| `4da6920` | Edycja zgłoszeń |
| `2737e90` | Code Review, Testy, Odrzucone i migracja D1 |
| `b2ba439` | Lokalny Minion, integracja przycisku i 27 testów |

Commit tej dokumentacji jest późniejszy; jego identyfikator sprawdzisz przez
`git log -1 --oneline`. Stan działania zawsze porównuj z kodem, nie tylko z opisem.

### Weryfikacja wspólnego uruchomienia

Na tym komputerze sprawdzono Node.js 22.16 oraz instalację przez `npm ci`.
Przeszło 29 testów, build i kontrola składni agenta. HTTP potwierdził stronę startową,
portal, formularz, CSS/JS/słownik oraz API. Utworzenie i edycja testowego zgłoszenia
zadziałały na lokalnym D1, a dane przetrwały restart; zgłoszenie kontrolne usunięto.
Wrangler 4.170.0 ma przypiętą poprawkę przechodniej zależności `ws` przez npm overrides
(wersja 8.23.0); instalator po poprawce zgłasza 0 podatności.
Narzędzie przeglądarkowe nie uruchomiło się w tym środowisku, więc nie potwierdzono
wyglądu ani interakcji formularza w przeglądarce. Nie zastępuje to wymaganej regresji wizualnej US-01.
