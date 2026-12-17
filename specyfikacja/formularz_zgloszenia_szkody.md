## 1. User story

**Identyfikator:** US-FORM-01  
**Nazwa:** Rejestracja zgłoszenia szkody w portalu agenta  
**Aktor główny:** Agent Ubezpieczeniowy  
**System:** Portal agenta Polaris zintegrowany z systemem rejestracji szkód  
**Status dokumentu:** Projekt wymagań do uzgodnienia z właścicielem procesu

> **Jako Agent Ubezpieczeniowy chcę w imieniu klienta wprowadzić dane polisy,
> dane kontaktowe i opis zdarzenia oraz zarejestrować zgłoszenie szkody,
> aby przekazać je do dalszej obsługi i otrzymać jednoznaczne potwierdzenie
> przyjęcia wraz z numerem zgłoszenia.**

### Cel i wartość biznesowa

Formularz umożliwia rozpoczęcie obsługi rzeczywistej szkody podczas kontaktu
agenta z klientem. Prowadzi użytkownika przez wymagane informacje, ogranicza
liczbę niekompletnych zgłoszeń i zapewnia identyfikowalność przyjętej sprawy.

Sukcesem jest trwała rejestracja zgłoszenia w systemie rejestracji szkód. 

### Zakres historyjki

- Udostępnienie formularza zalogowanemu agentowi posiadającemu odpowiednie uprawnienia.
- Powiązanie zgłoszenia z istniejącą polisą.
- Wprowadzenie danych klienta, kontaktu i zdarzenia.
- Walidacja danych w interfejsie i po stronie serwera.
- Trwała rejestracja, nadanie unikalnego numeru i udostępnienie sprawy do dalszej obsługi.
- Wyświetlenie potwierdzenia z numerem zgłoszenia, datą przyjęcia i statusem.
- Obsługa błędów, utraty odpowiedzi, powtórzeń żądania i wygaśnięcia sesji.
- Ochrona danych oraz zapis informacji audytowych o operacji.

### Poza zakresem historyjki

- Budowa mechanizmu logowania i administracji użytkownikami; formularz korzysta
  z istniejącego mechanizmu tożsamości i uprawnień portalu.
- Rozpatrywanie roszczenia, wyliczenie odszkodowania i decyzja o odpowiedzialności.
- Rejestracja bez ustalonej polisy oraz dodatkowe formularze specyficzne dla produktów.
- Załączniki, dokumentacja fotograficzna i dane rachunku do wypłaty.
- Wysyłka potwierdzeń e-mail lub SMS; potwierdzenie na ekranie jest w zakresie.
- Kopie robocze, przywracanie niezapisanej treści na innym urządzeniu oraz edycja
  już przyjętego zgłoszenia.
- Obsługa zgłoszeń technicznych i integracja z agentem AI.

## 2. Dane formularza i reguły biznesowe

Formularz zawiera sekcje **„Polisa i klient”** oraz **„Szczegóły zdarzenia”**.
Pola wymagane są jednoznacznie oznaczone. E-mail i telefon tworzą grupę kontaktową:
co najmniej jedno z tych pól musi być poprawnie wypełnione.

