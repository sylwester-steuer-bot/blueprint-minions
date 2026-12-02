# Typo Minion — lokalny agent naprawy literówek

Implementacja blueprintu [SKILL.ms](SKILL.ms), zintegrowana z lokalnym portalem
Minion Desk. Nie jest wdrożona na Cloudflare. Obecny portal produkcyjny nie został
zmieniony przez dodanie agenta; przycisk jest dostępny po uruchomieniu nowej wersji lokalnie.

## Co jest zaimplementowane

- Jedno ręcznie uruchomione zgłoszenie tworzy jeden run i osobny klon repozytorium.
- Identyfikator zgłoszenia, opis, lokalizacja, błędna i poprawna treść oraz
  repozytorium są walidowane przed uruchomieniem. Repozytorium i dozwolony katalog
  pochodzą z konfiguracji operatora, nie z odpowiedzi modelu.
- Model OpenAI wybiera konkretne wystąpienia tekstu przez Responses API i JSON Schema.
  Nie otrzymuje narzędzi wykonywania poleceń ani sekretów.
- Deterministyczna część dokonuje wyłącznie dokładnej zamiany tekstu we wskazanych
  wystąpieniach. JSON zachowuje strukturę i nazwy kluczy; HTML pomija skrypty,
  style, atrybuty i komentarze.
- Obsługiwane pliki: JSON z tekstami, tekst HTML i TXT w dozwolonym katalogu.
  Poprawki kodu JavaScript/TypeScript, konfiguracji i zależności wymagają człowieka.
- Testy projektu wykonują się w kontenerze Docker bez sieci, sekretów i uprawnień
  administratora, na kopii kodu. Katalog źródłowy jest montowany tylko do odczytu.
- Maksymalnie dwie próby implementacji. Niejednoznaczność lub nieudana weryfikacja
  kończą run raportem dla człowieka, bez PR.
- Po pozytywnej weryfikacji, jeśli publikacja jest włączona: commit, push wyłącznie
  gałęzi `minion/agentN-UUID`, PR przez API GitHub, status `Code Review` i link w portalu.
- Brak scalania kodu i wdrożeń. Tryb domyślny nie publikuje PR.
- Raport, wybrane pliki, wyniki kontroli i liczba prób są zapisywane lokalnie w bazie portalu.

## Uruchomienie

Wymagane: Node.js 24, Git, uruchomiony Docker Desktop z kontenerami Linux,
klucz OpenAI API i token GitHub ograniczony do tego repozytorium.

1. Skopiuj `agent/.env.example` do `agent/.env`.
2. Ustaw `OPENAI_API_KEY`, `OPENAI_MODEL`, `GITHUB_TOKEN` i `MINION_OPERATOR_TOKEN`
   (ostatni ma mieć minimum 32 znaki; podajesz go w formularzu naprawy).
3. Token GitHub powinien mieć uprawnienia `Contents: write`, `Pull requests: write`
   i odczyt metadanych wyłącznie wskazanego repozytorium. Chroń gałąź `main`
   regułami GitHub wymagającymi PR i review; sam token Contents nie zapewnia
   ograniczenia do gałęzi roboczej. Kod agenta nigdy nie wysyła zmian do `main`.
4. Pobierz obraz sandboxa:

   ```powershell
   docker pull node:24-bookworm-slim
   ```

5. Z głównego katalogu repozytorium uruchom portal:

   ```powershell
   node youtrack/scripts/serve.mjs
   ```

6. Otwórz http://127.0.0.1:4180/tasks/agent1, kliknij **Napraw z AI**,
   sprawdź uzupełnione pola i podaj klucz operatora. Uruchom naprawę.
7. Odśwież stronę zgłoszenia, aby zobaczyć raport postępu lub wynik.

Nie ma potrzeby instalowania paczek npm. `.env` i `.local/` są ignorowane przez Git.
Klucz operatora ani klucze dostawców nie są zapisywane w zgłoszeniu lub raporcie.

Przy pierwszym uruchomieniu lokalny portal stosuje brakujące migracje, w tym
`0003_minion_runs.sql`. Nie kopiuje ani nie modyfikuje produkcyjnej bazy D1.

## Konfiguracja i próba bez publikacji

`agent/config.json` definiuje repozytorium, gałąź bazową, dozwolony katalog
źródeł i konkretne komendy kontroli. Komendy nie pochodzą ze zgłoszenia ani modelu.
Obecny profil obsługuje `formularz/public/` w `sylwester-steuer-bot/blueprint-minions`.

Domyślne `MINION_PUBLISH_PR=false` pozwala przejść analizę i weryfikację, ale
kończy run wynikiem `verified`, bez commita, push i PR. Klon z poprawką pozostaje
w `agent/.local/workspaces/`. Zgłoszenie wraca do statusu `Otwarte`.
Ten tryb nadal wywołuje OpenAI API i wymaga tokena GitHub do odczytu repozytorium.

