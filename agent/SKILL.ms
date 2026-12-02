# Blueprint Miniona — automatyczna poprawa literówek

## Cel i zakres

Celem Miniona jest automatyczna realizacja zgłoszeń dotyczących literówek występujących w istniejącej aplikacji.
Agent jest uruchamiany na żądanie użytkownika, samodzielnie analizuje zgłoszenie, lokalizuje błąd w kodzie źródłowym,
wprowadza poprawkę oraz przygotowuje Pull Request w repozytorium GitHub.
Blueprint jest uniwersalny w ramach kategorii zgłoszeń dotyczących literówek.
Każde zgłoszenie uruchamia niezależną instancję Miniona, która realizuje zadanie zgodnie z tym samym schematem postępowania.

## Uruchomienie i dane wejściowe

Proces rozpoczyna się w istniejącym systemie zgłoszeń poprzez naciśnięcie przycisku „Napraw z AI”.

Do Miniona przekazywane są następujące informacje:

- Identyfikator zgłoszenia.
- Opis zgłoszonego błędu.
- Lokalizacja błędu w aplikacji.
- Błędna treść.
- Oczekiwana, poprawna treść.
- Identyfikator repozytorium GitHub.

## Rodzaje kroków

Blueprint składa się z trzech rodzajów kroków:

- **D – deterministyczny:** czynność wykonywana automatycznie według zdefiniowanych reguł.
- **A – agentowy:** czynność wymagająca analizy lub podjęcia decyzji przez agenta AI.
- **H – Human:** czynność wykonywana przez człowieka.

## Przebieg procesu

### 1. Pobranie zgłoszenia i rozpoczęcie naprawy (D)

Po naciśnięciu przycisku „Napraw z AI” system pobiera dane zgłoszenia i przekazuje je do mechanizmu uruchamiającego Miniona. Zgłoszenie otrzymuje status informujący o rozpoczęciu automatycznej naprawy "W realizacji".

### 2. Walidacja danych i uprawnień (D)

System sprawdza kompletność danych, uprawnienia użytkownika oraz zgodność rodzaju zgłoszenia z przeznaczeniem Blueprintu.

W przypadku niekompletnych lub nieprawidłowych danych proces zostaje przerwany, a użytkownik otrzymuje informację o przyczynie odrzucenia zadania.

### 3. Przygotowanie środowiska i gałęzi roboczej (D)

System uruchamia izolowane środowisko wykonawcze (sandbox) na platformie Cloudflare, pobiera aktualny kod źródłowy z repozytorium GitHub oraz tworzy osobną gałąź roboczą (branch) powiązaną z identyfikatorem zgłoszenia.

Minion nie posiada uprawnień do bezpośredniej modyfikacji głównej gałęzi repozytorium ani środowiska produkcyjnego.

### 4. Wyszukanie błędnego tekstu (D)

System automatycznie przeszukuje kod źródłowy w celu znalezienia wystąpień błędnego tekstu.

Lista odnalezionych plików i fragmentów kodu zostaje przekazana agentowi jako kontekst niezbędny do realizacji zadania.

### 5. Analiza zgłoszenia i wybór miejsc do poprawy (A)

Minion, wykorzystując model językowy OpenAI, analizuje treść zgłoszenia oraz odnalezione fragmenty kodu.

Agent ustala, które wystąpienia błędnego tekstu dotyczą zgłoszonego problemu i wymagają modyfikacji.

Jeżeli nie można jednoznacznie ustalić miejsca występowania błędu, zadanie zostaje przekazane do ręcznej realizacji.

### 6. Wprowadzenie poprawki (A)

Minion wprowadza poprawkę w odpowiednich plikach kodu źródłowego.

Agent ogranicza zakres zmian do elementów niezbędnych do realizacji zgłoszenia. Nie modyfikuje logiki biznesowej, konfiguracji aplikacji ani zależności projektu.

### 7. Automatyczna weryfikacja poprawki (D)

System przeprowadza deterministyczną weryfikację wykonanej poprawki, obejmującą:

