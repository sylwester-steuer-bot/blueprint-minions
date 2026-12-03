# Blueprint Minions

Lokalna aplikacja do ćwiczeń z AI w SDLC: portal zgłoszeń Minion Desk i demonstracyjny formularz Polaris na jednym serwerze.

Wariant chmurowy i publikacja z zachowaniem lokalnego npm start: [instrukcja Cloudflare](docs/CLOUDFLARE.md).

## Uruchomienie lokalne

Wymagane: Git oraz Node.js 24 (zalecany; minimum 22.13) z npm. Do uruchomienia stron nie potrzeba konta Cloudflare, Dockera ani kluczy API.

Po pobraniu repozytorium otwórz terminal w jego głównym katalogu:

```powershell
npm ci
npm start
```

### Wybór sposobu uruchomienia

| Polecenie | Działanie |
| --- | --- |
| `npm start` | Uruchamia aplikację i zachowuje istniejące zgłoszenia oraz raporty. |
| `npm run start:reset` | Zatrzymuje zapisany serwer, tworzy kopię zapasową, resetuje demonstrację i uruchamia aplikację. |
| `npm stop` | Zatrzymuje zapisany lokalny serwer. |

Aby rozpocząć pokaz od stanu początkowego, zamiast `npm start` użyj:

```powershell
npm run start:reset
```

**To polecenie usuwa lokalne zgłoszenia i raporty bez dodatkowego pytania.** Przywraca US-01 ze statusem Otwarte, pustym adresem PR oraz literówkę „Zgłoś szkodęę”. Kopia poprzednich danych i słownika trafia do `.local/demo-backups/`. Gałęzie i PR-y na GitHub pozostają zachowane.

Błąd zatrzymania, kopii lub resetu przerywa sekwencję; aplikacja nie uruchamia się po nieudanym resecie. Aktywny przebieg agenta blokuje reset. Osobne polecenie `npm run demo:reset` nadal wymaga potwierdzenia słowem `RESET` i nie uruchamia aplikacji.

Przy pierwszym uruchomieniu `npm start` tworzy lokalną bazę D1, stosuje migracje i dodaje demonstracyjne zgłoszenie US-01. Kolejne uruchomienia zachowują dane. Następnie buduje zasoby i uruchamia lokalne środowisko Cloudflare Workers przez Wrangler.

- Start: http://127.0.0.1:3000/
- Portal zgłoszeń: http://127.0.0.1:3000/tasks
- US-01: http://127.0.0.1:3000/tasks/agent1
- Formularz: http://127.0.0.1:3000/formularz/

Zatrzymanie: `Ctrl+C` w terminalu lub `npm stop` z katalogu projektu. Port można zmienić przez `npm start -- --port 3001`.
Po zmianie plików statycznych w `formularz/public/` lub `youtrack/public/` uruchom serwer ponownie, aby przebudować zasoby.

Dane lokalne są w `.wrangler/state/` i nie trafiają do Git. To osobna baza od produkcyjnego D1 i od starszego serwera `youtrack/scripts/serve.mjs`. Zwykłe pobranie repozytorium na innym komputerze tworzy świeżą bazę z US-01; nie przenosi własnych zgłoszeń ani sekretów. Nie kasuj `.wrangler/state/`, jeśli chcesz zachować dane.

## Stack i struktura

- JavaScript, Cloudflare Workers, D1 (SQLite), Wrangler przypięty w `package-lock.json`.
- `src/worker.js` — wspólny punkt wejścia i routing obu stron.
- `youtrack/src/` — istniejąca logika portalu i API; `youtrack/migrations/` — schemat bazy.
- `formularz/public/` — formularz, jego style, skrypt i tłumaczenia.
- `scripts/` — wspólne budowanie i uruchamianie; `dist/` — generowane zasoby.
- `agent/` — dotychczasowa implementacja i blueprint [SKILL.md](agent/SKILL.md). Agent uruchamia się razem z aplikacją i łączy się z jej lokalną bazą D1.

Formularz szkody wyświetla lokalny komunikat, bez zapisu szkód. Portal zapisuje zgłoszenia i ich statusy w D1. Celowa literówka „Zgłoś szkodęę” pozostaje na potrzeby US-01.

## Reset demonstracji z przeglądarki

W menu portalu wybierz **Reset demonstracji** albo otwórz http://127.0.0.1:3000/demo/reset. Zaznacz potwierdzenie i kliknij **Przywróć stan początkowy**. Aplikacja działa dalej, bez terminala i restartu.

Reset przywraca US-01 / agent1 ze statusem Otwarte, pustym adresem PR i etykietą „Zgłoś szkodęę”. Usuwa bieżące zgłoszenia i raporty **wszystkich użytkowników tej instancji**. Przed zmianą zapisuje kopię JSON danych w D1; pobierzesz ją ze strony resetu. Kopie pozostają dostępne również po następnych resetach. Gałęzie, PR-y i pliki Git pozostają zachowane.

