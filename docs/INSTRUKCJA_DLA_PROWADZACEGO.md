# Blueprint Minions — instrukcja demonstracji

**Temat maila: Blueprint Minions — aplikacja i instrukcja sprawdzenia agenta AI**

Dzień dobry,

przesyłam aplikację demonstracyjną do automatycznej poprawy literówek przez agenta AI:
[https://minion.e-steuer.cloud](https://minion.e-steuer.cloud/).
Aplikacja działa na Cloudflare i nie wymaga logowania ani instalacji.

## Jak sprawdzić działanie

1. Otwórz [formularz zgłoszenia szkody](https://minion.e-steuer.cloud/formularz/).
   Przycisk wysyłania zawiera celową literówkę: **„Zgłoś szkodęę”**.
2. Przejdź do [zgłoszenia US-01](https://minion.e-steuer.cloud/tasks/agent1)
   i wybierz **„Napraw z AI”**.
3. Sprawdź opis miejsca oraz błędną i poprawną treść. Kliknij **„Uruchom naprawę”**.
   Nie trzeba wskazywać pliku — agent sam wyszukuje miejsce poprawki.
4. Wróć do zgłoszenia i odśwież je po zakończeniu pracy. Raport pokazuje model,
   zmienione pliki, wyniki kontroli i link do **Pull Request na GitHub**.
5. Otwórz PR i zakładkę **Files changed**. Zmiana powinna obejmować wyłącznie
   poprawę literówki. Akceptacja i scalenie kodu należą do człowieka.

Agent tworzy poprawkę na osobnej gałęzi. Nie wdraża jej automatycznie, dlatego
formularz opublikowany na stronie może nadal pokazywać pierwotną literówkę.

Gotowość można sprawdzić na stronie [Stan agenta](https://minion.e-steuer.cloud/agent).
Przy niepowodzeniu szczegóły znajdują się w raporcie zgłoszenia; agent ma maksymalnie dwie próby.

## Kolejny pokaz

[Reset demonstracji](https://minion.e-steuer.cloud/demo/reset) po potwierdzeniu
przywraca początkowe zgłoszenie i czyści raporty całej wspólnej instancji.
Zapisuje kopię danych, ale zachowuje gałęzie i PR-y na GitHub.
**Na potrzeby kolejnych pokazów proszę nie scalać demonstracyjnego PR do main.**

## Repozytorium i uruchomienie lokalne

[Repozytorium projektu](https://github.com/sylwester-steuer-bot/blueprint-minions)
· [Diagram blueprintu JPG](https://github.com/sylwester-steuer-bot/blueprint-minions/blob/main/agent/BLUEPRINT.jpg)

Po pobraniu repozytorium, z zainstalowanymi Git i Node.js 24:

```powershell
npm ci
npm start
```

Adres lokalny: [http://127.0.0.1:3000](http://127.0.0.1:3000/).
Do lokalnych napraw AI potrzebne są dodatkowo Docker Desktop z silnikiem Linux,
prywatna konfiguracja agent/.env i obraz przygotowany przez npm run sandbox:build.
Szczegóły: [instrukcja aplikacji](https://github.com/sylwester-steuer-bot/blueprint-minions/blob/main/README.md)
oraz [instrukcja agenta](https://github.com/sylwester-steuer-bot/blueprint-minions/blob/main/agent/README.md).
