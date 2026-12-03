# Kontekst projektu dla asystenta

Przed kontynuacją przeczytaj `docs/KONTYNUACJA.md` i `docs/ARCHITEKTURA.md`.
Instrukcja uruchomienia Miniona znajduje się w `agent/README.md`, a blueprint w
`agent/SKILL.md` (lokalny blueprint zgodny z aktualną implementacją).

## Aktualne ustalenia użytkownika

- Wdrożenie Cloudflare ukończone: cała aplikacja i agent pod https://minion.e-steuer.cloud (portal /tasks, formularz /formularz/, reset /demo/reset). Stan /api/minion/status: runtime=cloudflare, ready=true. Lokalne npm start nadal używa Node/Docker i lokalnego D1. Instrukcja docs/CLOUDFLARE.md; nie zastępuj lokalnej konfiguracji plikiem chmurowym. Pierwotna kontrola publikacji nie wywoływała LLM ani PR. Po poprawce redirect potwierdzono rzeczywistą decyzję Gemini w chmurze, bez zapisu plików i PR.

- Użytkownik wyraźnie zlecił publikację całej aplikacji na Cloudflare pod minion.e-steuer.cloud, z zachowaniem dotychczasowego npm start. Starszy zakaz wdrażania został odwołany tym zleceniem. Osobna konfiguracja wrangler.cloud.jsonc, polecenie cloud:deploy, instrukcja docs/CLOUDFLARE.md. Zachowuj istniejące dane i lokalny adapter. Przełączaj domenę dopiero po weryfikacji wariantu chmurowego.

- NAJNOWSZA DECYZJA: aplikacja bez logowania, MINION_AUTH_MODE=public. Wspólne konto i obowiązkowy Access zostały zastąpione dostępem publicznym, także do AI i resetu. Nie włączaj account:setup ani logowania bez nowego zlecenia. Starsze zapisy o koncie poniżej są historyczne. Klucze backendu pozostają sekretami, a POST/PUT wymagają Origin aplikacji.

- Naprawa nie wymaga pliku: pageContext opisuje formularz/miejsce, a agent wyszukuje tekst w config.sourceRoot i dobiera wystąpienia na podstawie zgłoszenia oraz powiązań HTML/i18n. Zakres nadal formularz/public/. Stare location opcjonalne dla API; niejednoznaczność wymaga doprecyzowania, bez PR. Szczegóły: agent/src/discovery.js i dokumentacja przekazania.

- Użytkownik wybrał jedno wspólne konto zamiast obowiązkowego Cloudflare Access. Tryb shared-account, konfiguracja npm run account:setup, prywatne dane w ignorowanym .local/shared-account.txt. Nigdy nie drukuj hasła/sekretu sesji ani nie dodawaj ich do Git. Cała docelowa aplikacja ma być na minion.e-steuer.cloud; wcześniejsze domeny opisują starsze wdrożenia. Przygotowanie Cloudflare zostało zlecone, ale obecna zmiana dotyczy konta, bez publikacji. Głównego serwera nie uruchamiano/restartowano w tej zmianie; wykryto proces uruchomiony przez użytkownika, który wczyta konfigurację konta przy kolejnym restarcie.

- Reset z przeglądarki: menu „Reset demonstracji”, /demo/reset. Wymaga potwierdzenia, tworzy kopię JSON w D1, blokuje aktywnego agenta i dotyczy całej instancji. Przywraca widoczną literówkę przez demo_state bez zmian Git; nie wykonuj rzeczywistego resetu danych użytkownika podczas testów. Szczegóły w README.

- Klucz operatora jest używany po stronie serwera. Lokalnie `MINION_AUTH_MODE=local`, bez wpisywania klucza w formularzu; pod Cloudflare przygotowano `cloudflare-access` (podpis JWT + issuer/AUD/ważność). Nigdy nie wystawiaj endpointu zwracającego ten klucz ani nie umieszczaj go w HTML. Nie wykonano wdrożenia ani konfiguracji konta Access.

- Regresja wizualna US-01 jest skonfigurowana: `npm run sandbox:build`, `npm run test:visual`, obraz `blueprint-minion:visual`. Wzorców nie aktualizuje agent; procedura w `agent/visual/README.md`. Starsze wzmianki o braku tej kontroli są historyczne.

- Model wybierany po kluczu (`OPENAI_API_KEY` / `GEMINI_API_KEY`) przy `LLM_PROVIDER=auto`. Przy obu kluczach wymagane jawne `openai` lub `gemini`. Bez automatycznego przełączania dostawcy po błędzie.

- `npm start` uruchamia obecnie również proces agenta i lokalny most do D1. Gotowość: `/agent`; konfiguracja: `npm run agent:setup` i prywatny `agent/.env`. Publikacja PR domyślnie wyłączona. Wcześniejsze wzmianki o braku podłączenia dotyczą poprzedniego etapu.

- Dostępny reset scenariusza pokazowego: `npm run demo:reset` po zatrzymaniu serwera. Wykonuje kopię i przywraca lokalne US-01 oraz literówkę; nie resetuje repozytorium ani GitHub. Nie uruchamiaj go w ramach zwykłych kontroli bez potrzeby.
- Zgłoszenie ma trwałe pole `pullRequestUrl`; agent zapisuje adres po publikacji PR. Gałęzie mają losowy UUID.

- Agent oraz integracja „Napraw z AI” są przygotowane lokalnie. Użytkownik
  polecił, aby na razie nie wdrażać agenta na Cloudflare. Nie wykonuj wdrożenia
  tych zmian bez późniejszego wyraźnego zlecenia użytkownika.
- Formularz demonstracyjny ma celową literówkę „Zgłoś szkodęę”. Nie poprawiaj jej
  przy konfiguracji środowiska lub pisaniu dokumentacji. Jej poprawa to osobne
  zadanie US-01 / `agent1`.
- Repozytorium: `sylwester-steuer-bot/blueprint-minions`, gałąź `main`.
- Formularz: `https://minion.e-steuer.cloud/`.
- Portal: `https://tasks.e-steuer.cloud/tasks`. Dawny plan użycia
  `minion.e-steuer.eu` został zastąpiony tą domeną.
- Sekrety i lokalne dane nie trafiają do Git. Korzystaj z `agent/.env.example`.

Ograniczenia dotyczące dwóch prób, osobnej gałęzi i braku merge opisują
**Miniona jako część produktu**. Nie zastępują bieżących poleceń użytkownika
dotyczących rozwijania tego repozytorium.

Po istotnych zmianach aktualizuj dokumentację przekazania. Nie zakładaj, że
nowy czat ma dostęp do poprzedniej rozmowy lub plików lokalnych innego komputera.
