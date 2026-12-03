# Typo Minion — lokalny agent naprawy literówek

Implementacja blueprintu [SKILL.md](SKILL.md), zintegrowana z lokalnym portalem
Minion Desk. Nie jest wdrożona na Cloudflare. Obecny portal produkcyjny nie został
zmieniony przez dodanie agenta; przycisk jest dostępny po uruchomieniu nowej wersji lokalnie.


Diagram procesu: [BLUEPRINT.jpg](BLUEPRINT.jpg). Edytowalne źródło: [BLUEPRINT.md](BLUEPRINT.md) — podgląd Markdown z obsługą Mermaid.

Wariant chmurowy i publikacja z zachowaniem lokalnego npm start: [instrukcja Cloudflare](../docs/CLOUDFLARE.md).

## Gdzie działa agent i jak komunikuje się z LLM

[SKILL.md](SKILL.md) opisuje blueprint procesu. Program nie odczytuje tego pliku
jako promptu ani nie wykonuje go bezpośrednio. Właściwa implementacja znajduje się
w katalogu [src/](src/), a instrukcje wysyłane do modelu są zapisane w
[planner-contract.js](src/planner-contract.js).

| Plik | Rola |
| --- | --- |
| [local.js](src/local.js) | Pobiera przebieg z lokalnej kolejki, odczytuje dane z D1, uruchamia runner i zapisuje wynik. |
| [runner.js](src/runner.js) | Steruje przygotowaniem klonu, wyszukiwaniem, analizą LLM, poprawką, testami i publikacją PR. |
| [discovery.js](src/discovery.js) | Wyszukuje kandydatów i dodaje kontekst stron, formularzy oraz tłumaczeń. |
| [llm.js](src/llm.js) | Wybiera dostawcę i model na podstawie konfiguracji oraz kluczy. |
| [openai.js](src/openai.js) | Wysyła POST do OpenAI Responses API. |
| [gemini.js](src/gemini.js) | Wysyła POST do Gemini generateContent API. |
| [planner-contract.js](src/planner-contract.js) | Definiuje instrukcje, schemat odpowiedzi JSON i walidację decyzji modelu. |
| [policy.js](src/policy.js) | Sprawdza dozwolony zakres i wykonuje dokładną zamianę wybranych tekstów. |
| [sandbox.js](src/sandbox.js) | Obsługuje osobny klon i gałąź Git oraz kontrole w Dockerze. |
| [github.js](src/github.js) | Tworzy Pull Request po pozytywnej weryfikacji i przy włączonej publikacji. |

Przepływ wykonania wygląda następująco:

1. Portal zapisuje zgłoszenie naprawy w D1 i przekazuje identyfikator przebiegu agentowi.
2. local.js odczytuje dane, wybiera planner OpenAI/Gemini i uruchamia runMinion z runner.js.
3. Runner przygotowuje klon, wyszukuje tekst i wywołuje model:

```js
const decision = await planner({
  input,       // zgłoszenie, opis miejsca, błędna i poprawna treść
  candidates,  // znalezione fragmenty kodu i kontekst formularzy
  failures,    // nazwy nieudanych kontroli poprzedniej próby
  attempt      // numer próby: 1 albo 2
});
```

4. Adapter dostawcy wysyła instrukcje z planner-contract.js, powyższe dane
   oraz wymagany schemat odpowiedzi JSON. OpenAI używa /v1/responses,
   a Gemini /v1beta/models/{model}:generateContent.
5. Model zwraca action=fix z listą path/occurrence albo action=human,
   jeśli miejsca poprawki nie da się ustalić jednoznacznie.
6. Lokalny kod waliduje decyzję, wykonuje ograniczoną zamianę i uruchamia kontrole.
   Po sukcesie może wykonać commit, push i utworzyć PR; po nieudanych kontrolach
   dopuszcza drugą próbę zgodnie z blueprintem.