| Sekcja | Pole | Obowiązkowość | Reguła poprawności |
| --- | --- | --- | --- |
| Polisa i klient | Numer polisy | Wymagane | Od 1 do 40 znaków po usunięciu skrajnych białych znaków. Musi wskazywać istniejącą polisę dostępną dla agenta. Format biznesowy wynika z reguł systemu polisowego. |
| Polisa i klient | Imię i nazwisko klienta | Wymagane | Od 1 do 100 znaków po usunięciu skrajnych białych znaków. Dopuszczone polskie i obce znaki, spacje, łączniki i apostrofy. Pole złożone wyłącznie z białych znaków jest niepoprawne. |
| Polisa i klient | Adres e-mail | Warunkowo wymagane | Wymagane, jeśli nie podano telefonu. Jeśli podane: poprawny format adresu, maksymalnie 254 znaki. Walidacja nie potwierdza istnienia skrzynki. |
| Polisa i klient | Telefon | Warunkowo wymagane | Wymagane, jeśli nie podano e-maila. Jeśli podany: maksymalnie 30 znaków; od 7 do 15 cyfr, opcjonalny znak „+” na początku i separatory: spacja, łącznik, nawiasy. Brak automatycznego zakładania kraju numeru. |
| Szczegóły zdarzenia | Rodzaj szkody | Wymagane | Jedna wartość ze słownika: Komunikacyjna, Majątkowa, Osobowa, Inna. Pozycja „Wybierz rodzaj szkody” nie jest wartością biznesową. |
| Szczegóły zdarzenia | Data zdarzenia | Wymagane | Poprawna data kalendarzowa, nie późniejsza niż bieżąca data biznesowa systemu. W tej specyfikacji przyjęto strefę Europe/Warsaw; zegar urządzenia nie jest źródłem rozstrzygającym. |
| Szczegóły zdarzenia | Opis zdarzenia | Wymagane | Minimum 20 znaków po usunięciu skrajnych białych znaków i maksymalnie 2000 znaków całej wprowadzonej treści. Opis powinien wskazywać przebieg, miejsce i skutki zdarzenia. |

### Reguły uzupełniające

- **RB-01:** Co najmniej jeden kanał kontaktu jest wymagany. Jeśli agent poda oba,
  oba muszą spełniać swoje reguły poprawności.
- **RB-02:** Przykłady i podpowiedzi nie są wartościami danych i nie są zapisywane.
- **RB-03:** Interfejs i serwer stosują te same reguły. Serwer ponownie weryfikuje
  dane niezależnie od wyniku walidacji w przeglądarce.
- **RB-04:** Weryfikacja dostępu do polisy odbywa się po stronie serwera.
  Dane polisy niedostępnej dla agenta nie są ujawniane.
- **RB-05:** Nieaktywna polisa lub data poza okresem ochrony nie powodują same
  w sobie automatycznego odrzucenia zgłoszenia. Ocena ochrony i odpowiedzialności
  należy do dalszego procesu obsługi szkody.
- **RB-06:** Numer zgłoszenia jest unikalny, nadawany przez system rejestracji
  szkód i nieedytowalny przez agenta. Jego format nie jest narzucony przez formularz.
- **RB-07:** Zgłoszenie otrzymuje początkowy status biznesowy „Przyjęte”. Nazwa
  podlega potwierdzeniu z właścicielem procesu. Nie jest to status zadania w portalu Minion Desk.
- **RB-08:** Trwały zapis obejmuje dane formularza oraz identyfikator agenta,
  powiązanie z polisą, identyfikator operacji, numer zgłoszenia, czas przyjęcia
  nadany przez serwer i status początkowy.
- **RB-09:** Ponowienie tej samej operacji rejestracji nie może utworzyć kolejnej
  sprawy. To wymaganie dotyczy powtórnego kliknięcia, ponowienia po błędzie
  komunikacji i ponownego dostarczenia żądania.
- **RB-10:** Reguły pól kontaktowych, obsługa polis i status początkowy są
  proponowaną podstawą rozwiązania. Decyzje do zatwierdzenia zebrano w sekcji 6.

## 3. ACC — kryteria akceptacji

- **ACC-01 — Uwierzytelnienie i uprawnienia:** Formularz jest dostępny dla
  zalogowanego agenta z uprawnieniem do zgłaszania szkód. Brak uprawnienia blokuje
  wyświetlenie chronionych danych i rejestrację, także przy bezpośrednim wywołaniu API.
- **ACC-02 — Prezentacja pól:** Formularz udostępnia wszystkie pola z sekcji 2,
  w dwóch wskazanych sekcjach, z etykietami i podpowiedziami w języku polskim.
  Przykłady nie są zapisywane jako wartości.
