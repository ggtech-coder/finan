const firebaseConfig = {
  apiKey: "AIzaSyCr1E15vm1plODoJzY4_oU2C50Kkxymxco",
  authDomain: "finan-981b3.firebaseapp.com",
  projectId: "finan-981b3",
  storageBucket: "finan-981b3.firebasestorage.app",
  messagingSenderId: "387175228025",
  appId: "1:387175228025:web:751927cad80704b58aeaa8",
  measurementId: "G-JHH9WXC1L7"
};

// Chave pública "Web Push" (VAPID) para notificações no celular.
// Firebase Console → Configurações do projeto → Cloud Messaging → Certificados push da Web → Gerar par de chaves.
// Cole aqui a chave gerada. Enquanto estiver vazia, o botão de notificações fica desativado.
const FCM_VAPID_KEY = "BGldXuO2EobAZwKynWq8IzDbSUbFZBNiYeUXI9cHQKIA0OaQul7hxIeuCSDYDyRKgwJgcL9GoncyClrHq8_h_gg";

// Conta administradora (backup/importação/migração). Guardamos apenas o hash SHA-256
// do e-mail para não expor o endereço no código público.
const ADMIN_EMAIL_SHA256 = "5f72fa8bc3d3b55c08954c950ab4a4b0a332e6da061530fd2558393d30c2fb5d";

if (typeof firebase !== "undefined") {
  firebase.initializeApp(firebaseConfig);
  try {
    // Cache offline do Firestore (o app funciona sem internet e economiza leituras)
    firebase.firestore().enablePersistence({ synchronizeTabs: true }).catch(() => {});
  } catch (e) {}
}

window.App = window.App || {};
