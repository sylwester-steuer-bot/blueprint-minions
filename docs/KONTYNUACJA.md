# Przekazanie projektu na drugi komputer

Aktualizacja: **3 grudnia 2026 r.** To techniczne podsumowanie ustaleń rozmowy,
a nie pełny zapis czatu. Ma umożliwić kontynuację bez dostępu do poprzedniego wątku.
Szczegóły: [ARCHITEKTURA.md](ARCHITEKTURA.md), [instrukcja agenta](../agent/README.md).

## 1. Co użytkownik chce zbudować

Projekt do pracy domowej o Minionach w SDLC: agent uruchamiany na żądanie z systemu
zgłoszeń ma poprawiać literówki w istniejącej aplikacji i przygotowywać PR do review.
Proces jest hybrydowy: D — deterministyczny, A — agentowy, H — człowiek.
Pełny blueprint użytkownika jest w `agent/SKILL.ms`; rozszerzenia nie zmieniamy na `.md`.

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