- **ACC-03 — Obowiązkowość i kontakt:** Pola obowiązkowe mają czytelne oznaczenie.
  Przy e-mailu i telefonie widoczna jest informacja „Podaj co najmniej jeden
  sposób kontaktu”. Sam poprawny e-mail albo sam poprawny telefon wystarcza.
- **ACC-04 — Walidacja dwustronna:** Interfejs i serwer sprawdzają kompletność,
  formaty, limity oraz reguły z sekcji 2. Ominięcie walidacji przeglądarkowej nie
  pozwala zarejestrować niepoprawnego zgłoszenia.
- **ACC-05 — Powiązanie z polisą:** System potwierdza istnienie polisy oraz prawo
  agenta do zgłaszania szkody w jej kontekście. Brak możliwości powiązania daje
  komunikat umożliwiający korektę lub kontakt z obsługą, bez ujawniania danych
  niedostępnej polisy. Awaria usługi polisowej jest prezentowana jako problem
  techniczny, a nie jako informacja o nieistnieniu polisy.
- **ACC-06 — Data zdarzenia:** Dzisiejsza i wcześniejsza data biznesowa są
  akceptowane, a przyszła data jest odrzucana. Wynik nie zależy od błędnego
  ustawienia zegara urządzenia. Sama nieaktywność polisy lub data poza okresem
  ochrony nie zastępują dalszej oceny szkody i nie blokują rejestracji.
- **ACC-07 — Opis i licznik:** Przy opisie widoczny jest aktualizowany licznik
  „liczba znaków / 2000” i informacja o minimum 20 znaków. System nie przyjmuje
  pustego opisu, samych białych znaków ani treści poza ustalonymi limitami.
- **ACC-08 — Prezentacja błędów:** Przy błędach system wyświetla podsumowanie
  oraz komunikaty przy odpowiednich polach, wskazujące sposób poprawy.
  Pozostałe wartości pozostają w otwartej karcie. Fokus trafia do podsumowania,
  z którego można przejść do błędnego pola.
- **ACC-09 — Główna akcja:** Gotowy formularz udostępnia przycisk **„Zgłoś szkodę”**.
  Po uruchomieniu wysyłania widoczny jest stan „Wysyłanie zgłoszenia…”, a ponowne
  wysyłanie, zmiana danych i czyszczenie są zablokowane do rozstrzygnięcia operacji.
- **ACC-10 — Trwała rejestracja:** Sukces pojawia się wyłącznie po potwierdzeniu
  trwałego zapisu przez system rejestracji szkód. Zgłoszenie i jego metadane
  stanowią spójną całość; nie może istnieć częściowo zapisana sprawa prezentowana
  użytkownikowi jako poprawnie przyjęta. Odświeżenie strony ani restart usługi
  nie powodują utraty już przyjętego zgłoszenia.
- **ACC-11 — Potwierdzenie:** Po sukcesie system pokazuje komunikat
  „Zgłoszenie szkody zostało przyjęte. Numer zgłoszenia: {numer}”, datę i czas
  przyjęcia, status „Przyjęte” oraz podsumowanie danych. Fokus trafia do
  potwierdzenia. Numer i czas pochodzą z systemu rejestracji szkód.
- **ACC-12 — Dalsza obsługa:** Zarejestrowana sprawa jest dostępna uprawnionym
  użytkownikom dalszego procesu obsługi pod nadanym numerem. Numer pokazany
  w potwierdzeniu pozwala odszukać tę samą, trwale zapisaną sprawę.
- **ACC-13 — Brak duplikatów technicznych:** Dla tego samego identyfikatora
  operacji i tej samej treści ponowne żądanie zwraca wynik dotyczący istniejącego
  zgłoszenia. Ten sam identyfikator z inną treścią jest odrzucany jako konflikt.
  Wielokrotne kliknięcie lub ponowienie transmisji nie tworzą kolejnego numeru.
