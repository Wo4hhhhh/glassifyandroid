// Agrega a AndroidManifest.xml el enlace com.glassify.app://callback (regreso del login).
const fs = require('fs');
const file = 'android/app/src/main/AndroidManifest.xml';
let xml = fs.readFileSync(file, 'utf8');
if (!xml.includes('android:scheme="com.glassify.app"')) {
  const filter = `
            <intent-filter>
                <action android:name="android.intent.action.VIEW" />
                <category android:name="android.intent.category.DEFAULT" />
                <category android:name="android.intent.category.BROWSABLE" />
                <data android:scheme="com.glassify.app" android:host="callback" />
            </intent-filter>
        </activity>`;
  if (!xml.includes('</activity>')) throw new Error('No encontré </activity> en el manifest');
  xml = xml.replace('</activity>', filter.trimStart().padStart(filter.trimStart().length + 12));
  fs.writeFileSync(file, xml);
  console.log('Manifest actualizado.');
}
