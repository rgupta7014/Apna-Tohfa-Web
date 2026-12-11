require('dotenv').config();
const db = require('./backend/db');
const emailService = require('./backend/services/emailService');

async function testEmail() {
  const targetEmail = process.argv[2] || 'apnatohfa26@gmail.com';
  console.log(`\n============================================================`);
  console.log(`📧 TESTING APNA TOHFA AUTOMATED INVOICE EMAIL`);
  console.log(`Sending test email to: ${targetEmail}`);
  console.log(`============================================================\n`);

  const mockOrder = {
    orderId: 'AT-TEST-8899',
    invoiceNumber: 'INV-2026-8899',
    invoiceDate: new Date().toISOString(),
    customer: {
      name: 'Festive Customer',
      email: targetEmail,
      phone: '9950263957',
      address: 'Malviya Nagar',
      city: 'Jaipur',
      state: 'Rajasthan',
      pincode: '302017',
      giftMessage: 'Happy Diwali & Prosperous New Year!'
    },
    items: [
      { name: 'Royal Celebration Hamper', price: 1499, quantity: 1, customJars: ['Badam', 'Kaju', 'Kishmish', 'Pista'] }
    ],
    subtotal: 1499,
    shipping: 0,
    discount: 0,
    grandTotal: 1499,
    paymentMethod: 'razorpay',
    paymentStatus: 'PAID',
    razorpayPaymentId: 'pay_test_' + Date.now(),
    datePlaced: new Date().toISOString()
  };

  const settings = await db.getSettings();
  const result = await emailService.sendOrderConfirmationEmail(mockOrder, settings);

  console.log('\n--- RESULT ---');
  if (result.success) {
    console.log(`🎉 SUCCESS! Email with PDF invoice was sent!`);
    console.log(`Provider: ${result.provider}`);
    console.log(`Message ID: ${result.messageId}`);
    console.log(`👉 Please check the inbox and spam folder of: ${targetEmail}`);
  } else if (result.simulated) {
    console.log(`⚠️ Email was SIMULATED because no email credentials are set in .env.`);
    console.log(`To send real emails, add one of the following to your .env file:`);
    console.log(`\nOPTION 1 (Gmail App Password - 2 mins):`);
    console.log(`EMAIL_USER=your_gmail@gmail.com`);
    console.log(`EMAIL_PASS=your_16_digit_app_password`);
    console.log(`\nOPTION 2 (Resend.com):`);
    console.log(`RESEND_API_KEY=re_your_api_key`);
  } else {
    console.log(`❌ ERROR:`, result.error);
  }
  console.log(`============================================================\n`);
}

testEmail().catch(console.error);
