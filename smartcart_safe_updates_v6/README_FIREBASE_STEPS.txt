SMARTCART FIREBASE SETUP - STEPS

1) Go to Firebase Console and create a project.
2) Add a Web App and copy the Firebase config.
3) Paste the config into firebase-config.js.
4) Enable Firestore Database in test mode while developing.
5) Enable Authentication > Sign-in method > Phone if you want real SMS OTP login.
6) Add your domain to Authentication > Settings > Authorized domains.
7) For expiry SMS reminders, the frontend writes records to:
   - expiryNotifications
   - smsQueue
   You need Firebase Cloud Functions + Twilio or Twilio Firebase Extension to actually send SMS.
8) Keep floor1.png in the same folder as index.html.
9) Run using a local server or HTTPS, not by double-clicking the HTML file, especially for camera and Firebase Auth.
