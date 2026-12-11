const nodemailer = require('nodemailer');
const invoiceService = require('./invoiceService');

/**
 * Apna Tohfa - Automated Transactional Email Service
 * Sends Order Confirmation & Attaches Branded PDF Invoice
 * Supports Resend API (HTTP) and Nodemailer (SMTP / Gmail / SES)
 */

let smtpTransporter = null;

function getSmtpTransporter() {
  if (smtpTransporter) return smtpTransporter;

  const host = process.env.SMTP_HOST;
  const port = Number(process.env.SMTP_PORT) || 587;
  const user = (process.env.SMTP_USER || process.env.EMAIL_USER || '').trim();
  const pass = (process.env.SMTP_PASS || process.env.EMAIL_PASS || '').trim();

  if (!user || !pass) {
    return null;
  }

  // 1. Custom SMTP Server (Hostinger, Zoho, Amazon SES, etc.)
  if (host) {
    smtpTransporter = nodemailer.createTransport({
      host,
      port,
      secure: port === 465,
      auth: { user, pass }
    });
    return smtpTransporter;
  }

  // 2. Direct Gmail / Google Workspace (Supports Gmail App Passwords)
  smtpTransporter = nodemailer.createTransport({
    service: 'gmail',
    auth: { user, pass }
  });
  return smtpTransporter;
}

/**
 * Send Order Confirmation Email with PDF invoice attached
 * @param {Object} order - Full order object
 * @param {Object} settings - Store settings
 * @returns {Promise<{success: boolean, messageId?: string, skipped?: boolean, error?: string}>}
 */
