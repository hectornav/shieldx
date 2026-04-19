# 🛡️ ShieldX — Seguridad Android

<p align="center">
  <img src="screenshots/01_dashboard.jpg" width="180" />
  <img src="screenshots/02_antivirus.jpg" width="180" />
  <img src="screenshots/05_antivirus_scanning.jpg" width="180" />
  <img src="screenshots/03_limpieza.jpg" width="180" />
  <img src="screenshots/07_limpieza_resultados.jpg" width="180" />
  <img src="screenshots/04_anticlonacion.jpg" width="180" />
</p>

**ShieldX** es una aplicación de seguridad integral para Android que utiliza APIs nativas reales para proteger tu dispositivo. Sin datos falsos, sin simulaciones — todo funcional al 100%.

---

## ✨ Características

### 🔍 Antivirus (Scanner)
- Escanea **todas las apps instaladas** vía `PackageManager` nativo
- Detecta apps sin origen Play Store, permisos excesivos y paquetes sospechosos
- **Desinstalación real** mediante `Intent.ACTION_DELETE` del sistema
- Revisión de permisos con acceso directo a ajustes de cada app

### 🧹 Limpieza de Archivos
- Análisis de almacenamiento real vía `StatFs` nativo
- Limpieza honesta: solo elimina lo que realmente puede (caché propio)
- Escaneo de APKs en la carpeta de Descargas
- Guía al usuario a Ajustes del sistema para limpieza profunda

### ⚡ Optimización
- **RAM real** desde `ActivityManager.MemoryInfo`
- **Almacenamiento real** desde `StatFs`
- **Batería real** desde Battery API
- **Kill de procesos en segundo plano** real vía `ActivityManager.killBackgroundProcesses()`
- **Detección de bloatware** — identifica apps preinstaladas de fábrica que consumen recursos
- **Ahorro de batería** — abre ajustes de ahorro de batería del sistema
- **Test de velocidad real** contra servidores de Cloudflare (ping, descarga, subida)

### 📱 Anti-Clonación (Shield)
- **Huella del dispositivo** usando `@capacitor/device` (modelo, fabricante, Android, etc.)
- **Verificación de seguridad REAL** vía `Settings.Secure`:
  - Bloqueo de pantalla (`KeyguardManager.isDeviceSecure()`)
  - Opciones de desarrollador (`Settings.Global.DEVELOPMENT_SETTINGS_ENABLED`)
  - Depuración USB (`Settings.Global.ADB_ENABLED`)
  - Fuentes desconocidas (`Settings.Secure.INSTALL_NON_MARKET_APPS`)
  - Cifrado del dispositivo
  - Parche de seguridad (`Build.VERSION.SECURITY_PATCH`)
- **Botones de acción** que abren directamente los Ajustes de Android para corregir problemas

---

## 🏗️ Arquitectura

```
antispamandroid/
├── src/                          # Código fuente frontend (Vite + Vanilla JS)
│   ├── main.js                   # Entry point + router
│   ├── index.css                 # Design system (dark theme, neon accents)
│   ├── pages/
│   │   ├── dashboard.js          # Panel principal con puntuación de seguridad
│   │   ├── scanner.js            # Antivirus — escaneo de apps
│   │   ├── cleaner.js            # Limpieza de archivos
│   │   ├── optimizer.js          # Optimización RAM/batería/velocidad
│   │   ├── shield.js             # Anti-clonación y verificación de seguridad
│   │   └── settings.js           # Configuración
│   ├── services/
│   │   ├── scanner-service.js    # Lógica de escaneo vía plugin nativo
│   │   ├── cleaner-service.js    # Limpieza honesta con medición real
│   │   ├── optimizer-service.js  # Métricas reales (RAM, storage, battery)
│   │   ├── shield-service.js     # Verificaciones de seguridad reales
│   │   └── storage-service.js    # Persistencia local (localStorage)
│   └── components/
│       └── icons.js              # Biblioteca de iconos SVG inline
├── android/                      # Proyecto Android nativo (Capacitor)
│   └── app/src/main/java/com/shieldx/security/
│       ├── MainActivity.java     # Entry point + registro del plugin
│       └── ShieldXPlugin.java    # Plugin nativo con 15+ métodos reales
├── shieldx-release.keystore      # Keystore de firma (⚠️ NO subir a Git)
├── capacitor.config.ts           # Configuración de Capacitor
└── screenshots/                  # Capturas para Play Store
```

### Plugin Nativo (`ShieldXPlugin.java`)