Aktywny lub oczekujący przebieg agenta blokuje reset. Zapis kopii i przywrócenie danych są jedną transakcją; nieudany zapis przerywa operację. Ponowienie tego samego żądania nie usuwa danych dodanych po pierwszym resecie.

Lokalnie przycisk korzysta z istniejącej autoryzacji lokalnej. Po przyszłym wdrożeniu znajomi będą mogli używać go bez logowania. Adres 127.0.0.1 działa na własnym komputerze; ta zmiana nie udostępnia aplikacji w Internecie i nie wykonuje wdrożenia.

Przywracanie etykiety ze strony korzysta z ustawienia w D1, ponieważ wdrożone pliki statyczne są niezmienne. Nie cofa kodu ani zmian na zdalnym main. Przy pokazach pozostawiaj PR-y bez merge. Reset z terminala opisany poniżej dodatkowo przywraca lokalny plik słownika i czyści to ustawienie D1.

## Reset z terminala przed kolejnym pokazem

1. Zatrzymaj serwer poleceniem `npm stop` albo przez Ctrl+C w jego terminalu.
2. Uruchom `npm run demo:reset` i potwierdź słowem `RESET`.
3. Uruchom ponownie `npm start`.

Reset usuwa **wszystkie lokalne zgłoszenia i raporty przebiegów** z D1 wspólnej aplikacji, przywraca początkowe US-01 (`agent1`, status Otwarte, pusty adres PR) oraz etykietę „Zgłoś szkodęę” w słowniku formularza. Numeracja zaczyna się ponownie od agent1. Przed zmianami tworzy kopię SQL bazy i poprzedniego słownika w `.local/demo-backups/<identyfikator>/`.

Reset jest blokowany, gdy serwer lub przebieg agenta pozostaje aktywny. Nieudana kopia zapasowa blokuje kasowanie danych. W automatyzacji można użyć `npm run demo:reset -- --yes` po zatrzymaniu serwera. Narzędzie dotyczy lokalnej bazy Wrangler; nie resetuje starej bazy serwera na porcie 4180.

Pozostałe pliki kodu, ustawienia, sekrety, lokalne klony agenta, gałęzie i PR-y na GitHub pozostają zachowane. Reset nie wykonuje git reset ani git clean. To reset scenariusza demonstracyjnego, nie całego repozytorium lub produkcji. Kopia SQL służy do odtworzenia w pustej bazie; nie należy importować jej na istniejący schemat bez przygotowania.

Podczas powtarzanych pokazów pozostawiaj PR-y bez merge. Agent pobiera gałąź bazową z GitHub: lokalny reset nie przywróci literówki na zdalnym main po scaleniu poprawki.

## Agent — konfiguracja i uruchomienie

Portal i formularz działają bez kluczy API oraz Dockera. Do naprawy przez AI przygotuj dodatkowo:

1. Włącz Docker Desktop z silnikiem kontenerów Linux.
2. Zbuduj obraz z Chromium i testami: `npm run sandbox:build`.
3. Uruchom `npm run agent:setup`. Polecenie utworzy ignorowany plik `agent/.env` z losowym kluczem operatora; istniejącego pliku nie nadpisze.
4. Prywatnie uzupełnij `OPENAI_API_KEY` lub `GEMINI_API_KEY` oraz `GITHUB_TOKEN` w `agent/.env`. Model wybiera `OPENAI_MODEL` lub `GEMINI_MODEL`, zależnie od dostawcy. Kluczy nie wklejaj do zgłoszeń, czatu ani repozytorium.
5. Uruchom `npm start`. Jeżeli aplikacja już działa, wykonaj wcześniej `npm stop`, aby wczytać zmienioną konfigurację.
6. Otwórz http://127.0.0.1:3000/agent — sprawdzisz tam konfigurację, Git, Docker i dostępność obrazu oraz repozytorium.
7. Otwórz zgłoszenie, wybierz **Napraw z AI**, potwierdź teksty i uruchom naprawę. W domyślnym trybie lokalnym klucz operatora jest używany automatycznie po stronie serwera.
8. Po uruchomieniu wróć do zgłoszenia i odśwież raport.

Jedno `npm start` uruchamia serwer Workers oraz lokalny proces wykonawczy Node.js. Oba korzystają z tej samej lokalnej bazy D1 przez autoryzowane połączenie na komputerze. Klucze dostawców LLM i GitHub pozostają w procesie agenta; kontenery z testami nie otrzymują tych kluczy ani sieci. Port można zmienić przez `npm start -- --port 3001`.

