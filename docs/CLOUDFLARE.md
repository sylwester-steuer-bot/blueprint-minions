# Cloudflare — wdrożenie i zachowanie pracy lokalnej

## Dwa niezależne sposoby uruchomienia

| Tryb | Polecenie | Konfiguracja | Wykonanie agenta |
| --- | --- | --- | --- |
| Lokalny | `npm start` | `wrangler.jsonc`, prywatny `agent/.env` | Node.js i lokalny Docker |
| Cloudflare | `npm run cloud:deploy` | `wrangler.cloud.jsonc`, sekrety Workera | Durable Objects i kontenery Cloudflare |

`npm start`, `npm stop`, `npm run start:reset` i lokalny obraz
`blueprint-minion:visual` pozostają dostępne. Wdrożenie nie uruchamia lokalnego
resetu, nie zmienia lokalnej bazy i nie wymaga, aby komputer działał po publikacji.
Konfiguracja Cloudflare jest osobna; nie używaj zwykłego `wrangler deploy` bez
wskazania pliku chmurowego do publikacji całej aplikacji.

## Adresy

Wdrożona wspólna aplikacja: `https://minion.e-steuer.cloud/`.
Portal: `/tasks`, formularz: `/formularz/`, stan agenta: `/agent`, reset: `/demo/reset`.
Tryb `public` oznacza dostęp bez hasła również do napraw AI i resetu.
Starszy Worker `polaris-claims` pozostaje zachowany jako poprzednia wersja formularza.

## Przebieg wdrożenia

1. `npm ci`; uruchom Docker Desktop z silnikiem Linux i zaloguj Wrangler przez
   `npx wrangler login`. Konto musi mieć Workers Paid.
2. Uzupełnij prywatny `agent/.env`: klucz wybranego LLM, token GitHub oraz
   `MINION_OPERATOR_TOKEN`. Flaga `MINION_PUBLISH_PR` określa publikację PR także
   przy wdrożeniu. Nie publikuj pliku ani wartości kluczy w repozytorium.
3. Uruchom `npm run cloud:deploy` z katalogu głównego projektu.
4. Skrypt tworzy kopię zdalnego D1 i przypisania domeny w `.local/cloud-backups/`,
   stosuje migracje bez resetu danych oraz ustawia adres formularza w początkowym US-01.
5. Publikuje nowy Worker i obraz na adresie technicznym, kopiuje niezbędne sekrety
   backendu, sprawdza strony, gotowość agenta i rzeczywiste wykonanie w kontenerach.
6. Kontrola wdrożenia klonuje repozytorium, zmienia etykietę wyłącznie w izolowanym
   klonie i wykonuje build oraz regresję. Nie wywołuje LLM, nie wysyła gałęzi,
   nie tworzy PR i nie zmienia zgłoszeń. Potwierdza również brak sieci i sekretów
   oraz nieuprzywilejowany proces w kontenerze testowym.
7. Dopiero po udanych kontrolach przełącza domenę na nowy Worker i wyłącza adres
   workers.dev. Wynik zapisuje do `.local/cloud-deployment.json`.

`npm run cloud:build` sprawdza i buduje wariant chmurowy bez publikacji.
`npm run cloud:logs` otwiera logi tego Workera. Podgląd lokalny kontenerów Cloudflare
w Wranglerze wymaga WSL na Windows; nie dotyczy to istniejącego lokalnego `npm start`.

## Wykonanie w chmurze

- `src/cloud-worker.js` podłącza istniejący portal i formularz do chmurowego backendu.
- `src/cloud/queue.js` zapisuje stan aktywnego zadania i alarm w Durable Object.
  Zadania oczekują w D1; cron budzi kolejkę także po utracie żądania uruchamiającego.
- Wspólny runner, polityka, wyszukiwanie, OpenAI/Gemini i publikacja PR są używane
  w obu trybach. Lokalny adapter nie został zastąpiony adapterem chmurowym.
- `src/cloud/workspace.js` używa osobnego kontenera roboczego i testowego dla runu.
  Token GitHub trafia tylko do zaufanych operacji Git w kontenerze roboczym.
  Klucze LLM i operatora pozostają w backendzie Workera.
- Kontener testowy jest uruchamiany bez sieci i sekretów. `setpriv` usuwa capabilities,
  przełącza proces na UID/GID 1000 i ustawia no-new-privs. Obraz zawiera zaufany
  weryfikator i wzorce Playwright, a kod do sprawdzenia trafia do osobnego katalogu.
- Watchdog przerywa run po 12 minutach. Przerwany run jest raportowany jako
  wymagający człowieka i nie jest automatycznie ponawiany. Kontenery są zatrzymywane
  po wykonaniu; ustawiony jest również limit bezczynności.
- Wewnętrzny `/__minion/deploy-check` wymaga sekretu operatora i nie przyjmuje
  poleceń, SQL ani dowolnego kodu. Sprawdza wyłącznie stały scenariusz wdrożenia.

## Dane i przywracanie poprzedniej wersji

Lokalna baza jest w `.wrangler/state/`; zdalna baza D1 `minion-tasks` jest odrębna.
Nie importuj lokalnych danych automatycznie do produkcji. Migracje zachowują
istniejące zgłoszenia i raporty, a reset demonstracji jest osobną czynnością.

Kopia `domain-before.json` wskazuje poprzednie przypisanie domeny. Przełączenie
jej z powrotem nie wymaga usuwania nowego Workera. Kopia SQL służy do odtwarzania
w przygotowanej pustej bazie; nie importuj jej bezpośrednio na istniejący schemat.
Dla wycofania samego kodu preferuj poprzednią wersję Workera albo poprzednie
przypisanie domeny, zachowując bieżące dane.

## Pierwsze wysłanie obrazu

Obraz Chromium jest duży. Wrangler wystawia poświadczenia rejestru na 15 minut; bardzo wolny pierwszy transfer może zakończyć się unauthorized. Ponowienie publikacji wykorzystuje warstwy już zapisane w rejestrze. W tym wdrożeniu pierwsza próba wymagała ponowienia, a kolejne publikacje z gotowym obrazem trwały kilkanaście sekund. Skrypt ponawia kontrolę przy propagacji sekretów; przełączenie istniejącej domeny wykonuje Wrangler dopiero po udanej weryfikacji.

## Klucze i diagnostyka modelu

Klucze są zapisane jako sekrety Workera blueprint-minions: GEMINI_API_KEY (aktywny dostawca), GITHUB_TOKEN i MINION_OPERATOR_TOKEN. Nie wpisuje się ich w zgłoszenia ani w publiczny formularz. Kod agenta jest częścią wdrożenia. Zmiana klucza: Workers & Pages → blueprint-minions → Settings → Variables and Secrets. Samo ready=true oznacza obecność konfiguracji, nie gwarantuje każdej odpowiedzi dostawcy. Raport nowych przebiegów podaje etap i bezpieczny kod błędu. Chroniony endpoint /__minion/model-check służy wyłącznie do diagnostyki operatora bez PR i zapisu poprawki.