| Método | Descripción | API Android |
|--------|-------------|-------------|
| `getInstalledApps()` | Lista todas las apps con permisos | `PackageManager` |
| `uninstallApp()` | Desinstala una app | `Intent.ACTION_DELETE` |
| `openAppSettings()` | Abre ajustes de una app | `Settings.ACTION_APPLICATION_DETAILS_SETTINGS` |
| `getSecurityStatus()` | Estado real de seguridad | `Settings.Secure`, `KeyguardManager` |
| `getMemoryInfo()` | RAM real del dispositivo | `ActivityManager.MemoryInfo` |
| `getStorageStats()` | Almacenamiento real | `StatFs` |
| `killBackgroundProcesses()` | Mata procesos en segundo plano | `ActivityManager` |
| `getBloatwareApps()` | Detecta bloatware preinstalado | `PackageManager` |
| `scanDownloadsForApks()` | Busca APKs en Descargas | `Environment.DIRECTORY_DOWNLOADS` |
| `deleteFile()` | Elimina un archivo | `File.delete()` |
| `openBatterySaver()` | Abre ahorro de batería | `Settings.ACTION_BATTERY_SAVER_SETTINGS` |
| `openSecuritySettings()` | Abre ajustes de seguridad | `Settings.ACTION_SECURITY_SETTINGS` |
| `openDeveloperSettings()` | Abre opciones de desarrollador | `Settings.ACTION_APPLICATION_DEVELOPMENT_SETTINGS` |
| `openStorageSettings()` | Abre gestión de almacenamiento | `Settings.ACTION_INTERNAL_STORAGE_SETTINGS` |
| `getCacheInfo()` | Info de caché propia | `Context.getCacheDir()` |
| `clearOwnCache()` | Limpia caché propia | `File.delete()` recursive |

---

## 🚀 Desarrollo

### Requisitos previos
- **Node.js** 18+
- **Android SDK** (Android Studio o SDK standalone)
- **Java 21** (Eclipse Adoptium)
- **ADB** configurado

### Instalación

```bash
# Clonar el repositorio
git clone https://github.com/tu-usuario/shieldx.git
cd shieldx

# Instalar dependencias
npm install

# Ejecutar en modo desarrollo (navegador)
npm run dev
```

### Compilar APK de debug

```bash
# Build web + sync + compile Android
npm run build
npx cap sync android
cd android
./gradlew assembleDebug

# Instalar en dispositivo conectado
adb install -r app/build/outputs/apk/debug/app-debug.apk
```

### Compilar APK/Bundle de release

```bash
# Build web
npm run build
npx cap sync android

# Bundle firmado para Google Play (.aab)
cd android
./gradlew bundleRelease
# → android/app/build/outputs/bundle/release/app-release.aab

# APK firmado para distribución directa
./gradlew assembleRelease
# → android/app/build/outputs/apk/release/app-release.apk
```

---

## 📦 Publicar en Google Play

