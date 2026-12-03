# Blueprint lokalnego Miniona — automatyczna poprawa literówek

## Cel i zakres

Ten dokument opisuje obecną implementację lokalną. Instrukcja uruchomienia:
[README.md](README.md); profil aplikacji: [config.json](config.json).
Osobny, wdrożony wariant chmurowy opisuje [instrukcja Cloudflare](../docs/CLOUDFLARE.md).
Ten blueprint i powiązany diagram nadal opisują wykonanie lokalne.

Minion jest uruchamiany ze zgłoszenia przyciskiem „Napraw z AI”. Wyszukuje błędny
tekst, wybiera wystąpienia pasujące do zgłoszenia, wykonuje ograniczoną zamianę
oraz weryfikuje wynik. Przy włączonej publikacji tworzy Pull Request na GitHub.
Ostateczna akceptacja i merge należą do człowieka.

Aktualny profil dopuszcza repozytorium `sylwester-steuer-bot/blueprint-minions`,
gałąź bazową `main` i katalog `formularz/public/`. Kandydaci do poprawy pochodzą
z plików JSON, HTML i TXT. Minion nie jest ogólnym agentem modyfikującym dowolny
kod repozytorium. Zmiana profilu wymaga dostosowania zakresu i kontroli.

## Środowisko lokalne

- `npm start` uruchamia lokalny Workers/D1 przez Wrangler i proces Node.js agenta.
- Portal i agent wymieniają dane przez wewnętrzny uwierzytelniony most na loopback.
- Node.js obsługuje kolejkę, Git, model, zapis poprawki, raport oraz GitHub API.
- Każdy przebieg ma własny identyfikator, klon repozytorium i gałąź.
- Przebiegi wykonują się kolejno we wspólnej kolejce w pamięci procesu Node.js.
  Osobny przebieg nie oznacza osobnego procesu agenta ani Cloudflare Sandboksa.
- Docker Desktop z silnikiem Linux jest potrzebny do automatycznych kontroli.
  Testy działają w kontenerach; orkiestrator i operacje Git działają na hoście.

Do przygotowania środowiska służą `npm ci`, `npm run agent:setup`
i `npm run sandbox:build`. Sekrety dostawcy LLM, GitHub i operatora są w prywatnym
`agent/.env`; konfigurację przenosi się według `agent/.env.example`.
Po zmianie konfiguracji wymagany jest restart aplikacji.

Obecny tryb `MINION_AUTH_MODE=public` udostępnia aplikację bez logowania,
włącznie z uruchamianiem napraw i resetem demonstracji. Sekret operatora jest
używany wewnętrznie przez backend, nie jest wpisywany przez użytkownika.
Żądania zmieniające dane wymagają zgodnego Origin. To kontrola pochodzenia
żądania, a nie uwierzytelnienie osoby.

## Dane wejściowe

System przekazuje do Miniona:

- identyfikator zgłoszenia i jego opis, obejmujący tytuł, user story oraz kryteria;
- `pageContext`: opis formularza, strony lub elementu interfejsu;
- błędną treść i oczekiwaną poprawną treść;
- repozytorium i dozwolony zakres wynikające z konfiguracji.

Użytkownik nie musi znać pliku ani klucza tłumaczenia. Przykład miejsca:
„Formularz zgłoszenia szkody — przycisk wysłania na dole strony”. Wcześniejsze API
może nadal podać opcjonalne `location`, aby zawęzić przeszukiwanie do pliku lub
katalogu. Bez ścieżki system przeszukuje skonfigurowany `sourceRoot`.
Brak `pageContext` w API powoduje użycie opisu zgłoszenia jako kontekstu.

## Rodzaje kroków

- **D — deterministyczny:** walidacja, wyszukiwanie, zamiana wybranego tekstu,
  kontrole, operacje Git/GitHub i zapis stanu.
- **A — agentowy:** model analizuje kontekst i wybiera wystąpienia do poprawy.
- **H — człowiek:** doprecyzowanie niejednoznacznego zadania, Code Review i merge.

## Przebieg procesu

### 1. Przyjęcie i walidacja zgłoszenia (D)