- **ACC-14 — Niepewny wynik:** Jeżeli odpowiedź nie dotrze po wysłaniu żądania,
  system informuje, że status rejestracji jest sprawdzany. Sprawdza wynik według
  identyfikatora operacji lub ponawia żądanie z tym samym identyfikatorem.
  Nie ogłasza sukcesu ani definitywnego braku zapisu bez potwierdzenia z serwera.
  Jeśli statusu nie można ustalić, pokazuje referencję operacji i sposób kontaktu
  z obsługą; nie uruchamia automatycznie nowej rejestracji.
- **ACC-15 — Błąd techniczny bez zapisu:** Przy potwierdzonym braku rejestracji
  system pokazuje komunikat o problemie oraz możliwość ponowienia. Dane pozostają
  w otwartej, aktywnej sesji formularza. Ponowienie bez zmiany danych korzysta
  z tej samej operacji, a poprawienie danych po definitywnym odrzuceniu rozpoczyna
  nową operację.
- **ACC-16 — Odrzucenie biznesowe:** Odrzucenie przez system rejestracji szkód
  jest prezentowane z czytelną przyczyną i dalszym działaniem. Błędy dotyczące
  pól są powiązane z tymi polami. System nie pokazuje numeru przyjętej sprawy
  ani komunikatu sukcesu, jeśli rejestracja została odrzucona.
- **ACC-17 — Widok po sukcesie:** Po przyjęciu formularz przechodzi do widoku
  potwierdzenia bez możliwości ponownego wysłania tych samych pól. Akcja
  „Nowe zgłoszenie” otwiera pusty formularz i rozpoczyna odrębną operację.
  Zmiana już zapisanej sprawy wymaga osobnego procesu, poza tą historyjką.
- **ACC-18 — Wyczyszczenie przed wysłaniem:** „Wyczyść formularz” przy
  wprowadzonych danych wymaga potwierdzenia. Anulowanie zachowuje wartości,
  a potwierdzenie czyści pola, błędy i licznik. Pusty formularz można wyczyścić
  bez dodatkowego pytania. Operacja ta nie usuwa zapisanych zgłoszeń.
- **ACC-19 — Opuszczenie formularza:** Przy próbie opuszczenia niewysłanego,
  zmienionego formularza przez nawigację portalu system ostrzega o utracie danych
  i pozwala pozostać. Trwałe przechowywanie kopii roboczej nie jest wymagane.
- **ACC-20 — Sesja i utrata uprawnień:** Przy wygaśnięciu sesji lub utracie
  uprawnień serwer nie akceptuje nowego zgłoszenia. System prowadzi użytkownika
  do ponownego uwierzytelnienia lub pokazuje brak uprawnień. Po ponownym
  zalogowaniu nie wysyła automatycznie danych; jeśli wcześniejsza operacja mogła
  zostać przyjęta, najpierw ustala jej wynik zgodnie z ACC-14.
- **ACC-21 — Dostęp do danych i poufność:** Transmisja odbywa się szyfrowanym
  połączeniem. Serwer kontroluje uprawnienia również do podsumowania i statusu
  konkretnej operacji. Dane klienta nie są umieszczane w adresach URL, publicznych
  logach, narzędziach analitycznych ani trwałej pamięci przeglądarki.
  Wylogowanie usuwa chronione dane z widoku formularza.
- **ACC-22 — Audyt:** System rejestruje identyfikator agenta, czas, identyfikator
  operacji, wynik oraz numer zgłoszenia, jeśli został nadany. Rejestr umożliwia
  powiązanie ponowień bez kopiowania pełnego opisu szkody i danych kontaktowych
  do logów technicznych. Retencja i dostęp wynikają z zatwierdzonych zasad organizacji.
- **ACC-23 — Informacja o przetwarzaniu danych:** Formularz udostępnia treść
  informacji o przetwarzaniu danych zatwierdzoną przez organizację. Zgłoszenie
  nie wymaga udzielenia zgody marketingowej. Treść informacji i zasady jej
  prezentacji są dostarczane przed odbiorem rozwiązania.
