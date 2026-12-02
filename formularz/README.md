# Polaris Claims — formularz demonstracyjny

Przykładowy portal agenta ubezpieczeniowego przygotowany do pracy domowej US-01.
Celowy błąd dotyczy wyłącznie etykiety przycisku zgłoszenia szkody.

Aplikacja opublikowana: https://minion.e-steuer.cloud.

## Uruchomienie lokalne

W katalogu `formularz`, z Node.js 22 lub nowszym:

```powershell
node scripts/serve.mjs
```

Otwórz http://127.0.0.1:4173. Aplikacja nie wymaga instalowania zależności.

```powershell
node --check public/app.js
node scripts/build.mjs
node scripts/serve.mjs --dist
```

Build sprawdza wymagane klucze tłumaczeń i kopiuje pliki z `public` do `dist`.

## Celowy błąd do US-01

- Serwis: `polaris-claims`.
- Plik: `public/locales/pl.json`.
- Klucz: `claim.submit`.
- Aktualna etykieta: **Zgłoś szkodęę**.
- Oczekiwana etykieta po realizacji US-01: **Zgłoś szkodę**.

Na tym etapie literówka jest zamierzona. Nie poprawiamy jej w przygotowaniu ćwiczenia.
Etykieta trafia do przycisku przez `data-i18n="claim.submit"`.
Przyszła zmiana nie wymaga modyfikacji obsługi formularza ani walidacji.

## Zachowanie formularza

Pola obowiązkowe: numer polisy, imię i nazwisko, e-mail, rodzaj szkody,
data zdarzenia oraz opis (20–2000 znaków, minimum liczone po usunięciu skrajnych spacji).
Data nie może być późniejsza niż bieżący dzień użytkownika. Telefon jest opcjonalny.
Przycisk „Wyczyść formularz” przywraca pusty formularz.

Po poprawnym wypełnieniu pojawia się komunikat demonstracyjny.
Brak backendu, wywołań API, analityki i przechowywania zgłoszeń.
Jedyny fetch pobiera statyczny słownik tłumaczeń. Używaj fikcyjnych danych.

## Cloudflare — ponowne wdrożenie

Przygotowano `wrangler.jsonc` dla Cloudflare Workers Static Assets oraz domeny
`minion.e-steuer.cloud`. Konfiguracja wyłącza adres `workers.dev` i adresy podglądu.
Wymagane: konto Cloudflare obsługujące aktywną strefę `e-steuer.cloud`, uprawnienia
do wdrożenia Workera i utworzenia Custom Domain oraz Node.js z npm/npx.

W katalogu `formularz`:

```powershell
npx wrangler login
npx wrangler deploy
```

Wrangler uruchamia build i publikuje `dist`. Przy pierwszym wdrożeniu tworzy
Custom Domain; jeśli pod tą nazwą istnieje już rekord DNS lub inna usługa,
należy najpierw sprawdzić konflikt. Nie wpisuj tokenów do repozytorium.
Aplikacja jest wdrożona na Cloudflare; kolejne wywołanie deploy aktualizuje istniejącego Workera.

W środowisku bez npm/npx można użyć `pnpm dlx wrangler@4.170.0 deploy`.

Dokumentacja: [Workers Static Assets](https://developers.cloudflare.com/workers/static-assets/)
oraz [Custom Domains](https://developers.cloudflare.com/workers/configuration/routing/custom-domains/).

## Weryfikacja i przyszłe CI/CD

Kontrola ręczna: widoczność celowej literówki, wymagane pola, niepoprawny e-mail,
data z przyszłości, zbyt krótki opis, poprawne zgłoszenie, reset i widok mobilny.
Sprawdź też obsługę klawiaturą i komunikat po wysłaniu.

Pipeline CI/CD oraz automatyczna regresja wizualna nie są jeszcze skonfigurowane.
Podczas realizacji US-01 należy dodać testy przeglądarkowe i zatwierdzone zrzuty
referencyjne dla widoków desktop/mobile w stałym środowisku testowym.
Zmiana etykiety powinna dać oczekiwaną różnicę w zrzucie, wymagającą przeglądu.
Sam udany build nie potwierdza regresji wizualnej.
