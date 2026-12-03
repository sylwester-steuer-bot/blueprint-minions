-- US-01 is exercised against the shared local application.
UPDATE tasks SET acceptance = replace(
  acceptance,
  'Docelowa aplikacja: https://minion.e-steuer.cloud.',
  'Docelowa aplikacja: http://127.0.0.1:3000/formularz/.'
) WHERE number = 1 AND service = 'polaris-claims' AND title LIKE 'US-01:%';
