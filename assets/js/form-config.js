/*
 * Form connection settings
 * ------------------------------------------------------------------
 * The enquiry, eligibility and course forms validate on the page, but
 * they do NOT send anything until you connect them here.
 *
 * To connect them, set `endpoint` to a URL that accepts a JSON POST:
 *   - a form service such as Formspree or Getform (use its endpoint URL)
 *   - a Google Apps Script web app that writes to a Google Sheet
 *   - your own backend or CRM webhook
 *
 * Each submission is sent as JSON, for example:
 *   { "form": "contact", "page": "/contact.html", "name": "...", "phone": "...", ... }
 *
 * While `endpoint` is empty, visitors who submit a form see an honest
 * message that the form is not connected yet, with your phone/email.
 */
window.SITE_FORMS = {
  endpoint: '',            // e.g. 'https://formspree.io/f/xxxxxxx'
  headers: {}              // extra headers if your service needs them
};
