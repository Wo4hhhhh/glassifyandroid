# Glassify para Android

## Necesitas
- Node.js 22 o más nuevo
- Android Studio 2025.2.1 o más nuevo
- Spotify Premium (cuenta dueña de la app en el dashboard)

## 1. Spotify (login con página https)
Spotify rechaza los enlaces propios (com.glassify.app://callback) en las apps creadas después de abril de 2025
("Insecure redirect URI": la página se queda cargando y nunca vuelve a la app). Por eso el regreso pasa por una página https tuya:

1. En GitHub crea un repositorio público llamado `glassify` y sube ahí el archivo `redirect-page/index.html`
   (en la raíz del repositorio, con el nombre index.html).
2. En ese repositorio: Settings > Pages > Source: "Deploy from a branch", rama `main`, carpeta `/ (root)` > Save.
   En un minuto tendrás tu URL: `https://TU_USUARIO.github.io/glassify/` (con la diagonal del final).
3. En developer.spotify.com/dashboard, en tu app > Edit > Redirect URIs, agrega esa URL exacta y Save.
   Marca "Web API". En modo desarrollo solo pueden entrar hasta 5 usuarios que agregues ahí.
4. En Glassify pega esa URL en el primer campo, tu Client ID en el segundo y toca "Iniciar sesión".
   Acepta en Spotify y, en la página negra, toca "Abrir Glassify" (a veces se abre sola).

La página solo pasa el código de Spotify a la app; no guarda nada.
Si dejas el primer campo vacío se usa el enlace propio de antes (solo sirve en apps de Spotify creadas antes de abril de 2025).

## 2. Compilar (en esta carpeta)
    npm install
    npm run setup
    npm run open

En Android Studio conecta tu celular (con Depuración USB activada) y presiona Run.
Para un APK: Build > Generate App Bundles or APKs > Generate APKs.

Si cambias algo en www/, corre `npm run sync` y vuelve a presionar Run.

## 3. Actualizar
Si ya la tenías instalada: reemplaza esta carpeta, corre `npm run sync` y presiona Run en Android Studio.

## 4. Usar
La app controla Spotify; el audio sale de la app de Spotify. Ábrela en el celular antes de dar play.

## Notas
- La sesión se guarda en el almacenamiento de la app (sin cifrar). Suficiente para uso personal.
