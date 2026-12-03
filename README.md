# Blueprint Minions

Materiały i aplikacje do ćwiczeń z wykorzystania AI w SDLC.

## Dokumentacja i kontynuacja pracy

- [Dokumentacja techniczna i architektura](docs/ARCHITEKTURA.md).
- [Przekazanie kontekstu i uruchomienie na innym komputerze](docs/KONTYNUACJA.md).
- [Blueprint procesu](agent/SKILL.ms) i [instrukcja lokalnego agenta](agent/README.md).

Pliki zawierają podsumowanie ustaleń projektu. Historia samego czatu i sekrety
nie są przenoszone przez Git.

## Elementy systemu

- `formularz/` — demonstracyjny portal agenta `polaris-claims`, przygotowany do US-01 z celową literówką w etykiecie przycisku zgłoszenia szkody. Instrukcje uruchomienia i wdrożenia znajdują się w [formularz/README.md](formularz/README.md).
- `youtrack/` — portal Minion Desk z formularzem tworzenia zgłoszeń, stronami `tasks/agentN` oraz API JSON/Markdown dla agenta. Zawiera US-01 jako `agent1`. Instrukcje w [youtrack/README.md](youtrack/README.md).
- `agent/` — lokalny Minion do napraw literówek: analiza OpenAI, weryfikacja w Dockerze i przygotowanie PR. Instrukcje oraz ograniczenia w [agent/README.md](agent/README.md). Integracja „Napraw z AI” jest przygotowana lokalnie, bez wdrożenia na Cloudflare.

Repozytorium: [sylwester-steuer-bot/blueprint-minions](https://github.com/sylwester-steuer-bot/blueprint-minions).

Formularz: https://minion.e-steuer.cloud.

Portal zgłoszeń: https://tasks.e-steuer.cloud/tasks.

Pierwsze zgłoszenie (US-01): https://tasks.e-steuer.cloud/tasks/agent1.