Aby publikować PR po poprawnej weryfikacji, ustaw `MINION_PUBLISH_PR=true`
przed uruchomieniem portalu. Każde kliknięcie jest osobnym uruchomieniem;
agent nie przegląda automatycznie kolejki zgłoszeń.

## Regresja wizualna wymagana przez US-01

Obecna aplikacja nie ma jeszcze automatycznych testów regresji wizualnej.
Jeśli opis wymaga takiej weryfikacji, agent kończy run wynikiem
`human_required`, zamiast utworzyć PR po samym buildzie. Dwie próby nie usuwają
tego wymagania.

Po przygotowaniu rzeczywistego testu ustaw w `config.json`:

```json
{
  "visualCheck": {
    "name": "Regresja wizualna",
    "command": ["node", "formularz/scripts/visual-check.mjs"]
  }
}
```

Powyższy skrypt to przykład kontraktu, nie istniejący test. Należy go dostarczyć
wraz z zatwierdzonymi wzorcami i przygotować obraz Docker zawierający wszystkie
zależności oraz przeglądarkę. Weryfikacja ma działać bez pobierania zależności z sieci.
Nie ustawiaj fikcyjnego testu ani polecenia zawsze kończącego się sukcesem.

## Integracja z portalem

- `GET /tasks/agentN/repair` — formularz uruchomienia.
- `POST /tasks/agentN/repair` — formularz bez JavaScript; po przyjęciu przekierowanie do zgłoszenia.
- `POST /api/tasks/agentN/repair` — JSON z `location`, `incorrectText`, `correctText`,
  z nagłówkiem `Authorization: Bearer KLUCZ_OPERATORA`; odpowiedź `202` zawiera `runId`.
- `GET /api/tasks/agentN/runs` — ostatni przebieg i jego raport.

Operator potwierdza rodzaj zmiany na formularzu przeznaczonym wyłącznie do literówek.
Pola dla US-01 są podpowiadane z opisu, ale można je poprawić przed uruchomieniem.
Zgłoszenie musi mieć status Otwarte, W realizacji lub Odrzucone. Aktywny run blokuje
kolejne uruchomienie i edycję zgłoszenia. Zmiana treści w trakcie przygotowania runu
powoduje konflikt zamiast naprawy nieaktualnego zgłoszenia.

Po przyjęciu runu zgłoszenie ma status `W realizacji`; po PR — `Code Review`.
Niepowodzenie lub wynik lokalny bez PR przywraca `Otwarte`, z wyraźnym wynikiem
„Wymaga człowieka” albo „Zweryfikowano lokalnie” w raporcie.
Nieprawidłowe dane i brak uprawnień nie uruchamiają agenta.

Po restarcie przerwane runy są oznaczane jako wymagające człowieka. Nie są
automatycznie ponawiane: gałąź lub PR mogły powstać przed przerwaniem procesu.
Sprawdź GitHub przed ponownym uruchomieniem.

## Izolacja i przyszłe Cloudflare

Wersja lokalna używa osobnego katalogu Git dla każdego runu i Dockera do kontroli
projektu. Orkiestrator, komunikacja OpenAI/GitHub i dokładna zamiana tekstu działają
w lokalnym procesie Node. Nie jest to jeszcze Cloudflare Sandbox.
Przy przyszłej migracji `DockerWorkspace` należy zastąpić adapterem Cloudflare Sandbox,
a lokalną kolejkę — trwałą kolejką wykonawczą. Interfejs portalu korzysta z
bindingu `MINION.fetch`, który lokalny serwer podłącza w pamięci. Nie skonfigurowano
zdalnego endpointu agenta ani publicznego dostępu do lokalnego procesu.

## Testy

Z głównego katalogu:

```powershell
node agent/scripts/check.mjs
node --test agent/tests/*.test.mjs youtrack/tests/*.test.mjs
node youtrack/scripts/build.mjs
```

Testy używają kontrolowanych atrap modelu, workspace i GitHub. Nie zużywają
OpenAI API i nie tworzą rzeczywistych PR. Obejmują dwie próby, ograniczenie diff,
brak wymaganej regresji wizualnej, odrzucenie danych, ochronę klucza operatora,
blokadę równoległych runów, raport i przejście do Code Review.
Testów rzeczywistego modelu, kontenera i publikacji PR nie zastępują.

Dokumentacja integracji:
[OpenAI Responses API](https://developers.openai.com/api/reference/resources/responses/methods/create),
[GitHub Pull Requests API](https://docs.github.com/en/rest/pulls/pulls).
