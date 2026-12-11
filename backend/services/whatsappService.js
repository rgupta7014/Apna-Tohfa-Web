/**
 * APNA TOHFA - Automated WhatsApp Notification Service
 * Supports: UltraMsg (Fastest setup), Meta Cloud API, Twilio, and Generic Webhooks
 */

const https = require('https');

/**
 * Clean phone number to E.164 without '+' or leading zeros, starting with 91 for India
 */
function normalizePhoneNumber(rawPhone) {
  if (!rawPhone) return '';
  let digits = String(rawPhone).replace(/\D/g, '');
  if (digits.length === 10) {
    digits = '91' + digits;
  }
  return digits;
}

/**
 * Send Automated Order Confirmation & Invoice WhatsApp Message
 * @param {Object} order The confirmed paid order object
 * @param {Object} settings Store settings
 */
async function sendOrderConfirmationWhatsApp(order, settings = {}) {
  const customerPhone = normalizePhoneNumber(order.customer?.phone);
  const ownerPhone = normalizePhoneNumber(process.env.STORE_PHONE || '919950263957');
  const orderId = order.orderId;
  const custName = order.customer?.name || 'Customer';
  const amount = (order.grandTotal || 0).toLocaleString('en-IN');
  const baseUrl = process.env.BASE_URL || 'https://apnatohfa.co.in';
  const invoiceUrl = `${baseUrl}/api/orders/${orderId}/invoice`;
  const paymentId = order.razorpayPaymentId || 'PAID';

  const customerMessage = 
`Namaste *${custName}* ji! 🪔✨

Thank you for shopping with *Apna Tohfa*! Your payment has been received successfully.

📦 *Order Details:*
• *Order ID:* #${orderId}
• *Amount Paid:* ₹${amount}
• *Payment ID:* ${paymentId}
• *Status:* Confirmed (In Preparation)

📄 *Download Your Official PDF Invoice:*
${invoiceUrl}

We are packing your festive hampers with supreme care and love in Jaipur.
For assistance, reply directly to this message.

Warm festive regards,
*Team Apna Tohfa, Jaipur*
📞 +91 9950263957
🌐 https://apnatohfa.co.in`;

  const ownerMessage = 
`🔔 *NEW PAID ORDER RECEIVED!* 🪔

📦 *Order ID:* #${orderId}
👤 *Customer:* ${custName} (📞 +${customerPhone})
💰 *Amount Paid:* ₹${amount}
💳 *Payment ID:* ${paymentId}
📍 *City:* ${order.customer?.city || 'N/A'}, ${order.customer?.state || 'N/A'}
📄 *Invoice:* ${invoiceUrl}

Hamper packing can be initiated.`;

  // 1. UltraMsg Integration (https://ultramsg.com)
  const ultramsgInstance = process.env.ULTRAMSG_INSTANCE_ID;
  const ultramsgToken = process.env.ULTRAMSG_TOKEN;

  if (ultramsgInstance && ultramsgToken) {
    try {
      // Send to Customer
      if (customerPhone) {
        await sendViaUltraMsg(ultramsgInstance, ultramsgToken, customerPhone, customerMessage);
        // Also send PDF document link if supported
        await sendDocumentViaUltraMsg(ultramsgInstance, ultramsgToken, customerPhone, invoiceUrl, `ApnaTohfa_Invoice_${orderId}.pdf`);
      }
      // Send alert to Store Owner
      if (ownerPhone && ownerPhone !== customerPhone) {
        await sendViaUltraMsg(ultramsgInstance, ultramsgToken, ownerPhone, ownerMessage);
      }
      console.log(`[WhatsApp Service] ✅ UltraMsg message sent for Order #${orderId}`);
      return { success: true, provider: 'ultramsg' };
    } catch (err) {
      console.error('[WhatsApp Service] UltraMsg failed:', err.message);
    }
  }

  // 2. Meta WhatsApp Cloud API (Facebook Graph API)
  const metaToken = process.env.WHATSAPP_TOKEN || process.env.META_WA_TOKEN;
  const metaPhoneId = process.env.WHATSAPP_PHONE_NUMBER_ID || process.env.META_WA_PHONE_ID;

  if (metaToken && metaPhoneId) {
    try {
      if (customerPhone) {
        await sendViaMetaCloud(metaPhoneId, metaToken, customerPhone, customerMessage);
      }
      if (ownerPhone && ownerPhone !== customerPhone) {
        await sendViaMetaCloud(metaPhoneId, metaToken, ownerPhone, ownerMessage);
      }
      console.log(`[WhatsApp Service] ✅ Meta Cloud WhatsApp sent for Order #${orderId}`);
      return { success: true, provider: 'meta' };
    } catch (err) {
      console.error('[WhatsApp Service] Meta Cloud API failed:', err.message);
    }
  }

  // 3. Twilio WhatsApp API
  const twilioSid = process.env.TWILIO_ACCOUNT_SID;
  const twilioAuth = process.env.TWILIO_AUTH_TOKEN;
  const twilioFrom = process.env.TWILIO_WHATSAPP_NUMBER;

  if (twilioSid && twilioAuth && twilioFrom) {
    try {
      if (customerPhone) {
        await sendViaTwilio(twilioSid, twilioAuth, twilioFrom, customerPhone, customerMessage);
      }
      console.log(`[WhatsApp Service] ✅ Twilio WhatsApp sent for Order #${orderId}`);
      return { success: true, provider: 'twilio' };
    } catch (err) {
      console.error('[WhatsApp Service] Twilio failed:', err.message);
    }
  }

  // If no automated provider is configured in .env yet
  console.log(`[WhatsApp Service] Notice: No automated WhatsApp gateway credentials found in .env.`);
  console.log(`[WhatsApp Service] Order #${orderId} for ${custName} (+${customerPhone}) is ready for manual 1-click WhatsApp via Admin Portal.`);
  return {
    success: false,
    reason: 'no_provider_configured',
    notice: 'Add ULTRAMSG_INSTANCE_ID & ULTRAMSG_TOKEN or WHATSAPP_TOKEN to .env for 100% background automated delivery.'
  };
}