Do LLM trafiają dane zgłoszenia i znalezione fragmenty dozwolonego kodu wraz
z kontekstem, nie cały klon repozytorium. Model wybiera wystąpienia; nie otrzymuje
narzędzia wykonywania poleceń ani możliwości zastosowania dowolnego patcha.
Klucz dostawcy służy wyłącznie do uwierzytelnienia żądania HTTP
(Authorization dla OpenAI, x-goog-api-key dla Gemini). Klucze GitHub i operatora
nie są częścią danych przekazywanych plannerowi.


## Dostęp bez logowania

Aplikacja działa w trybie MINION_AUTH_MODE=public. Nie wymaga loginu, hasła, kodu e-mail ani cookie sesji. Każdy z dostępem do adresu aplikacji może przeglądać i edytować zgłoszenia, uruchamiać naprawy AI oraz resetować wspólną demonstrację. Po wdrożeniu dotyczy to również https://minion.e-steuer.cloud.

Nie konfiguruj Cloudflare Access ani wspólnego konta dla tego wdrożenia. Jeśli Access był już skonfigurowany na koncie dla tej domeny, trzeba wyłączyć jego ochronę przy przełączeniu; lokalna zmiana nie modyfikuje panelu Cloudflare.

Do uruchomienia wystarczy npm start. Rootowy wrangler.jsonc, agent/.env.example i bieżący prywatny agent/.env mają tryb public. Gdy serwer działał z poprzednią konfiguracją, wykonaj npm stop i npm start. Nie są potrzebne sekrety DEMO_LOGIN_USERNAME, DEMO_PASSWORD_HASH ani DEMO_SESSION_SECRET; lokalne wartości oraz plik .local/shared-account.txt zostały usunięte. Nie publikuj dawnych danych konta.

Klucze Gemini/OpenAI, GitHub i MINION_OPERATOR_TOKEN pozostają sekretami backendu. Publiczny użytkownik nie wpisuje klucza operatora — serwer używa go wewnętrznie. Potwierdzenie resetu, kopie danych, blokada aktywnych przebiegów, zakres zmian agenta i weryfikacja PR pozostają obowiązujące. Żądania zmieniające dane wymagają Origin aplikacji, aby odrzucać formularze wysyłane z obcych witryn; nie stanowi to logowania ani ograniczenia dostępu do publicznego API.

Starsze tryby local, shared-account, cloudflare-access i operator-token pozostają w kodzie jako opcjonalne, ale nie są bieżącą konfiguracją. Nie uruchamiaj account:setup podczas zwykłego przygotowania publicznej aplikacji, bo polecenie ponownie włącza konto. Migracja 0007 i nieaktywne tabele sesji pozostają dla zgodności istniejących baz.


Dalsze sekcje o wspólnym koncie i Cloudflare Access opisują starsze opcjonalne warianty; bieżące wdrożenie jest publiczne.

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

Starsze wywołania z location nadal działają i zawężają wyszukiwanie do wskazanego pliku/katalogu. W trybie wspólnego konta API wymaga cookie sesji oraz Origin aplikacji. Bez podanego pageContext agent korzysta z opisu zgłoszenia.


## Wspólne konto aplikacji

Użytkownik wybrał wspólny login i hasło zamiast kodów e-mail Cloudflare Access. Uruchom npm run account:setup z katalogu głównego; dane prywatne są w ignorowanym .local/shared-account.txt, konfiguracja w agent/.env. Po restarcie serwera zaloguj się na /login. Sesja daje uprawnienia operatora bez wpisywania MINION_OPERATOR_TOKEN. Wylogowanie jest w menu. Zmiana hasła: npm run account:setup -- --rotate i restart; unieważnia poprzednie sesje. Wdrożenie wymaga sekretów DEMO_LOGIN_USERNAME, DEMO_PASSWORD_HASH, DEMO_SESSION_SECRET oraz migracji 0007. Szczegóły w głównym README.

## Autoryzacja operatora bez wpisywania klucza

Przy `MINION_AUTH_MODE=local` (domyślny tryb `npm start`) formularz **Napraw z AI** nie ma pola klucza operatora. Backend używa `MINION_OPERATOR_TOKEN` ze swojego środowiska po potwierdzeniu lokalnego pochodzenia żądania. Klucz nie jest wysyłany do przeglądarki, nie jest ukrytym polem formularza i nie trafia do raportu ani zgłoszenia. Nadal musisz sam potwierdzić dane i kliknąć uruchomienie.