Po kliknięciu „Napraw z AI” backend sprawdza dane, dozwolone repozytorium i zakres,
status zgłoszenia oraz gotowość agenta. Gotowość można sprawdzić pod `/agent`.
Naprawa dotyczy niewielkiej zmiany tekstu, bez dodawania kodu lub zmiany logiki.

Akceptowane statusy zgłoszenia to Otwarte, W realizacji i Odrzucone. Aktywny
przebieg blokuje kolejne uruchomienie dla tego samego zgłoszenia i jego edycję.
Zmiana zgłoszenia w trakcie przygotowania żądania powoduje konflikt zamiast
uruchomienia naprawy nieaktualnych danych.

Po przyjęciu powstaje rekord przebiegu `queued`, a zgłoszenie otrzymuje status
W realizacji. Niepoprawne dane są odrzucane przed uruchomieniem pracy modelu.

### 2. Kolejka, klon i gałąź robocza (D)

Proces Node.js pobiera przebieg z kolejki i oznacza go jako `running`. Pobiera
aktualny kod gałęzi bazowej z GitHub do osobnego katalogu roboczego i tworzy gałąź
`minion/agentN-<losowy UUID>`. Nie pracuje na głównym katalogu użytkownika.

Klon, wyszukiwanie oraz zapis plików są wykonywane lokalnie na hoście.
Dowiązania symboliczne i wyjście poza katalog roboczy są odrzucane.

### 3. Wyszukanie tekstu i kontekstu strony (D)

System wyszukuje dokładne wystąpienia błędnego tekstu w dozwolonych plikach.
Dla HTML pomija wystąpienia w skryptach, stylach, atrybutach i komentarzach.
Analiza statyczna dodaje do kandydatów klucze tłumaczeń, tytuły stron, nazwy
formularzy, nagłówki i odwołania `data-i18n`, jeśli da się je odczytać z kodu.

Kontekst stron jest ograniczony do 20 dokumentów HTML. Więcej niż 40 wystąpień
lub brak wystąpień kończy przebieg komunikatem wymagającym doprecyzowania.
System nie pobiera URL podanego przez użytkownika i nie wykonuje skryptów strony
w celu wyszukania literówki.

### 4. Analiza i wybór miejsc do poprawy (A)

Model OpenAI lub Gemini otrzymuje zgłoszenie, opis miejsca i kandydatów z kontekstem.
Wybór dostawcy i modelu wynika z `LLM_PROVIDER`, dostępnych kluczy i ustawień modeli.
Przy `auto` jeden podany klucz wybiera dostawcę; dwa wymagają jawnego wyboru.

Model może wskazać wyłącznie znalezione wystąpienia albo zwrócić decyzję `human`.
Opis i kod są traktowane jako niezaufane dane. Model nie ma narzędzia wykonywania
poleceń i nie generuje dowolnego patcha. Niejednoznaczność oznacza przekazanie
zadania do człowieka, bez poprawiania wszystkich podobnych tekstów na ślepo.

### 5. Zastosowanie poprawki (D na podstawie decyzji A)

Lokalna polityka sprawdza wskazane pliki i wystąpienia, a następnie zastępuje
wyłącznie zatwierdzony błędny tekst oczekiwaną treścią. Dla JSON sprawdza również,
że nie zmieniono kluczy, struktury ani pozostałych danych.

Agent nie zmienia logiki biznesowej, zależności, konfiguracji ani plików spoza
zakresu. Poprawka powstaje w osobnym klonie, nie we wdrożonej aplikacji.

### 6. Weryfikacja poprawki (D)

Na hoście sprawdzany jest zakres Git diff, whitespace i zgodność zapisanych plików
z dozwoloną zamianą. Kontrole z `config.json` są uruchamiane w Dockerze na kopii
źródeł. Obecny profil obejmuje składnię JavaScript i budowanie formularza.

Kontener nie otrzymuje sieci ani sekretów backendu, działa jako użytkownik bez
uprawnień root, z limitami zasobów i źródłami zamontowanymi tylko do odczytu.
Nie należy utożsamiać tego z uruchomieniem całego procesu Miniona w kontenerze.