Publikacja PR jest domyślnie wyłączona (`MINION_PUBLISH_PR=false`). Ten tryb nadal wywołuje prawdziwy model i pobiera repozytorium; nie tworzy commita, nie wysyła gałęzi i nie publikuje PR. Po późniejszym włączeniu publikacji i udanych kontrolach agent tworzy PR oraz zapisuje link w zgłoszeniu. Nigdy nie scala ani nie wdraża kodu.

US-01 ma skonfigurowaną rzeczywistą regresję wizualną. Obraz `blueprint-minion:visual` zawiera Chromium i wzorce widoku komputerowego oraz mobilnego. Testy uruchomisz przez `npm run test:visual`; szczegóły i świadoma aktualizacja wzorców: [agent/visual/README.md](agent/visual/README.md). Błąd tej kontroli nadal blokuje PR.

Instrukcja szczegółowa: [agent/README.md](agent/README.md). Blueprint: [agent/SKILL.md](agent/SKILL.md).

## Naprawa bez znajomości pliku

W formularzu **Napraw z AI** podaj **Formularz lub miejsce na stronie**, np. „Formularz zgłoszenia szkody — przycisk wysłania na dole”. Potwierdź błędną i poprawną treść; dla US-01 są podpowiadane ze zgłoszenia. Nie musisz znać nazwy pliku ani klucza tłumaczenia.

Agent przeszukuje dozwoloną aplikację, analizuje znalezione teksty wraz z opisem zgłoszenia i powiązaniami ze stronami/formularzami, a następnie wybiera miejsca do poprawy. Raport pokazuje liczbę wystąpień i znalezione pliki. Jeśli wyniku nie można jednoznacznie ustalić, prosi o doprecyzowanie; edytuj zgłoszenie lub opis miejsca i uruchom ponownie.

Obecny zakres nadal obejmuje formularz w formularz/public/ oraz teksty JSON, HTML i TXT. Opis miejsca nie rozszerza uprawnień na resztę repozytorium i nie powoduje pobierania dowolnego adresu URL. Agent nadal ma dwie próby i osobną gałąź; PR wymaga udanych kontroli. Test wizualny nadal obejmuje konkretnie US-01 — inne zmiany widocznego tekstu mogą wymagać przygotowania właściwego testu.

API przyjmuje pageContext zamiast wymaganej ścieżki location. Przykład danych naprawy:

```json
{
  "pageContext": "Formularz zgłoszenia szkody, przycisk wysłania na dole",
  "incorrectText": "Zgłoś szkodęę",
  "correctText": "Zgłoś szkodę"
}
```

Starsze wywołania z location nadal działają i zawężają wyszukiwanie do wskazanego pliku/katalogu. W bieżącym trybie publicznym API nie wymaga sesji; zapis wymaga Origin aplikacji. Bez podanego pageContext agent korzysta z opisu zgłoszenia.

## Dostęp bez logowania

Aplikacja działa w trybie MINION_AUTH_MODE=public. Nie wymaga loginu, hasła, kodu e-mail ani cookie sesji. Każdy z dostępem do adresu aplikacji może przeglądać i edytować zgłoszenia, uruchamiać naprawy AI oraz resetować wspólną demonstrację. Po wdrożeniu dotyczy to również https://minion.e-steuer.cloud.

Nie konfiguruj Cloudflare Access ani wspólnego konta dla tego wdrożenia. Jeśli Access był już skonfigurowany na koncie dla tej domeny, trzeba wyłączyć jego ochronę przy przełączeniu; lokalna zmiana nie modyfikuje panelu Cloudflare.

Do uruchomienia wystarczy npm start. Rootowy wrangler.jsonc, agent/.env.example i bieżący prywatny agent/.env mają tryb public. Gdy serwer działał z poprzednią konfiguracją, wykonaj npm stop i npm start. Nie są potrzebne sekrety DEMO_LOGIN_USERNAME, DEMO_PASSWORD_HASH ani DEMO_SESSION_SECRET; lokalne wartości oraz plik .local/shared-account.txt zostały usunięte. Nie publikuj dawnych danych konta.

Klucze Gemini/OpenAI, GitHub i MINION_OPERATOR_TOKEN pozostają sekretami backendu. Publiczny użytkownik nie wpisuje klucza operatora — serwer używa go wewnętrznie. Potwierdzenie resetu, kopie danych, blokada aktywnych przebiegów, zakres zmian agenta i weryfikacja PR pozostają obowiązujące. Żądania zmieniające dane wymagają Origin aplikacji, aby odrzucać formularze wysyłane z obcych witryn; nie stanowi to logowania ani ograniczenia dostępu do publicznego API.

