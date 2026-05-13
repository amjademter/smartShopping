// For Firebase JS SDK v7.20.0 and later, measurementId is optional
const firebaseConfig = {
  apiKey: "AIzaSyDTPTcHqU3Sabx6J5P9TMo2iDHjs1cMYkw",
  authDomain: "smart-cart-d993b.firebaseapp.com",
  databaseURL: "https://smart-cart-d993b-default-rtdb.firebaseio.com",
  projectId: "smart-cart-d993b",
  storageBucket: "smart-cart-d993b.firebasestorage.app",
  messagingSenderId: "104002918143",
  appId: "1:104002918143:web:6cca002c512474ea519eca",
  measurementId: "G-6KJJ6FC891"
};

firebase.initializeApp(firebaseConfig);

window.db = firebase.firestore();
window.auth = firebase.auth();

console.log("Firebase connected successfully");