Tryb lokalny wymaga działającego mostu na adresie loopback. POST musi mieć zgodny nagłówek Origin; obca strona i brak Origin są odrzucane. To tryb do pracy na własnym komputerze, nie do udostępniania w sieci.

Dostępne tryby:

| `MINION_AUTH_MODE` | Sposób potwierdzenia uprawnień |
| --- | --- |
| `local` | Lokalny most i zgodne pochodzenie żądania; bez pola klucza |
| `cloudflare-access` | Podpisany token Cloudflare Access; bez pola klucza |
| `operator-token` | Dotychczasowy ręczny klucz w formularzu lub nagłówku Authorization API |

Po zmianie trybu uruchom aplikację ponownie. Automatyzacje API bez Origin mogą używać jawnego trybu `operator-token`; tryb lokalny wymaga żądania z Origin aplikacji.

### Przygotowanie Cloudflare Access

Przy przyszłym wdrożeniu:

1. Utwórz aplikację Cloudflare Access dla docelowej domeny portalu. Politykę Allow ogranicz do operatorów uprawnionych do uruchamiania napraw.
2. Skonfiguruj `MINION_AUTH_MODE=cloudflare-access`, `CF_ACCESS_TEAM_DOMAIN=https://<twoj-zespol>.cloudflareaccess.com` i `CF_ACCESS_AUD=<AUD-aplikacji>` w środowisku Workera.
3. Wartość `MINION_OPERATOR_TOKEN` dodaj jako **Worker Secret**, nie jako publiczną zmienną lub plik statyczny. Dotyczy to również pozostałych kluczy backendu w docelowej architekturze.
4. Zaloguj się przez Access. Aplikacja zweryfikuje nagłówek Cf-Access-Jwt-Assertion: podpis RS256 z aktualnym zestawem kluczy zespołu, issuer, AUD, exp, iat i nbf, gdy występuje.

Rootowa konfiguracja Wrangler domyślnie wymaga Cloudflare Access. Lokalny skrypt startowy nadpisuje ten tryb ustawieniem z prywatnego .env, domyślnie local. W trybie Access brak konfiguracji lub poprawnego tokenu blokuje całą wspólną aplikację kodem 403. Zmiana nagłówka na tekst bez ważnego podpisu nie daje dostępu. Wszystkie zasoby nadal przechodzą najpierw przez Workera (run_worker_first).

Przygotowano kod autoryzacji; nie skonfigurowano jeszcze aplikacji Access na koncie i nie wykonano wdrożenia. Backend Miniona, Cloudflare Sandbox, trwała kolejka i migracje produkcyjne pozostają osobnym etapem. **Nie publikuj obecnego portalu samym wrangler deploy.**

