CREATE TABLE tasks (
  number INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL,
  story TEXT NOT NULL,
  acceptance TEXT NOT NULL,
  service TEXT NOT NULL,
  priority TEXT NOT NULL CHECK (priority IN ('low', 'normal', 'high')),
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'in_progress', 'done')),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

INSERT INTO tasks (title, story, acceptance, service, priority) VALUES (
  'US-01: Poprawa etykiety w formularzu zgłoszenia szkody (UI)',
  'Jako Agent Ubezpieczeniowy, chcę mieć poprawnie sformułowaną etykietę przycisku w formularzu zgłoszenia szkody w portalu agenta, aby nie wprowadzać klientów w błąd i zachować spójność wizualną systemu.',
  '1. Zmiana dotyczy poprawy literówki w pliku tłumaczeń (i18n) lub szablonie HTML w frontendzie serwisu polaris-claims.
2. Modyfikacja nie wpływa na logikę walidacji, strukturę danych ani wywołania API backendowego.
3. Zmiana przechodzi automatyczne testy budowania i regresji wizualnej w potoku CI/CD.

Materiał do ćwiczenia:
- Katalog: formularz/.
- Plik tłumaczeń: formularz/public/locales/pl.json.
- Klucz: claim.submit.
- Aktualna etykieta: Zgłoś szkodęę.
- Oczekiwana etykieta: Zgłoś szkodę.
- Docelowa aplikacja: https://minion.e-steuer.cloud.
- Repozytorium: https://github.com/sylwester-steuer-bot/blueprint-minions.

Zakres to wyłącznie poprawa etykiety; aplikacja demonstracyjna nie ma backendu zgłoszeń szkód.',
  'polaris-claims',
  'normal'
);