- **ACC-24 — Dostępność:** Wszystkie pola i akcje można obsłużyć klawiaturą.
  Etykiety są powiązane z polami, fokus jest widoczny, komunikaty dynamiczne
  są dostępne dla czytników ekranu, a kolor nie jest jedynym oznaczeniem błędu.
- **ACC-25 — Różne rozmiary ekranu:** W widokach o szerokości 390 px i 1280 px
  formularz pozwala wprowadzić dane oraz wykonać wszystkie akcje bez poziomego
  przewijania. Podpowiedzi, błędy i potwierdzenie pozostają czytelne także po
  powiększeniu treści do 200%.
- **ACC-26 — Niedostępny formularz:** Gdy nie można wczytać niezbędnych danych
  lub elementów formularza, system blokuje rejestrację, wyświetla komunikat
  „Nie udało się wczytać formularza. Spróbuj ponownie” i udostępnia ponowienie.
  Nie udaje, że zgłoszenie zostało przyjęte.

## 4. Przypadki użycia — use cases

### UC-01 — Rejestracja poprawnego zgłoszenia

**Aktor główny:** Agent Ubezpieczeniowy.  
**Systemy współpracujące:** Mechanizm tożsamości portalu, system polisowy,
system rejestracji szkód.  
**Cel:** Zarejestrować zgłoszenie i otrzymać numer umożliwiający jego dalszą obsługę.  
**Warunki wstępne:** Agent jest zalogowany i uprawniony; formularz jest dostępny.  
**Wyzwalacz:** Agent rozpoczyna zgłoszenie szkody w imieniu klienta.

**Przebieg podstawowy:**

1. Agent otwiera formularz zgłoszenia szkody.
2. System prezentuje pola, podpowiedzi i informacje o przetwarzaniu danych.
3. Agent podaje numer polisy oraz imię i nazwisko klienta.
4. Agent podaje co najmniej jeden poprawny kanał kontaktu.
5. Agent wybiera rodzaj szkody, datę zdarzenia i opisuje zdarzenie.
6. Agent wybiera „Zgłoś szkodę”.
7. System sprawdza poprawność danych w interfejsie i rozpoczyna operację rejestracji.
8. Serwer ponownie weryfikuje dane, sesję, uprawnienia i powiązanie z polisą.
9. System rejestracji szkód trwale zapisuje sprawę, nadaje numer i status początkowy
   oraz zapewnia dostęp do niej w dalszym procesie obsługi.
10. Portal wyświetla potwierdzenie z numerem, czasem przyjęcia i podsumowaniem.

**Warunki końcowe:** Istnieje jedno trwale zapisane zgłoszenie powiązane z agentem,
polisą i operacją. Użytkownik może rozpocząć nowe zgłoszenie.  
**Powiązane ACC:** ACC-01–ACC-07, ACC-09–ACC-13, ACC-17, ACC-21–ACC-25.

### UC-02 — Poprawienie błędów danych

**Aktor:** Agent Ubezpieczeniowy.  
**Cel:** Poprawić niekompletne lub niepoprawne dane przed rejestracją.  
**Warunki wstępne:** Formularz jest otwarty w aktywnej sesji.  
**Wyzwalacz:** Agent wybiera „Zgłoś szkodę” z niepoprawnymi danymi.

**Przebieg podstawowy:**

1. Agent próbuje wysłać niepoprawny formularz.
2. System wykrywa błędy, pokazuje podsumowanie i oznacza właściwe pola.
3. System zachowuje wpisane wartości i przenosi fokus do podsumowania błędów.
4. Agent poprawia wskazane dane.
5. Agent ponownie wybiera „Zgłoś szkodę”.
6. Po poprawnej walidacji proces jest kontynuowany od sprawdzenia serwerowego w UC-01.

**Warianty:**

