# Minion Desk — portal zgłoszeń

Prosty portal do tworzenia user stories i udostępniania ich agentowi.
Nazwa katalogu `youtrack` jest umowna: to własna aplikacja, bez integracji z produktem JetBrains YouTrack.

Portal opublikowany: https://tasks.e-steuer.cloud/tasks.
US-01: https://tasks.e-steuer.cloud/tasks/agent1.

Lokalna wersja kodu zawiera również integrację **Napraw z AI** opisaną w
[agent/README.md](../agent/README.md). Ta funkcja nie jest jeszcze wdrożona
na Cloudflare. Lokalny serwer ładuje konfigurację z `agent/.env` i dodaje
tabelę przebiegów przez migrację `0003_minion_runs.sql`.

## Uruchomienie lokalne

Wymagany Node.js 22.13+ (zalecany 24). Najpierw wykonaj `npm ci` w głównym katalogu repozytorium (wymagane do weryfikacji autoryzacji). Następnie:

```powershell
cd youtrack
node scripts/serve.mjs
```

- Lista: http://127.0.0.1:4180/tasks.
- Nowe zgłoszenie: http://127.0.0.1:4180/tasks/new.
- US-01: http://127.0.0.1:4180/tasks/agent1.

Pierwsze uruchomienie tworzy lokalną bazę SQLite w `.local/tasks.sqlite` i dodaje
US-01 jako `agent1`. Zgłoszenia przetrwają ponowne uruchomienie. `.local/` jest
wykluczone z Git. Tryb `node scripts/serve.mjs --memory` używa bazy tymczasowej,
która znika po zatrzymaniu procesu. Port można zmienić zmienną `PORT`.

## Funkcje

- Lista, wyszukiwanie po tytule, serwisie i ID, filtrowanie statusu i paginacja.
- Formularz: tytuł, serwis, priorytet, user story oraz kryteria akceptacji.
- Edycja istniejącego zgłoszenia i jego statusu przez przycisk „Edytuj zgłoszenie”.
  Adres formularza: `/tasks/agent1/edit`. Zapis aktualizuje rekord bez zmiany ID,
  daty utworzenia i adresu; anulowanie wraca do zgłoszenia bez zapisu.
- Walidacja po stronie serwera i przeglądarki.
- Nowe zadanie otrzymuje status `open` oraz identyfikator `agent{numer}`.
- Numer nadaje baza przez `AUTOINCREMENT`, również przy równoczesnych żądaniach.
  Identyfikatora nie można przesłać ani nadpisać przez klienta. Numery nie są
  ponownie używane; ewentualne luki po usunięciu danych nie zmieniają istniejących ID.
- Osobny, trwały adres zgłoszenia: `/tasks/agent1`.
- Pełne strony renderowane na serwerze, formularz działa bez JavaScript.
- Dane w JSON i Markdown dla agenta.

Portal jest demonstracyjny, bez logowania. Każdy, kto ma dostęp do hosta,
może czytać, tworzyć i edytować zgłoszenia. Nie przechowuj tu sekretów ani danych klientów.
Usuwanie zgłoszeń i historia zmian nie wchodzą w obecny zakres.

## Pobieranie zgłoszeń przez agenta

Adresy opublikowanego portalu:

```text
GET https://tasks.e-steuer.cloud/tasks/agent1
GET https://tasks.e-steuer.cloud/api/tasks/agent1
GET https://tasks.e-steuer.cloud/api/tasks/agent1.md
GET https://tasks.e-steuer.cloud/api/tasks?status=open&limit=50&offset=0
```

Lista JSON zawiera `{ tasks, total, limit, offset }`. Dalsze strony pobieraj,
zwiększając `offset` o `limit`. Maksymalny `limit` to 100, domyślny 50.
Lista jest uporządkowana od najnowszego zgłoszenia. Parametr `q` filtruje wyniki.

Obiekt zadania zawiera: `id`, `number`, `title`, `story`, `acceptance`, `service`,
`priority`, `status`, `createdAt` i `path`. Statusy to `open` (Otwarte),
`in_progress` (W realizacji), `code_review` (Code Review), `testing` (Testy),
`done` (Zamknięte), `rejected` (Odrzucone);
priorytety: `low`, `normal`, `high`. Daty w API są zapisane w UTC, interfejs pokazuje
datę dla strefy Europe/Warsaw.

Opcjonalnie zadanie można utworzyć przez `POST /api/tasks` z
`Content-Type: application/json`:

