# Unser Haushalt – Einrichtung

Einmalig ca. 20–30 Minuten am PC. Alles ist kostenlos. Danach läuft die App von selbst.

Was du am Ende hast:
- eine App auf beiden iPhones (über den Home-Bildschirm, ohne App Store)
- Erinnerungen: morgens ca. 7 Uhr was ansteht, abends ca. 19 Uhr was noch offen ist, sonntags die Wochenbilanz, am Monatsersten die Monatsbilanz (im Sommer jeweils eine Stunde später)
- die Wohnzimmer-Ansicht fürs iPad

---

## Teil 1: Firebase (die Datenbank, gehört zu Google)

Tipp: Wenn du einen Menüpunkt nicht findest, oben in der Firebase-Konsole die Suche nutzen.

1. Öffne **https://console.firebase.google.com** und melde dich mit einem Google-Konto an.
2. **Projekt erstellen** → Name z. B. `haushalt` → Google Analytics **ausschalten** → Projekt erstellen.
3. Links im Menü **Sicherheit → Authentication** (oder direkt: https://console.firebase.google.com/project/_/authentication/providers, dann Projekt wählen) → **Jetzt starten** → **E-Mail-Adresse/Passwort** anklicken → den ersten Schalter **aktivieren** → Speichern.
4. Links **Datenbanken und Speicher → Firestore** (oder direkt: https://console.firebase.google.com/project/_/firestore) → **Datenbank erstellen** → falls gefragt: **Standard-Edition** → Standort **europe-west3 (Frankfurt)**, falls auswählbar (sonst einfach den vorgegebenen nehmen, geht genauso) → **Im Produktionsmodus starten** → Erstellen.
5. Dort oben auf den Reiter **Regeln** → alles im Textfeld löschen → den Inhalt der Datei `firestore.rules` hineinkopieren (bekommst du von mir) → **Veröffentlichen**.
6. Oben links aufs **Zahnrad → Projekteinstellungen**. Unten bei „Meine Apps" auf das Symbol **`</>`** (Web) → Name `haushalt` → Häkchen bei Hosting **nicht** setzen → **App registrieren**.
   Es erscheint ein Block mit `const firebaseConfig = { apiKey: ..., ... }`. **Diesen Block kopierst du mir in den Chat.** (Das ist nicht geheim.)
7. Immer noch in den Projekteinstellungen: Reiter **Cloud Messaging** → ganz unten „Web-Push-Zertifikate" → **Schlüsselpaar generieren**. **Den langen Schlüssel schickst du mir auch.** (Auch nicht geheim.)
8. Reiter **Dienstkonten** → **Neuen privaten Schlüssel generieren** → es wird eine `.json`-Datei heruntergeladen.
   ⚠️ **Diese Datei ist geheim. Schick sie mir nicht und teile sie mit niemandem.** Du brauchst sie gleich in Teil 2.
9. Wieder in **Authentication** oben der Reiter **Einstellungen → Autorisierte Domains → Domain hinzufügen** → `offshoremedic.github.io` eintragen.

## Teil 2: GitHub (dort liegt und läuft die App)

1. Öffne **https://github.com/new** → Name `haushalt-app` → **Public** auswählen → sonst nichts anhaken → **Create repository**. Sag mir Bescheid, dann lade ich die App dort hoch.
   (Öffentlich ist nötig, weil GitHub die kostenlose Webseite nur für öffentliche Projekte anbietet. Im Code stehen keine Geheimnisse und keine Haushaltsdaten, die liegen geschützt bei Firebase.)

Danach auf **https://github.com/Offshoremedic/haushalt-app**:

2. **Settings → Pages** → bei „Source" **GitHub Actions** auswählen.
3. **Settings → Secrets and variables → Actions → New repository secret**
   - Name: `FIREBASE_SERVICE_ACCOUNT`
   - Secret: die heruntergeladene `.json`-Datei mit dem Editor öffnen, **alles** markieren, kopieren und hier einfügen → **Add secret**.
4. Sag mir Bescheid, dann stelle ich die App online. Die Adresse ist dann **https://offshoremedic.github.io/haushalt-app/**

## Teil 3: Auf den iPhones

1. Die Adresse in **Safari** öffnen (nicht Chrome).
2. Unten auf **Teilen** (Viereck mit Pfeil) → **Zum Home-Bildschirm** → Hinzufügen.
3. Die App **vom Home-Bildschirm** öffnen → **Neues Konto anlegen** (E-Mail + Passwort) → Vorname und Haushalt eintragen.
4. **Mehr → Erinnerungen einschalten** → Mitteilungen erlauben.
5. **Mehr → Partner einladen → Link teilen** und deiner Frau schicken.
6. Deine Frau legt die App genauso auf ihren Home-Bildschirm, öffnet sie von dort und legt ihr Konto an. Dann **kopiert sie deinen Link** (lange auf den Link drücken → Kopieren) und fügt ihn in der App ein:
   - beim ersten Start im Feld „Du hast einen Einladungslink bekommen?“ → Beitreten, oder
   - wenn sie schon einen eigenen Haushalt hat: **Mehr → Einem anderen Haushalt beitreten**.
   (Wichtig: Einfach auf den Link tippen reicht auf dem iPhone nicht, weil er dann in Safari aufgeht und nicht in der App.)
7. Bei ihr auch **Erinnerungen einschalten**.

Erinnerungen gehen auf dem iPhone nur ab iOS 16.4 und nur, wenn die App vom Home-Bildschirm geöffnet wird.

## Teil 4: iPad im Wohnzimmer

1. Adresse in Safari öffnen → Zum Home-Bildschirm → von dort öffnen.
2. Mit einem eurer Konten anmelden (z. B. deinem). Beim Abhaken fragt die App trotzdem immer, wer es gemacht hat.
3. **Mehr → Wohnzimmer-Ansicht starten.** iPad quer hinstellen.
4. Damit der Bildschirm anbleibt: **Einstellungen → Anzeige & Helligkeit → Automatische Sperre → Nie**, und ans Ladekabel.

## So funktioniert die App

- **Heute**: was überfällig ist (rot), was heute dran ist, und was in den nächsten 7 Tagen kommt. Auf den Kreis tippen = erledigt, dann auswählen wer (oder „Zusammen").
- Aus Versehen abgehakt? Unten erscheint kurz **Rückgängig**.
- **+** = neue Aufgabe. Einmalig oder wiederkehrend (alle X Tage/Wochen/Monate).
  - „Fester Termin" ist für Dinge wie die Müllabfuhr: immer dienstags, egal wann man's erledigt.
  - Ohne „fester Termin" zählt der nächste Termin ab dem Tag, an dem es erledigt wurde (gut für Putzen usw.).
- **Aufwand** klein/mittel/groß zählt 1/2/3 Punkte. So zählt Bad putzen mehr als Müll rausbringen.
- **Bilanz**: Punkte pro Person für diese Woche, letzte Woche, diesen und letzten Monat. Gemeinsam Erledigtes wird geteilt.