- **UC-02a:** Brak pola obowiązkowego, same białe znaki w polu wymaganym lub
  niewybrany rodzaj szkody.
- **UC-02b:** Brak obu kanałów kontaktu albo niepoprawna wartość podanego e-maila
  lub telefonu, również wtedy, gdy drugi kanał jest poprawny.
- **UC-02c:** Niepoprawna lub przyszła data zdarzenia.
- **UC-02d:** Opis lub inne pole przekracza dozwolone limity.
- **UC-02e:** Serwer odrzuca dane mimo walidacji w interfejsie; komunikaty
  serwera są prezentowane przy polach, a błędne zgłoszenie nie jest rejestrowane.

**Warunki końcowe:** Niepoprawne dane nie zostały zapisane jako przyjęte zgłoszenie.
Po korekcie możliwe jest przejście do UC-01.  
**Powiązane ACC:** ACC-03–ACC-08, ACC-16, ACC-24.

### UC-03 — Brak możliwości powiązania z polisą

**Aktor:** Agent Ubezpieczeniowy.  
**Cel:** Wyjaśnić problem z polisą i poprawić dane albo przekazać sprawę do obsługi.  
**Warunki wstępne:** Agent podał numer polisy.  
**Wyzwalacz:** System polisowy nie pozwala potwierdzić istnienia lub dostępności polisy.

**Przebieg podstawowy:**

1. Serwer sprawdza numer polisy i dostęp agenta.
2. System nie może powiązać zgłoszenia z polisą.
3. Portal wyświetla komunikat „Nie można powiązać zgłoszenia z podaną polisą.
   Sprawdź numer lub skontaktuj się z obsługą” bez ujawnienia niedostępnych danych.
4. Agent koryguje numer i ponawia próbę albo korzysta z uzgodnionego kanału obsługi.

**Wariant techniczny:** Jeśli system polisowy jest niedostępny, użytkownik
otrzymuje komunikat o czasowej niedostępności i możliwość ponowienia,
zamiast informacji o nieprawidłowej polisie.

**Warunki końcowe:** Bez wymaganego powiązania nie ma przyjętego zgłoszenia
w tej ścieżce. Sam fakt zakończenia ochrony nie jest powodem odrzucenia.  
**Powiązane ACC:** ACC-05–ACC-06, ACC-15–ACC-16, ACC-21.

### UC-04 — Błąd techniczny z potwierdzonym brakiem zapisu

**Aktor:** Agent Ubezpieczeniowy.  
**Cel:** Ponowić rejestrację bez ponownego wprowadzania danych.  
**Warunki wstępne:** Agent wysłał poprawny formularz; system potwierdził,
że operacja nie utworzyła sprawy.  
**Wyzwalacz:** Awaria uniemożliwia rejestrację.

**Przebieg podstawowy:**

1. System nie może trwale zapisać zgłoszenia i potwierdza brak jego utworzenia.
2. Portal pokazuje komunikat o problemie i możliwość ponowienia.
3. Dane pozostają w otwartej karcie przy aktywnej sesji.
4. Agent ponawia rejestrację bez zmiany danych.
5. System używa identyfikatora tej samej operacji.
6. Po usunięciu problemu proces kończy się zgodnie z UC-01.

**Warunki końcowe:** Powstało najwyżej jedno zgłoszenie. Jeśli błąd nadal
występuje, użytkownik otrzymuje aktualny komunikat bez fałszywego potwierdzenia.  
**Powiązane ACC:** ACC-09–ACC-10, ACC-13, ACC-15.

### UC-05 — Utrata odpowiedzi po wysłaniu i ochrona przed duplikatem

**Aktor:** Agent Ubezpieczeniowy.  
**Cel:** Ustalić rzeczywisty wynik operacji bez utworzenia drugiej sprawy.  
**Warunki wstępne:** Żądanie zostało wysłane z identyfikatorem operacji,
a jego wynik nie jest znany portalowi.  
**Wyzwalacz:** Przekroczenie czasu oczekiwania, zerwanie połączenia lub utrata odpowiedzi.

