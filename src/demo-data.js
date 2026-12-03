const seed = Object.freeze({
  "title": "US-01: Poprawa etykiety w formularzu zgłoszenia szkody (UI)",
  "story": "Jako Agent Ubezpieczeniowy, chcę mieć poprawnie sformułowaną etykietę przycisku w formularzu zgłoszenia szkody w portalu agenta, aby nie wprowadzać klientów w błąd i zachować spójność wizualną systemu.",
  "acceptance": "1. Zmiana dotyczy poprawy literówki w pliku tłumaczeń (i18n) lub szablonie HTML w frontendzie serwisu polaris-claims.\r\n2. Modyfikacja nie wpływa na logikę walidacji, strukturę danych ani wywołania API backendowego.\r\n3. Zmiana przechodzi automatyczne testy budowania i regresji wizualnej w potoku CI/CD.\r\n\r\nMateriał do ćwiczenia:\r\n- Katalog: formularz/.\r\n- Plik tłumaczeń: formularz/public/locales/pl.json.\r\n- Klucz: claim.submit.\r\n- Aktualna etykieta: Zgłoś szkodęę.\r\n- Oczekiwana etykieta: Zgłoś szkodę.\r\n- Docelowa aplikacja: https://minion.e-steuer.cloud.\r\n- Repozytorium: https://github.com/sylwester-steuer-bot/blueprint-minions.\r\n\r\nZakres to wyłącznie poprawa etykiety; aplikacja demonstracyjna nie ma backendu zgłoszeń szkód.",
  "service": "polaris-claims",
  "priority": "normal"
});

export function initialDemoTask(origin) {
  const target = new URL('/formularz/', origin);
  return { ...seed, acceptance: seed.acceptance.replace(/Docelowa aplikacja: [^\r\n]+/, `Docelowa aplikacja: ${target.href}.`) };
}