### 1. Preparar la cuenta
1. Crear una cuenta de [Google Play Console](https://play.google.com/console) ($25 una sola vez)
2. Completar el perfil de desarrollador

### 2. Crear la app
1. Ir a **Todas las aplicaciones** → **Crear aplicación**
2. Rellenar:
   - **Nombre**: ShieldX — Seguridad Android
   - **Idioma**: Español
   - **Tipo**: Aplicación
   - **Acceso gratuito/de pago**: Gratis

### 3. Ficha de Play Store

#### Información general
| Campo | Valor |
|-------|-------|
| **Nombre** | ShieldX — Seguridad Android |
| **Descripción breve** | Protege tu Android: antivirus, limpieza, optimización y anti-clonación con datos 100% reales |
| **Categoría** | Herramientas |
| **Etiqueta de contenido** | PEGI 3 / Everyone |

#### Descripción completa
```
🛡️ ShieldX — La app de seguridad Android que NO miente

A diferencia de otras apps de seguridad, ShieldX utiliza APIs nativas reales de Android para proteger tu dispositivo. Sin datos falsos, sin simulaciones — resultados honestos al 100%.

🔍 ANTIVIRUS REAL
• Escanea todas las apps instaladas en tu dispositivo
• Detecta apps de fuentes desconocidas y permisos sospechosos
• Desinstalación directa con un toque

🧹 LIMPIEZA HONESTA
• Análisis real del almacenamiento de tu dispositivo
• Solo limpia lo que realmente puede — sin números inflados
• Guía paso a paso para liberar más espacio

⚡ OPTIMIZACIÓN GENUINA
• Libera RAM matando procesos en segundo plano
• Detecta bloatware preinstalado que consume batería
• Test de velocidad de internet real
• Acceso directo al ahorro de batería del sistema

📱 ANTI-CLONACIÓN
• Verifica la seguridad real de tu dispositivo
• Detecta opciones de desarrollador y USB debug activos
• Comprueba el bloqueo de pantalla y cifrado
• Historial de cambios en la huella del dispositivo

🔐 PERMISOS TRANSPARENTES
ShieldX solo pide los permisos necesarios y explica por qué los necesita. Tu privacidad es lo primero.

Desarrollado con ❤️ para usuarios que quieren seguridad real.
```

### 4. Recursos gráficos

#### Screenshots
Las capturas están en la carpeta `screenshots/`:
- `01_dashboard.jpg` — Panel principal con score 90
- `02_antivirus.jpg` — Antivirus listo para escanear
- `03_limpieza.jpg` — Limpieza de almacenamiento
- `04_anticlonacion.jpg` — Anti-clonación
- `05_antivirus_scanning.jpg` — Antivirus escaneando Chrome
- `06_antivirus_scanning2.jpg` — Escaneo en progreso
- `07_limpieza_resultados.jpg` — Resultados de limpieza (209.3 GB libres, datos reales)

> Google Play requiere mínimo **2 capturas** de entre 320px y 3840px por lado.

#### Icono
- El icono de la app está en `android/app/src/main/res/mipmap-*/ic_launcher.png`
- Google Play requiere un icono de **512x512 px** en PNG

#### Feature Graphic
- Dimensiones: **1024x500 px**
- Se recomienda crear una imagen con el logo de ShieldX y un lema

### 5. Subir el bundle

1. En Google Play Console → **Producción** → **Crear nueva versión**
2. Subir el archivo `app-release.aab`:
   ```
   android/app/build/outputs/bundle/release/app-release.aab
   ```
3. Añadir notas de la versión:
   ```
   v1.0.0 — Lanzamiento inicial
   • Antivirus con escaneo real de apps instaladas
   • Optimización de RAM y detección de bloatware
   • Verificación de seguridad del dispositivo
   • Test de velocidad de internet
   • Limpieza honesta del almacenamiento
   ```
4. Revisar y publicar

### 6. Declaración de permisos

En la sección de **Política de privacidad**, debes justificar cada permiso:

| Permiso | Justificación |
|---------|---------------|
| `INTERNET` | Test de velocidad y verificación de red |
| `ACCESS_NETWORK_STATE` | Detectar tipo de conexión |
| `QUERY_ALL_PACKAGES` | Escanear apps instaladas para detección de amenazas |
| `REQUEST_DELETE_PACKAGES` | Permitir desinstalación de apps peligrosas |
| `READ_EXTERNAL_STORAGE` | Escanear APKs en la carpeta de descargas |
| `KILL_BACKGROUND_PROCESSES` | Optimización real de RAM |

> ⚠️ **QUERY_ALL_PACKAGES** requiere una declaración especial en Google Play. Debes completar el formulario de "Uso amplio de paquetes" explicando que tu app es una herramienta de seguridad.

---

## 🔑 Keystore (Firma)

> ⚠️ **IMPORTANTE**: No subas el keystore a repositorios públicos.

La firma de release se configuró con:

| Campo | Valor |
|-------|-------|
| **Archivo** | `shieldx-release.keystore` |
| **Alias** | `shieldx` |
| **Contraseña** | `ShieldX2025!` |
| **Validez** | 10.000 días (~27 años) |
| **Tipo** | PKCS12 |

Para usar Google Play App Signing (recomendado):
1. Sube el AAB — Google Play firmará con su propia clave
2. Tu keystore se usa como **upload key**
3. Si pierdes el keystore, puedes solicitar un reset a Google

### Añadir keystore a `.gitignore`
```
# Ya incluido
*.keystore
```

---

## 📋 Resumen de archivos de salida

| Archivo | Uso | Ubicación |
|---------|-----|-----------|
| `app-debug.apk` | Testing en dispositivo | `android/app/build/outputs/apk/debug/` |
| `app-release.apk` | Distribución directa (firmado) | `android/app/build/outputs/apk/release/` |
| `app-release.aab` | **Google Play Store** (firmado) | `android/app/build/outputs/bundle/release/` |
| `shieldx-release.keystore` | Clave de firma | Raíz del proyecto |

---

## 📱 Instalar directamente (sin Play Store)

```bash
# Con ADB (dispositivo conectado por USB)
adb install -r android/app/build/outputs/apk/release/app-release.apk

# O transfiere el APK al teléfono y ábrelo
```

---

## 🛠️ Stack Tecnológico

| Tecnología | Versión | Uso |
|------------|---------|-----|
| Vite | 8.x | Build system |
| Capacitor | 7.x | Bridge nativo Android |
| Vanilla JS | ES2022 | Lógica de la app |
| Java | 21 | Plugin nativo Android |
| Android SDK | 35 | Target API |

---

## 👨‍💻 Desarrollador

**Héctor Navarro Barboza**

---

## 📄 Licencia

Todos los derechos reservados © 2025 Héctor Navarro Barboza
