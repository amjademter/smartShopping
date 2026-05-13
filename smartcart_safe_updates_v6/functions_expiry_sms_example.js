// Optional Cloud Function example (Node.js) for future SMS sending using Twilio.
// This file is NOT used by the frontend directly.
// Deploy it inside Firebase Functions after installing twilio and firebase-functions.

const { onDocumentCreated } = require('firebase-functions/v2/firestore');
const admin = require('firebase-admin');
const twilio = require('twilio');

admin.initializeApp();

exports.sendExpirySms = onDocumentCreated('smsQueue/{messageId}', async (event) => {
  const data = event.data.data();
  if (!data || !data.to || !data.body) return;

  const accountSid = process.env.TWILIO_ACCOUNT_SID;
  const authToken = process.env.TWILIO_AUTH_TOKEN;
  const fromNumber = process.env.TWILIO_FROM_NUMBER;

  const client = twilio(accountSid, authToken);
  await client.messages.create({
    body: data.body,
    to: data.to,
    from: fromNumber
  });

  await event.data.ref.update({ status: 'sent', sentAt: admin.firestore.FieldValue.serverTimestamp() });
});