**Przebieg podstawowy:**

1. Portal nie otrzymuje rozstrzygającej odpowiedzi na rejestrację.
2. System pokazuje informację „Sprawdzamy status zgłoszenia”.
3. Ponowne wysyłanie jako nowa operacja pozostaje zablokowane.
4. System ustala wynik według identyfikatora operacji lub ponawia to samo żądanie
   z tym samym identyfikatorem.
5. Jeśli sprawa została zapisana, system zwraca jej pierwotny numer.
6. Portal pokazuje potwierdzenie z UC-01 bez rejestrowania duplikatu.

**Warianty:**

- Potwierdzono brak zapisu i możliwość ponowienia: przejście do UC-04.
- Nadal nie można ustalić wyniku: portal pokazuje referencję operacji i kanał
  kontaktu z obsługą. Nie wysyła automatycznie żądania z nowym identyfikatorem.
- Ta sama operacja została dostarczona wielokrotnie: system zwraca ten sam wynik.
- Do tego samego identyfikatora dołączono inną treść: system zgłasza konflikt;
  nie zastępuje danych istniejącego zgłoszenia.

**Warunki końcowe:** Operacja nie tworzy duplikatów. Wynik jest potwierdzony
albo jawnie pozostaje nieustalony.  
**Powiązane ACC:** ACC-10–ACC-15, ACC-22.

### UC-06 — Wyczyszczenie lub opuszczenie niewysłanego formularza

**Aktor:** Agent Ubezpieczeniowy.  
**Cel:** Świadomie zrezygnować z przygotowywanego zgłoszenia.  
**Warunki wstępne:** Formularz zawiera niezapisane zmiany; nie trwa rejestracja.  
**Wyzwalacz:** „Wyczyść formularz” lub próba wyjścia przez nawigację portalu.

**Przebieg podstawowy:**

1. Agent wybiera wyczyszczenie albo wyjście.
2. System ostrzega o utracie wprowadzonych danych.
3. Agent potwierdza rezygnację.
4. System czyści formularz i błędy albo przechodzi do wybranego obszaru portalu.

**Wariant:** Agent anuluje rezygnację; system pozostawia wszystkie wpisane dane.

**Warunki końcowe:** Nie jest tworzone zgłoszenie. Już zarejestrowane sprawy
nie są usuwane przez wyczyszczenie formularza.  
**Powiązane ACC:** ACC-09, ACC-18–ACC-19.

### UC-07 — Wygaśnięcie sesji lub utrata uprawnienia

**Aktor:** Agent Ubezpieczeniowy.  
**Cel:** Kontynuować obsługę w prawidłowej sesji bez nieuprawnionego zapisu.  
**Warunki wstępne:** Agent otworzył formularz w prawidłowej sesji.  
**Wyzwalacz:** Sesja wygasa lub uprawnienie zostaje odebrane przed przyjęciem nowego żądania.

**Przebieg podstawowy:**

1. Agent próbuje zarejestrować zgłoszenie.
2. Serwer stwierdza brak aktualnej sesji lub uprawnienia i odrzuca nowe żądanie.
3. Portal kieruje do ponownego logowania albo pokazuje brak dostępu.
4. Po przywróceniu dostępu użytkownik świadomie ponawia czynność.
5. Jeśli wcześniej istniała operacja o niepewnym wyniku, system najpierw
   wyjaśnia jej status zgodnie z UC-05.

**Warunki końcowe:** Nie doszło do nieuprawnionej rejestracji ani automatycznego
ponownego wysłania danych po zalogowaniu. Zachowanie niezapisanej treści podczas
ponownego logowania określa zatwierdzona polityka sesji.  
**Powiązane ACC:** ACC-01, ACC-14, ACC-20–ACC-22.

### UC-08 — Niedostępność formularza przed rozpoczęciem pracy