/**
 * UltraMsg API Call helper
 */
async function sendViaUltraMsg(instance, token, to, body) {
  const params = new URLSearchParams({ token, to, body });
  const res = await fetch(`https://api.ultramsg.com/${instance}/messages/chat`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: params.toString()
  });
  return res.json();
}

/**
 * UltraMsg Document (PDF Invoice) helper
 */
async function sendDocumentViaUltraMsg(instance, token, to, docUrl, filename) {
  const params = new URLSearchParams({
    token,
    to,
    filename: filename,
    document: docUrl,
    caption: `Your Official Invoice - Apna Tohfa`
  });
  const res = await fetch(`https://api.ultramsg.com/${instance}/messages/document`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: params.toString()
  });
  return res.json();
}

/**
 * Meta WhatsApp Cloud API helper
 */
async function sendViaMetaCloud(phoneId, token, to, text) {
  const res = await fetch(`https://graph.facebook.com/v18.0/${phoneId}/messages`, {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${token}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      messaging_product: 'whatsapp',
      recipient_type: 'individual',
      to: to,
      type: 'text',
      text: { body: text }
    })
  });
  return res.json();
}

/**
 * Twilio helper
 */
async function sendViaTwilio(sid, auth, from, to, body) {
  const authHeader = 'Basic ' + Buffer.from(`${sid}:${auth}`).toString('base64');
  const params = new URLSearchParams({
    From: `whatsapp:${from}`,
    To: `whatsapp:+${to}`,
    Body: body
  });
  const res = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${sid}/Messages.json`, {
    method: 'POST',
    headers: {
      'Authorization': authHeader,
      'Content-Type': 'application/x-www-form-urlencoded'
    },
    body: params.toString()
  });
  return res.json();
}

module.exports = {
  sendOrderConfirmationWhatsApp,
  normalizePhoneNumber
};