async function sendOrderConfirmationEmail(order, settings = {}) {
  // 1. Idempotency Check: Don't send twice
  if (order.emailSent) {
    console.log(`ℹ️ [Email] Skipped: Order #${order.orderId} confirmation already sent at ${order.emailSentAt}`);
    return { success: true, skipped: true, message: 'Email already sent' };
  }

  const customerEmail = order.customer?.email;
  if (!customerEmail || !customerEmail.includes('@')) {
    console.warn(`⚠️ [Email] Skipped: Customer for order #${order.orderId} has no valid email.`);
    return { success: false, error: 'Customer email missing or invalid' };
  }

  const customerName = order.customer?.name || 'Customer';
  const orderId = order.orderId;
  const paymentId = order.razorpayPaymentId || 'Direct / UPI';
  const paymentStatus = (order.paymentStatus || 'PAID').toUpperCase();
  const paymentDate = new Date(order.datePlaced || Date.now()).toLocaleDateString('en-IN', {
    day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit'
  });
  const totalAmount = `₹${(order.grandTotal || 0).toLocaleString('en-IN')}`;

  const itemsList = Array.isArray(order.items) && order.items.length > 0
    ? order.items.map(i => `${i.name || 'Gift Hamper'} (Qty: ${i.quantity || 1}) - ₹${(i.price || 0) * (i.quantity || 1)}`).join(', ')
    : 'Festive Hampers';

  const subject = 'Your Apna Tohfa Order Payment Successful!';

  // Required Email Body format
  const textBody = `Dear ${customerName},

Thank you for shopping with Apna Tohfa!

Your payment has been successfully received.

Order Details:
- Order ID: #${orderId}
- Customer Name: ${customerName}
- Product Name: ${itemsList}
- Total Amount: ${totalAmount}
- Payment ID: ${paymentId}
- Payment Date: ${paymentDate}
- Payment Status: ${paymentStatus}

Your PDF invoice is attached to this email.

Thank you for choosing Apna Tohfa.

Best Regards,
Team Apna Tohfa
https://apnatohfa.co.in/
`;

  const htmlBody = `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <style>
    body { font-family: 'Helvetica Neue', Arial, sans-serif; background-color: #fcf9f4; color: #181210; margin: 0; padding: 20px; }
    .card { max-width: 600px; margin: 0 auto; background: #ffffff; border: 1px solid #ece2d0; border-radius: 8px; overflow: hidden; box-shadow: 0 4px 14px rgba(59,9,18,0.06); }
    .header { background: #3b0912; padding: 26px 20px; text-align: center; color: #ffffff; }
    .header h1 { margin: 0; font-size: 22px; font-weight: 700; letter-spacing: 1px; color: #eed075; }
    .header p { margin: 6px 0 0; font-size: 13px; color: #fdf8e8; }
    .content { padding: 28px 24px; line-height: 1.6; }
    .badge { display: inline-block; background: #dcfce7; color: #15803d; font-weight: 700; font-size: 11px; padding: 4px 10px; border-radius: 12px; margin-bottom: 12px; }
    .order-box { background: #faf8f5; border: 1px solid #ebd8b7; border-radius: 6px; padding: 16px 20px; margin: 18px 0; }
    .order-row { display: flex; justify-content: space-between; padding: 6px 0; border-bottom: 1px dashed #e7dfd1; font-size: 13.5px; }
    .order-row:last-child { border-bottom: none; font-weight: bold; font-size: 15px; color: #3b0912; }
    .footer { background: #f7f1e6; padding: 18px 20px; text-align: center; font-size: 12px; color: #666666; border-top: 1px solid #ece2d0; }
    .footer a { color: #8a192e; text-decoration: none; font-weight: 600; }
  </style>
</head>
<body>
  <div class="card">
    <div class="header">
      <h1>🪔 APNA TOHFA</h1>
      <p>Apno Ke Liye, Dil Se.</p>
    </div>
    <div class="content">
      <div class="badge">✓ PAYMENT VERIFIED & CONFIRMED</div>
      <p>Dear <strong>${customerName}</strong>,</p>
      <p>Thank you for shopping with <strong>Apna Tohfa</strong>! Your payment has been successfully received and your handcrafted festive hampers are being prepared for dispatch.</p>

      <div class="order-box">
        <div style="font-weight: 700; color: #3b0912; margin-bottom: 8px; font-size: 14px;">📦 Order Details</div>
        <div class="order-row"><span>Order ID:</span> <strong>#${orderId}</strong></div>
        <div class="order-row"><span>Customer Name:</span> <span>${customerName}</span></div>
        <div class="order-row"><span>Hampers:</span> <span>${itemsList}</span></div>
        <div class="order-row"><span>Payment ID:</span> <code>${paymentId}</code></div>
        <div class="order-row"><span>Payment Date:</span> <span>${paymentDate}</span></div>
        <div class="order-row"><span>Payment Status:</span> <strong style="color: #15803d;">${paymentStatus}</strong></div>
        <div class="order-row"><span>Total Amount:</span> <span style="color: #3b0912;">${totalAmount}</span></div>
      </div>

      <p style="font-size: 13.5px; color: #444;">📎 <strong>Your official PDF invoice is attached to this email.</strong> You can keep it for your records.</p>
      <p style="font-size: 13.5px;">Thank you for choosing Apna Tohfa.</p>
      <p style="margin-top: 24px; font-size: 13px; color: #666;">Best Regards,<br><strong>Team Apna Tohfa</strong><br><a href="https://apnatohfa.co.in/" style="color: #8a192e;">https://apnatohfa.co.in/</a></p>
    </div>
    <div class="footer">
      Apna Tohfa • Malviya Nagar, Jaipur, Rajasthan - 302017<br>
      Helpline: +91 9950263957 • Email: apnatohfa26@gmail.com
    </div>
  </div>
</body>
</html>
`;

  // 2. Generate PDF Invoice Buffer for Attachment
  let invoiceBuffer = null;
  try {
    invoiceBuffer = await invoiceService.generateInvoiceBuffer(order, settings);
  } catch (pdfErr) {
    console.error('⚠️ [Email] Failed to generate invoice buffer for attachment:', pdfErr);
  }

  const invoiceFilename = `ApnaTohfa_Invoice_${order.orderId}.pdf`;
  const attachments = invoiceBuffer ? [
    {
      filename: invoiceFilename,
      content: invoiceBuffer,
      contentType: 'application/pdf'
    }
  ] : [];

  // 3. Option A: Resend API (if RESEND_API_KEY is configured)
  const resendApiKey = process.env.RESEND_API_KEY;
  const storeOwnerEmail = (settings.email || process.env.ADMIN_EMAIL || process.env.EMAIL_USER || 'apnatohfa26@gmail.com').toLowerCase();

  if (resendApiKey && !resendApiKey.includes('XXXX')) {
    try {
      const fromEmail = process.env.EMAIL_FROM || 'Apna Tohfa <orders@apnatohfa.co.in>';
      const payload = {
        from: fromEmail,
        to: [customerEmail],
        subject: subject,
        text: textBody,
        html: htmlBody,
        attachments: invoiceBuffer ? [
          {
            filename: invoiceFilename,
            content: invoiceBuffer.toString('base64')
          }
        ] : []
      };

      // Also send a copy to store owner so owner is instantly notified
      if (storeOwnerEmail && storeOwnerEmail !== customerEmail.toLowerCase()) {
        payload.bcc = [storeOwnerEmail];
      }

      const res = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${resendApiKey}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(payload)
      });

      const data = await res.json();
      if (res.ok) {
        console.log(`✅ [Email] Successfully sent via Resend API to ${customerEmail} (BCC: ${storeOwnerEmail}) (ID: ${data.id})`);
        return { success: true, messageId: data.id, provider: 'resend' };
      } else {
        console.warn(`⚠️ [Email] Resend API error:`, data);
      }
    } catch (resendErr) {
      console.error('⚠️ [Email] Resend fetch exception:', resendErr);
    }
  }

  // 4. Option B: SMTP / Nodemailer (Gmail / Amazon SES / Hostinger / Zoho)
  const transporter = getSmtpTransporter();
  if (transporter) {
    try {
      const fromAddress = process.env.EMAIL_FROM || process.env.SMTP_USER || process.env.EMAIL_USER || 'apnatohfa26@gmail.com';
      const mailOptions = {
        from: `"Apna Tohfa" <${fromAddress}>`,
        to: customerEmail,
        subject: subject,
        text: textBody,
        html: htmlBody,
        attachments: attachments
      };

      // Also send a copy to store owner so owner is instantly notified
      if (storeOwnerEmail && storeOwnerEmail !== customerEmail.toLowerCase()) {
        mailOptions.bcc = storeOwnerEmail;
      }

      const info = await transporter.sendMail(mailOptions);
      console.log(`✅ [Email] Successfully sent via SMTP to ${customerEmail} (BCC: ${storeOwnerEmail}) (MsgID: ${info.messageId})`);
      return { success: true, messageId: info.messageId, provider: 'smtp' };
    } catch (smtpErr) {
      console.error(`⚠️ [Email] SMTP sending error to ${customerEmail}:`, smtpErr.message);
      return { success: false, error: smtpErr.message };
    }
  }

  // 5. Option C: No email credentials yet configured
  console.log(`\n============================================================`);
  console.log(`📧 [TRANSACTIONAL EMAIL SIMULATION - CONFIGURE .env TO SEND LIVE]`);
  console.log(`To: ${customerEmail}`);
  console.log(`Subject: ${subject}`);
  console.log(`Invoice Attachment: ${invoiceBuffer ? `${invoiceFilename} (${invoiceBuffer.length} bytes)` : 'None'}`);
  console.log(`Provide SMTP_USER + SMTP_PASS or RESEND_API_KEY in .env to dispatch live emails.`);
  console.log(`============================================================\n`);

  return {
    success: false,
    simulated: true,
    error: 'Email provider not configured in .env (Add RESEND_API_KEY or SMTP credentials)'
  };
}

module.exports = {
  sendOrderConfirmationEmail
};