**Aktor:** Agent Ubezpieczeniowy.  
**Cel:** Rozpoznać niedostępność i ponowić próbę otwarcia.  
**Warunki wstępne:** Agent jest zalogowany i otwiera obszar zgłoszeń szkód.  
**Wyzwalacz:** Nie można wczytać wymaganych elementów formularza.

**Przebieg podstawowy:**

1. System rozpoczyna przygotowanie formularza.
2. Wczytanie niezbędnych danych albo elementów kończy się błędem.
3. System blokuje rejestrację, pokazuje komunikat o niedostępności i akcję ponowienia.
4. Agent ponawia próbę.
5. Po przywróceniu dostępności może rozpocząć UC-01.

**Warunki końcowe:** Nie dochodzi do pozornej rejestracji ani wyświetlenia
potwierdzenia przy niegotowym formularzu.  
**Powiązane ACC:** ACC-26.

## 5. Warunki odbioru

- Potwierdzony jest przepływ od formularza do rzeczywistego systemu rejestracji
  szkód, a przyjęte zgłoszenie można odczytać po numerze po odświeżeniu i restarcie usługi.
- Spełnione są kryteria ACC-01–ACC-26 i przetestowane wszystkie przypadki użycia.
- Testy obejmują wartości graniczne pól, oba warianty kontaktu, walidację serwerową,
  uprawnienia, awarie zależności oraz utratę odpowiedzi po faktycznym zapisie.
- Wykazano brak duplikatów przy równoczesnych i ponawianych żądaniach tej samej operacji.
- Zweryfikowano prezentację mobilną, obsługę klawiaturą i komunikaty czytnika ekranu.
- Zatwierdzono decyzje z sekcji 6 oraz treści komunikatów i informacji o przetwarzaniu danych.

## 6. Założenia i decyzje do zatwierdzenia

Poniższe punkty wymagają uzgodnienia z właścicielem procesu oraz zespołami
odpowiedzialnymi za integracje i bezpieczeństwo. Nie są opisem potwierdzonych
możliwości obecnej implementacji.

| ID | Założenie lub decyzja | Co należy potwierdzić |
| --- | --- | --- |
| D-01 | Zgłoszenie dotyczy istniejącej polisy dostępnej dla agenta. | Zakres uprawnień, źródło danych polis i osobna ścieżka dla nieustalonego numeru. |
| D-02 | Wystarcza jeden poprawny kanał kontaktu. | Wymagalność e-maila i telefonu, dopuszczane kraje i formaty numerów. |
| D-03 | Datę biznesową wyznacza system w strefie Europe/Warsaw. | Docelową strefę i zachowanie na granicy dnia. |
| D-04 | Słownik zawiera cztery wskazane rodzaje szkód; status początkowy to „Przyjęte”. | Słowniki systemu rejestracji i potrzebę pól zależnych od produktu. |
| D-05 | Rejestracja ma jedno źródło prawdy i nie tworzy duplikatów technicznych. | Kontrakt API rejestracji i sprawdzania wyniku, identyfikator operacji, okres ochrony przed ponowieniem oraz limity czasu i politykę ponowień. |
| D-06 | Podczas błędu dane pozostają w otwartej, aktywnej sesji. | Politykę sesji, sposób obsługi ponownego logowania i okresy przechowywania danych; brak domyślnej kopii roboczej. |
| D-07 | Informację o przetwarzaniu danych i audyt określa organizacja. | Zatwierdzone treści, uprawnienia, retencję i dostęp do audytu. |
| D-08 | Nierozstrzygnięta operacja jest wyjaśniana przez obsługę. | Dostępny użytkownikowi kanał kontaktu i procedurę wyszukania operacji po referencji. |

Specyfikacja definiuje wymagania do implementacji i odbioru produkcyjnego formularza.
Jej aktualizacja nie stanowi potwierdzenia, że obecny kod już realizuje opisane funkcje.