Gdy opis zgłoszenia wymaga regresji wizualnej, wykonywany jest skonfigurowany
`visualCheck`. Brak tej kontroli lub jej niepowodzenie blokuje publikację PR.
Obecne testy Playwright desktop/mobile dotyczą scenariusza US-01 i normalizują
wyłącznie dozwoloną etykietę przycisku. Inne poprawki widocznych tekstów mogą
wymagać przygotowania właściwych testów; agent nie aktualizuje wzorców sam.

### 7. Druga próba albo zakończenie (A/D)

Po nieudanej weryfikacji model otrzymuje nazwy nieudanych kontroli i może ponownie
wybrać wystąpienia. Zmiany poprzedniej próby są cofane w klonie przed ponownym
zapisem. Obie próby korzystają z początkowych źródeł i tej samej gałęzi.

Limit wynosi najwyżej dwie próby łącznie. Niejednoznaczność, brak tekstu,
błąd dostawcy, środowiska lub publikacji mogą zakończyć przebieg wcześniej.
Nie ma automatycznego przełączania na innego dostawcę po błędzie LLM.

### 8. Commit i Pull Request (D)

Po pozytywnej weryfikacji zachowanie zależy od `MINION_PUBLISH_PR`:

- `true`: commit, push osobnej gałęzi i utworzenie PR na GitHub;
- `false`: wynik `verified` — zweryfikowano lokalnie, bez commita, push i PR.

PR zawiera identyfikator zgłoszenia, opis zamiany, listę plików, wyniki kontroli
oraz informację o wykonaniu przez AI i wymaganym Code Review. Link jest zapisywany
w raporcie i polu `pullRequestUrl` zgłoszenia. Zgłoszenie przechodzi do Code Review.

Błąd po wysłaniu gałęzi lub podczas publikacji może pozostawić gałąź albo PR
wymagające sprawdzenia na GitHub przed kolejnym uruchomieniem.

### 9. Raport i obsługa statusów (D/H)

Raport przedstawia wynik, model, liczbę prób, znalezione wystąpienia, zmienione
pliki, gałąź, wyniki kontroli i link PR, jeśli powstał.

| Wynik przebiegu | Znaczenie | Status zgłoszenia po wykonaniu |
| --- | --- | --- |
| `succeeded` | PR został utworzony | Code Review |
| `verified` | Kontrole przeszły, publikacja wyłączona | Otwarte |
| `human_required` | Niejednoznaczność, błąd lub nieudana weryfikacja | Otwarte |
| `rejected` | Runner odrzucił niedozwolone dane | Otwarte |

„Wymaga człowieka” jest wynikiem raportu przebiegu, nie osobnym statusem zgłoszenia.
Walidacja HTTP przed przyjęciem przebiegu pozostawia zgłoszenie bez zmian.
Niepowodzenie przekazania do agenta przywraca wcześniejszy status zgłoszenia.

Po restarcie przerwane przebiegi otrzymują `human_required`; zgłoszenia pozostające
W realizacji wracają do Otwarte. System nie ponawia ich automatycznie, ponieważ
operacje na GitHub mogły już częściowo się wykonać. Kolejka nie jest trwałym
mechanizmem wykonawczym Cloudflare.

### 10. Code Review i decyzja o akceptacji (H)

Człowiek sprawdza PR i decyduje o akceptacji lub odrzuceniu. Aktualizacja statusu
po review i merge jest ręczna — nie ma automatycznej synchronizacji decyzji GitHub.
Kod Miniona nie wykonuje merge, deploymentu ani push do gałęzi bazowej.
Faktyczne uprawnienia tokenu i ochrona `main` są konfiguracją repozytorium GitHub.

## Reset i powtarzanie demonstracji

`/demo/reset` po potwierdzeniu tworzy kopię danych, przywraca początkowe US-01
oraz widoczną literówkę. Reset dotyczy całej instancji, jest blokowany przy
aktywnym przebiegu i nie usuwa gałęzi ani PR na GitHub. Nie wykonuje rollbacku kodu.

Przy powtarzanych pokazach pozostawiaj PR bez merge do gałęzi bazowej: agent
pobiera kod z GitHub, a reset demonstracji nie przywraca literówki na zdalnym `main`.
Szczegóły resetu online i poleceń terminala są w głównym [README](../README.md).
