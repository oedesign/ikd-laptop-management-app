// EmailJS integration (optional)
// Replace with your real EmailJS values from https://dashboard.emailjs.com/
const EMAILJS_PUBLIC_KEY = 'PASTE_EMAILJS_PUBLIC_KEY';
const EMAILJS_SERVICE_ID = 'PASTE_EMAILJS_SERVICE_ID';
const TEMPLATE_CHECKOUT_ID = 'PASTE_CHECKOUT_TEMPLATE_ID';
const TEMPLATE_RETURN_ID = 'PASTE_RETURN_TEMPLATE_ID';
const TEMPLATE_OVERDUE_ID = 'PASTE_OVERDUE_TEMPLATE_ID';

function isConfigured() {
  return ![
    EMAILJS_PUBLIC_KEY,
    EMAILJS_SERVICE_ID
  ].some((v) => v.startsWith('PASTE_'));
}

async function sendTemplate(templateId, userEmail, data) {
  if (!isConfigured() || templateId.startsWith('PASTE_')) {
    console.info('EmailJS not configured yet. Skipping email send.');
    return { skipped: true };
  }

  try {
    const payload = {
      service_id: EMAILJS_SERVICE_ID,
      template_id: templateId,
      user_id: EMAILJS_PUBLIC_KEY,
      template_params: {
        to_email: userEmail,
        ...data
      }
    };

    const res = await fetch('https://api.emailjs.com/api/v1.0/email/send', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });

    if (!res.ok) {
      const txt = await res.text();
      throw new Error(`Email send failed: ${txt || res.status}`);
    }

    return { sent: true };
  } catch (error) {
    console.warn('EmailJS send failed. Main flow will continue.', error.message);
    return { sent: false, error: error.message };
  }
}

export async function sendCheckoutConfirmation(userEmail, data) {
  return sendTemplate(TEMPLATE_CHECKOUT_ID, userEmail, data);
}

export async function sendReturnConfirmation(userEmail, data) {
  return sendTemplate(TEMPLATE_RETURN_ID, userEmail, data);
}

export async function sendOverdueReminder(userEmail, data) {
  return sendTemplate(TEMPLATE_OVERDUE_ID, userEmail, data);
}
