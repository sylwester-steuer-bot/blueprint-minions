# Regresja wizualna formularza

Obraz `blueprint-minion:visual` zawiera Node.js 24, Playwright 1.65.2, Chromium oraz wzorce PNG. Zależności i przeglądarka są instalowane wyłącznie przy budowaniu obrazu. Budowanie korzysta z kontekstu `agent/visual/`, bez katalogów z prywatną konfiguracją agenta.

## Uruchomienie

Z głównego katalogu repozytorium:

```powershell
npm run sandbox:build
npm run test:visual
```

Sprawdzane są: pełny widok komputerowy 1440 × 1100, mobilny 390 × 844, brak poziomego przewijania, walidacja wymaganych pól, lokalny komunikat sukcesu oraz brak wysyłania szkody na serwer. Testy są wykonywane bez sieci, sekretów i uprawnień administratora, na kopii źródeł. Testy lokalne montują wyłącznie `formularz/public/`; prywatny `agent/.env` nie trafia do kontenera.

## Dozwolona różnica US-01

US-01 pozwala zmienić tylko „Zgłoś szkodęę” na „Zgłoś szkodę”. Przed zrobieniem zrzutu test sprawdza, że przycisk ma jedną z tych dwóch etykiet, a następnie **wyłącznie w DOM testowej przeglądarki** ustawia jej kanoniczną wersję „Zgłoś szkodę”. Cała strona jest porównywana piksel po pikselu, bez maskowania przycisku lub innych obszarów. Dzięki temu dozwolona korekta tekstu nie jest regresją, a zmiany układu, stylu i innych tekstów są wykrywane.

Obecność rzeczywistej poprawki w źródłowym pliku JSON sprawdza osobno deterministyczna polityka agenta. Normalizacja zrzutu nie zastępuje tej kontroli i nie modyfikuje plików aplikacji. Inna etykieta jest odrzucana. Inne zamierzone zmiany wyglądu wymagają osobnego przeglądu wzorców.

Wzorce utworzono z obecnego formularza i obejrzano w obu rozmiarach. Kontrolnie sprawdzono, że poprawka etykiety przechodzi, a niepożądana zmiana koloru formularza oraz nieprawidłowa etykieta kończą się błędem.

## Aktualizacja wzorców

Tylko po świadomym przeglądzie zamierzonej zmiany wyglądu:

```powershell
npm run test:visual:update
# Obejrzyj zmienione PNG w agent/visual/baselines/.
npm run sandbox:build
npm run test:visual
```

Agent oraz CI nigdy nie aktualizują wzorców. Brak pliku wzorca kończy sprawdzenie błędem. Po zmianie narzędzi, konfiguracji lub PNG trzeba ponownie zbudować obraz. Zapisz te pliki w Git razem ze zmianą kodu.

Wyniki i różnice lokalnych prób są w `.local/visual-reports/` (poza Git). Workflow `.github/workflows/verify.yml` wykonuje testy po push/PR i zachowuje różnice jako artefakt przy błędzie; zacznie działać po zapisaniu go na GitHub.

## Integracja agenta

`agent/config.json` uruchamia `node /opt/visual/check.mjs`. Test i wzorce są częścią zaufanego obrazu, więc sprawdzenie działa również dla klonu, który nie zawiera jeszcze nowych plików testowych. Źródła aplikacji pochodzą z danego klonu. Kontrolny serwer istnieje wyłącznie wewnątrz kontenera, niezależnie od domeny wdrożenia.

W `agent/.env` ustaw `MINION_SANDBOX_IMAGE=blueprint-minion:visual`, zbuduj obraz i uruchom aplikację ponownie. Standardowe `npm test` nie wymaga Dockera ani przeglądarki. Kontenery agenta mają limity 1 GiB pamięci, 1 CPU, 256 PID i 512 MiB katalogu tymczasowego.
