// Firebase-Zugangsdaten für die Web-App.
// Diese Werte sind nicht geheim (sie stehen in jeder Firebase-Web-App öffentlich drin).
// Geschützt werden die Daten durch die Anmeldung und die Regeln in firestore.rules.
// Werte kommen aus der Firebase-Konsole: Projekteinstellungen > Allgemein > Meine Apps.
export const firebaseConfig = {
  apiKey: 'HIER_EINTRAGEN',
  authDomain: 'HIER_EINTRAGEN.firebaseapp.com',
  projectId: 'HIER_EINTRAGEN',
  storageBucket: 'HIER_EINTRAGEN.firebasestorage.app',
  messagingSenderId: 'HIER_EINTRAGEN',
  appId: 'HIER_EINTRAGEN',
};

// Firebase-Konsole: Projekteinstellungen > Cloud Messaging > Web-Push-Zertifikate > Schlüsselpaar
export const vapidKey = 'HIER_EINTRAGEN';
