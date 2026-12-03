const form = document.querySelector('#claim-form');
const submitButton = document.querySelector('#submit-claim');
const status = document.querySelector('#form-status');
const description = document.querySelector('#description');
const counter = document.querySelector('#description-count');
const incidentDate = document.querySelector('#incident-date');
let messages;

function updateDateLimit() {
  const today = new Date();
  incidentDate.max = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
}

function clearStatus() {
  status.hidden = true;
  status.textContent = '';
}

function validateDescription() {
  description.setCustomValidity(description.value.trim().length < 20
    ? 'Opisz zdarzenie, używając co najmniej 20 znaków (bez spacji na początku i końcu).'
    : '');
}

description.addEventListener('input', () => {
  counter.textContent = `${description.value.length} / 2000`;
  validateDescription();
});

form.addEventListener('input', clearStatus);
form.addEventListener('reset', () => {
  clearStatus();
  counter.textContent = '0 / 2000';
  description.setCustomValidity('');
  updateDateLimit();
});

// Demonstracja kończy się lokalnym komunikatem. Brak API i zapisu danych.
form.addEventListener('submit', (event) => {
  event.preventDefault();
  updateDateLimit();
  validateDescription();
  if (!messages || !form.reportValidity()) return;
  status.classList.remove('error');
  status.textContent = messages['claim.success'];
  status.hidden = false;
  status.focus();
});

updateDateLimit();

try {
  const response = await fetch(new URL('./locales/pl.json', import.meta.url), { cache: 'no-store' });
  if (!response.ok) throw new Error('Nie udało się wczytać tłumaczeń.');
  messages = await response.json();
  for (const element of document.querySelectorAll('[data-i18n]')) {
    const text = messages[element.dataset.i18n];
    if (typeof text !== 'string' || !text.trim()) throw new Error('Brak wymaganej etykiety.');
    element.textContent = text;
  }
  submitButton.disabled = false;
} catch {
  submitButton.textContent = 'Formularz niedostępny';
  status.classList.add('error');
  status.textContent = 'Nie udało się wczytać formularza. Odśwież stronę i spróbuj ponownie.';
  status.hidden = false;
}
