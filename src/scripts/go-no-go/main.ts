// @ts-nocheck
/* Landing Go/No-Go — Devias
   - Menú mobile.
   - Maneja el formulario de lead (validación + estado de éxito).
*/
(function () {
  'use strict';

  /* ---------- Menú mobile ---------- */
  const menuToggle = document.querySelector('.menu-toggle');
  const mobileMenu = document.getElementById('mobile-menu');
  if (menuToggle && mobileMenu) {
    const setMenu = (open) => {
      menuToggle.setAttribute('aria-expanded', String(open));
      menuToggle.setAttribute('aria-label', (open ? menuToggle.dataset.labelClose : menuToggle.dataset.labelOpen) || '');
      mobileMenu.classList.toggle('is-open', open);
      document.body.classList.toggle('has-menu-open', open);
    };
    menuToggle.addEventListener('click', () => {
      setMenu(menuToggle.getAttribute('aria-expanded') !== 'true');
    });
    mobileMenu.addEventListener('click', (e) => {
      if (e.target.closest('a') || e.target.closest('[data-menu-backdrop]')) setMenu(false);
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && mobileMenu.classList.contains('is-open')) {
        setMenu(false);
        menuToggle.focus();
      }
    });
    // Si se pasa a desktop con el menú abierto, cerrarlo
    window.matchMedia('(min-width: 1024px)').addEventListener('change', (e) => {
      if (e.matches) setMenu(false);
    });
  }

  /* ---------- Formulario ---------- */
  const form = document.getElementById('lead-form');
  const success = document.getElementById('lead-success');
  if (!form) return;

  const errorEl = form.querySelector('.lead-form__error');
  const submitBtn = form.querySelector('.lead-form__submit');

  // Muestra (o limpia) el error de un campo: dice qué falta y cómo resolverlo.
  function showFieldState(input) {
    const valid = input.checkValidity();
    input.setAttribute('aria-invalid', String(!valid));
    const errorId = input.getAttribute('aria-describedby');
    const fieldError = errorId && document.getElementById(errorId);
    if (fieldError) {
      fieldError.textContent = valid ? '' :
        (input.validity.valueMissing ? input.dataset.msgMissing : input.dataset.msgInvalid) || input.dataset.msgMissing || '';
      fieldError.hidden = valid;
    }
    return valid;
  }

  function validate() {
    let ok = true;
    form.querySelectorAll('.field__input').forEach((input) => {
      if (!showFieldState(input)) ok = false;
    });
    return ok;
  }

  // Una vez marcado con error, el campo se revalida mientras se corrige
  form.addEventListener('input', (e) => {
    if (e.target.matches('[aria-invalid="true"]')) {
      showFieldState(e.target);
      if (!form.querySelector('[aria-invalid="true"]')) errorEl.hidden = true;
    }
  });

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!validate()) {
      errorEl.textContent = form.dataset.errorSummary || '';
      errorEl.hidden = false;
      form.querySelector('[aria-invalid="true"]').focus();
      return;
    }
    errorEl.hidden = true;
    submitBtn.disabled = true;

    const data = Object.fromEntries(new FormData(form));

    try {
      await sendLead(data);
      form.hidden = true;
      success.hidden = false;
      success.focus();
    } catch (err) {
      console.error(err);
      errorEl.textContent = form.dataset.errorSend || '';
      errorEl.hidden = false;
    } finally {
      submitBtn.disabled = false;
    }
  });

  /* Envía el lead a /api/go-no-go (src/pages/api/go-no-go.ts): guarda en Supabase `contacts`
     con signals = ['go-no-go'] (lo fija el servidor) y dispara el webhook y el email. */
  async function sendLead(data) {
    const res = await fetch('/api/go-no-go', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: data.name,
        company: data.company,
        email: data.email,
        phone: data.phone || '',
      }),
    });
    if (!res.ok) throw new Error('HTTP ' + res.status);
  }
})();