```json
{
  "title": "Tytuł nowego zgłoszenia",
  "service": "polaris-claims",
  "priority": "normal",
  "story": "Jako agent chcę mieć jasno opisane zadanie, aby móc je zrealizować.",
  "acceptance": "Opis zawiera mierzalne kryteria i kontekst zmiany."
}
```

Odpowiedź: `201`, pełny obiekt i nagłówek `Location: /tasks/agentN`.

Edycja przez API: `PUT /api/tasks/agent1` z `Content-Type: application/json`.
Wyślij komplet pól jak przy tworzeniu; dodatkowo możesz podać `status`:
`open`, `in_progress`, `code_review`, `testing`, `done` lub `rejected`. Pominięcie statusu zachowuje jego obecną wartość.
Odpowiedź: `200`, zaktualizowany obiekt i nagłówek `Location`.
ID, numer i data utworzenia pozostają niezmienne; pola te przesłane w JSON są ignorowane.
Błędna edycja nie zmienia danych. Nowa treść jest od razu dostępna w HTML,
JSON, Markdown i na liście; edycja nie zużywa kolejnego numeru zgłoszenia.

Brak zadania: `404`. Błędne dane: `422` z obiektem `fields`. Niepoprawny JSON:
`400`. Limit całego żądania: 64 KiB. API nie udostępnia CORS; agent serwerowy
może pobierać treści bezpośrednio. Wysłanie formularza z innej witryny jest odrzucane.

## Cloudflare — przygotowanie i publikacja

Backend działa jako Cloudflare Worker, zasoby jako Workers Static Assets,
a zgłoszenia w D1. Lokalna baza nie jest kopiowana do Cloudflare.
US-01 zostanie dodane do zdalnej bazy przez migrację `0001_tasks.sql`.

Wymagane konto Cloudflare z aktywną strefą `e-steuer.cloud`, uprawnieniami Workers,
D1 i Custom Domains oraz dostępne npm/npx. Baza `minion-tasks` jest już utworzona,
jej identyfikator wpisano w `wrangler.jsonc`, a migracja z US-01 jest zastosowana.
Nie twórz ponownie bazy podczas aktualizacji. W katalogu `youtrack`:

```powershell
npx wrangler login
npx wrangler d1 migrations apply minion-tasks --remote
npx wrangler deploy
```

Wrangler wykonuje build przed publikacją. Custom Domain wskazuje cały host
`tasks.e-steuer.cloud`; aplikacja obsługuje pod nim ścieżki `/tasks/...` i `/api/...`.
Sprawdź ewentualny konflikt istniejącego DNS przed pierwszym wdrożeniem.
Konfiguracja wyłącza adresy `workers.dev` i preview. Nie zapisuj tokenów w Git.

W środowisku bez npm/npx zamień `npx wrangler` na `pnpm dlx wrangler@4.170.0`.
Przy odtwarzaniu projektu na innym koncie utwórz nową bazę komendą
`wrangler d1 create minion-tasks` i zaktualizuj `account_id` oraz `database_id`.
Identyfikatory zasobów nie są sekretami.

Po publikacji sprawdź `/tasks/agent1`, odpowiadający mu JSON oraz utworzenie
zadania przez UI. Migracje D1 są rejestrowane przez Wrangler; nie uruchamiaj
ponownie surowego pliku SQL na istniejącej bazie.

Opcjonalny podgląd w rzeczywistym runtime Cloudflare przed publikacją:

```powershell
node scripts/build.mjs
npx wrangler d1 migrations apply minion-tasks --local
npx wrangler dev
```

Dokumentacja: [Workers Static Assets](https://developers.cloudflare.com/workers/static-assets/),
[binding D1](https://developers.cloudflare.com/d1/worker-api/),
[migracje D1](https://developers.cloudflare.com/d1/reference/migrations/).

## Weryfikacja

```powershell
node --test tests/tasks.test.mjs
node scripts/build.mjs
```

Testy używają tego samego kodu Workera i migracji z lokalnym adapterem SQLite.
Obejmują seed US-01, generowanie kolejnych ID, tworzenie i edycję przez formularz i API,
JSON/Markdown/HTML, trwałość danych po ponownym otwarciu bazy, walidację,
paginację, filtry, zachowanie ID i daty utworzenia oraz bezpieczne wyświetlanie treści.
Nie zastępują testu wdrożenia na rzeczywistym Cloudflare D1.

Przygotowanie portalu nie zmienia formularza szkody i nie realizuje US-01:
celowa literówka w `formularz/public/locales/pl.json` pozostaje na miejscu.
