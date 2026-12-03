# Kontekst projektu dla asystenta

Przed kontynuacją przeczytaj `docs/KONTYNUACJA.md` i `docs/ARCHITEKTURA.md`.
Instrukcja uruchomienia Miniona znajduje się w `agent/README.md`, a blueprint w
`agent/SKILL.ms` (rozszerzenie `.ms` jest zgodne z prośbą użytkownika).

## Aktualne ustalenia użytkownika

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