- Sprawdzenie zakresu zmian w kodzie.
- Sprawdzenie obecności poprawnego tekstu we wskazanym miejscu.
- Uruchomienie dostępnych testów automatycznych.
- Sprawdzenie poprawności składni i budowania aplikacji, jeżeli projekt udostępnia takie mechanizmy.

Jeżeli wszystkie wymagane mechanizmy weryfikacji zakończą się pozytywnie, proces przechodzi do kroku 10.

W przeciwnym przypadku uruchamiana jest pętla naprawcza.

### 8. Pętla naprawcza (A)

Minion otrzymuje wyniki nieudanej weryfikacji, analizuje przyczyny błędów i podejmuje kolejną próbę poprawienia kodu.

Po wprowadzeniu zmian proces powraca do kroku 7.

Łączna liczba prób implementacji jest ograniczona do dwóch, wliczając pierwszą próbę.

### 9. Zakończenie po wyczerpaniu limitu prób (D)

Jeżeli po dwóch próbach poprawka nie przejdzie automatycznej weryfikacji, system kończy pracę Miniona.

Do systemu zgłoszeń przekazywany jest raport zawierający opis wykonanych czynności, wyniki weryfikacji oraz przyczynę niepowodzenia.

Zgłoszenie otrzymuje status wymagający interwencji człowieka. Pull Request nie jest automatycznie tworzony.

### 10. Utworzenie Pull Request (D)

Po pozytywnej weryfikacji system automatycznie zapisuje zmiany w postaci commita, przesyła gałąź roboczą do repozytorium GitHub oraz tworzy Pull Request.

Pull Request zawiera:

- Identyfikator zgłoszenia.
- Opis wprowadzonej poprawki.
- Informację o zmodyfikowanych plikach.
- Wyniki automatycznej weryfikacji.
- Informację o wykonaniu zadania przez agenta AI.

Link do Pull Request zostaje zapisany w systemie zgłoszeń, a zgłoszenie otrzymuje status oczekującego na weryfikację (Code Review).

### 11. Code Review i decyzja o akceptacji (H)

Programista przeprowadza Code Review, sprawdza zgodność zmian ze zgłoszeniem oraz podejmuje decyzję o ich zaakceptowaniu lub odrzuceniu.

Po zaakceptowaniu i scaleniu zmian zgłoszenie może zostać oznaczone jako rozwiązane. W przypadku odrzucenia zadanie trafia do ręcznej realizacji.

Minion nie podejmuje samodzielnie decyzji o scaleniu kodu ani wdrożeniu zmian na produkcję.

## Rezultaty procesu

Proces może zakończyć się jednym z trzech rezultatów:

- **Sukces Miniona** – utworzenie Pull Request po pozytywnej automatycznej weryfikacji.
- **Niepowodzenie Miniona** – przekazanie zadania do człowieka po wyczerpaniu limitu prób lub braku możliwości jednoznacznej realizacji zadania.
- **Odrzucenie zadania** – nieprawidłowe dane wejściowe lub brak wymaganych uprawnień.

Ostateczna akceptacja zmian pozostaje w gestii człowieka.

## Zasady działania

- Jedno zgłoszenie uruchamia jedną instancję Miniona (One Shot).
- Agent pracuje w izolowanym środowisku wykonawczym.
- Zakres zmian ograniczony jest do realizowanego zgłoszenia.
- Maksymalna liczba prób implementacji wynosi dwa.
- Agent nie posiada uprawnień do samodzielnego scalania kodu.
- Wszystkie Pull Requesty podlegają weryfikacji przez człowieka.

## Uzasadnienie podejścia

Poprawianie literówek jest zadaniem powtarzalnym, posiadającym jasno określony cel, ograniczony zakres oraz możliwość automatycznej weryfikacji.

Zastosowanie hybrydowego Blueprintu pozwala ograniczyć wykorzystanie modelu językowego do czynności wymagających analizy kontekstu i modyfikacji kodu. Pozostałe czynności wykonywane są deterministycznie, co zwiększa przewidywalność procesu i ogranicza ryzyko niepożądanych działań agenta.

Rozwiązanie jest zgodne z podejściem Stripe Minions, w którym agent wspomaga istniejący proces SDLC, natomiast człowiek zachowuje kontrolę nad ostateczną akceptacją.