Dokumentacja: [tokeny Access](https://developers.cloudflare.com/cloudflare-one/access-controls/applications/http-apps/authorization-cookie/validating-json/), [sekrety Workers](https://developers.cloudflare.com/workers/configuration/secrets/).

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

## Co jest zaimplementowane

- Jedno ręcznie uruchomione zgłoszenie tworzy jeden run i osobny klon repozytorium.
- Identyfikator zgłoszenia, opis, lokalizacja, błędna i poprawna treść oraz
  repozytorium są walidowane przed uruchomieniem. Repozytorium i dozwolony katalog
  pochodzą z konfiguracji operatora, nie z odpowiedzi modelu.
- Wybrany model OpenAI lub Gemini wybiera konkretne wystąpienia tekstu przez Responses API i JSON Schema.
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

## Uruchomienie ze wspólną aplikacją

Aktualny sposób pracy: `npm ci`, `npm run agent:setup`, uzupełnienie prywatnego `agent/.env`, uruchomiony Docker Desktop oraz `npm run sandbox:build`, następnie `npm start` z głównego katalogu repozytorium.

Stan gotowości: http://127.0.0.1:3000/agent. Zgłoszenie pokazowe: http://127.0.0.1:3000/tasks/agent1. `npm stop` zatrzymuje aplikację i proces agenta. Zmiany w .env wymagają ponownego uruchomienia. Domyślna publikacja PR pozostaje wyłączona.

Wrangler obsługuje portal oraz D1, a proces Node wykonuje operacje Git, OpenAI i Docker. Lokalny adapter `agent/src/bridge.js` komunikuje się z zamkniętym zestawem operacji D1 w `src/local-bridge.js`. Uwierzytelnienie mostu korzysta z nowego losowego klucza przy każdym starcie, zapisanego wyłącznie w ignorowanym `.local/minion-dev.env`. Nie jest to klucz operatora wpisywany w formularzu. Endpointy mostu działają wyłącznie na lokalnych adresach, a sam proces nasłuchuje na 127.0.0.1 z portem nadawanym automatycznie.

Przy braku konfiguracji strony działają, a formularz naprawy pokazuje stan niegotowości. Nie uruchamia się modelu ani napraw automatycznie przy starcie.

Poniższa starsza instrukcja dotyczy osobnego serwera Node na porcie 4180 i jego osobnej bazy. Do bieżącej aplikacji używaj sposobu opisanego powyżej.

## Starszy serwer Node — uruchomienie

Wymagane: Node.js 24, Git, uruchomiony Docker Desktop z kontenerami Linux,
klucz OpenAI API lub Gemini API i token GitHub ograniczony do tego repozytorium.

1. Skopiuj `agent/.env.example` do `agent/.env`.
2. Ustaw `OPENAI_API_KEY` lub `GEMINI_API_KEY`, odpowiedni model (`OPENAI_MODEL` / `GEMINI_MODEL`), `GITHUB_TOKEN` i `MINION_OPERATOR_TOKEN`
   (ostatni ma mieć minimum 32 znaki; podajesz go w formularzu naprawy).
3. Token GitHub powinien mieć uprawnienia `Contents: write`, `Pull requests: write`
   i odczyt metadanych wyłącznie wskazanego repozytorium. Chroń gałąź `main`
   regułami GitHub wymagającymi PR i review; sam token Contents nie zapewnia
   ograniczenia do gałęzi roboczej. Kod agenta nigdy nie wysyła zmian do `main`.
4. Pobierz obraz sandboxa:

   ```powershell
   npm run sandbox:build
   ```

5. Z głównego katalogu repozytorium uruchom portal:

   ```powershell
   node youtrack/scripts/serve.mjs
   ```

6. Otwórz http://127.0.0.1:4180/tasks/agent1, kliknij **Napraw z AI**,
   sprawdź uzupełnione pola i podaj klucz operatora. Uruchom naprawę.
7. Odśwież stronę zgłoszenia, aby zobaczyć raport postępu lub wynik.

Oba serwery wymagają obecnie `npm ci` z głównego katalogu repozytorium, aby zainstalować również bibliotekę autoryzacji. `.env` i `.local/` są ignorowane przez Git.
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

Test jest już skonfigurowany. Zbuduj obraz przez `npm run sandbox:build` i ustaw `MINION_SANDBOX_IMAGE=blueprint-minion:visual`. Wykonanie korzysta z Chromium i wzorców PNG dla widoku komputerowego oraz mobilnego, bez sieci i sekretów. Lokalnie: `npm run test:visual`.

Zaufany test jest w obrazie pod `/opt/visual/check.mjs`, dzięki czemu działa również dla obecnego zdalnego kodu bez nowych plików testów. Wyłącznie dozwolona różnica tekstu US-01 jest normalizowana w DOM zrzutu; rzeczywistą poprawkę źródła sprawdza niezależnie polityka agenta. Brak wzorca lub różnica wyglądu oznacza błąd. Agent nie aktualizuje wzorców. Dokładna procedura: [visual/README.md](visual/README.md).

Workflow `.github/workflows/verify.yml` przygotowano do kontroli PR/push. Zacznie działać po zapisaniu zmian na GitHub. Nie wykonano wdrożenia.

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