Starsze tryby local, shared-account, cloudflare-access i operator-token pozostają w kodzie jako opcjonalne, ale nie są bieżącą konfiguracją. Nie uruchamiaj account:setup podczas zwykłego przygotowania publicznej aplikacji, bo polecenie ponownie włącza konto. Migracja 0007 i nieaktywne tabele sesji pozostają dla zgodności istniejących baz.

## OpenAI lub Gemini — wybór po kluczu

W pliku `agent/.env` ustaw `LLM_PROVIDER=auto` i uzupełnij jeden klucz:

| Konfiguracja | Wybrany dostawca |
| --- | --- |
| Tylko `OPENAI_API_KEY` | OpenAI; model z `OPENAI_MODEL` |
| Tylko `GEMINI_API_KEY` | Google Gemini; model z `GEMINI_MODEL` |
| Oba klucze | Ustaw jawnie `LLM_PROVIDER=openai` albo `LLM_PROVIDER=gemini` |
| Brak kluczy | Naprawa jest zablokowana; strony nadal działają |

Przykład dla Gemini (uzupełnij klucz prywatnie):

```dotenv
LLM_PROVIDER=auto
OPENAI_API_KEY=
GEMINI_API_KEY=
GEMINI_MODEL=gemini-3.8-flash
```

Domyślne modele, gdy nie ustawiono ich w konfiguracji: OpenAI `gpt-4.1-mini` i Gemini `gemini-3.8-flash`. Model możesz zmienić na dostępny na swoim koncie model obsługujący ustrukturyzowane odpowiedzi JSON. Aktualna lista: [modele Gemini](https://aistudio.google.com/docs/models).

Po zmianie klucza lub dostawcy wykonaj `npm stop`, następnie `npm start`. Strona `/agent` pokazuje wybranego dostawcę i model; raport naprawy również zapisuje te informacje. Klucze pozostają wyłącznie w prywatnej konfiguracji procesu agenta.

Nie ma automatycznego przełączania na drugiego dostawcę po błędzie API. Oba adaptery korzystają z tego samego kontraktu decyzji, ograniczeń poprawek, dwóch prób i weryfikacji w Dockerze. `GITHUB_TOKEN` oraz klucz operatora są nadal wymagane niezależnie od dostawcy modelu.

Gemini korzysta z oficjalnego API generateContent i odpowiedzi JSON Schema: [dokumentacja Google](https://aistudio.google.com/api-reference/generate-content). Połączenie jest sprawdzane testami z atrapami; w ramach implementacji nie wywoływano płatnych API.

## Pull Request w zgłoszeniu

Szczegóły każdego zgłoszenia mają stałą sekcję **Pull Request**. Przed publikacją pokazuje „Jeszcze nie wystawiono PR”. Po sukcesie dispatcher zapisuje adres PR także w rekordzie zgłoszenia. Pole można uzupełnić lub wyczyścić w edycji zgłoszenia; akceptowane są wyłącznie adresy GitHub w formacie https://github.com/wlasciciel/repo/pull/42. API JSON i Markdown również zawierają adres. Pominięcie pola przy edycji przez API zachowuje poprzednią wartość, pusty tekst ją usuwa.

Każde uruchomienie tworzy nową gałąź `minion/agentN-<losowy UUID>`. Numer PR nadaje GitHub. Proces agenta jest podłączony do serwera Wrangler. Naprawa rozpoczyna się dopiero po ręcznym uruchomieniu ze zgłoszenia i sprawdzeniu gotowości.

## Sprawdzenie aplikacji

```powershell
npm test
npm run build
npm run sandbox:build
npm run test:visual
```

## Cloudflare i Git

Kod oraz `package-lock.json` zapisujemy w Git. Zależności, zasoby wynikowe, lokalne bazy i sekrety są ignorowane. Po zmianie zależności instaluj je przez `npm ci` na drugim komputerze.

Wspólna aplikacja i agent są wdrożone pod https://minion.e-steuer.cloud/:
portal /tasks, formularz /formularz/, stan agenta /agent, reset /demo/reset.
Dostęp jest publiczny, bez hasła. Backend agenta działa na Cloudflare niezależnie od komputera.

Lokalne npm start zachowuje Node.js, Docker i osobną lokalną bazę. Publikacja:
npm run cloud:deploy, konfiguracja wrangler.cloud.jsonc. Szczegóły:
[instrukcja Cloudflare](docs/CLOUDFLARE.md). Starszy portal tasks.e-steuer.cloud
pozostał osobnym wdrożeniem; korzystaj z /tasks na wspólnym adresie aplikacji.

## Dokumentacja

- [Architektura](docs/ARCHITEKTURA.md)
- [Przekazanie i dalsza praca](docs/KONTYNUACJA.md)
- [Dotychczasowy lokalny agent](agent/README.md)

Repozytorium: https://github.com/sylwester-steuer-bot/blueprint-minions
