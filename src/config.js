// Firebase-Zugangsdaten für die Web-App.
// Diese Werte sind nicht geheim (sie stehen in jeder Firebase-Web-App öffentlich drin).
// Geschützt werden die Daten durch die Anmeldung und die Regeln in firestore.rules.
// Werte kommen aus der Firebase-Konsole: Projekteinstellungen > Allgemein > Meine Apps.
export const firebaseConfig = {
  apiKey: 'AIzaSyBpeniI3xDd0AqsSJjH30lm2xR3Ap5Rq2U',
  authDomain: 'haushalt-77ed8.firebaseapp.com',
  projectId: 'haushalt-77ed8',
  storageBucket: 'haushalt-77ed8.firebasestorage.app',
  messagingSenderId: '336819595948',
  appId: '1:336819595948:web:ae6e3bc313cfc7969f0d09',
};

// Firebase-Konsole: Projekteinstellungen > Cloud Messaging > Web-Push-Zertifikate > Schlüsselpaar
export const vapidKey = 'BGtJSrccT1FuiwQrdqawpauIkK2vJypGj9FwKjU1QxLNkZHbf4jAAbvucWQWWL3OYezAdY-55DObDWFMiRxQdC4';
