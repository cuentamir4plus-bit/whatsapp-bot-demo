# WhatsApp Bot Demo

Chatbot de WhatsApp sin IA, con respuestas guiadas por árbol de decisiones configurable mediante `flows.json`. Usa Meta Cloud API. Sin base de datos, sin costo.

---

## Requisitos previos

- Node.js 20+
- Docker y Docker Compose
- Cuenta de Meta Developer ([developers.facebook.com](https://developers.facebook.com))
- Número de WhatsApp Business o de prueba (gratis)
- Ngrok (para pruebas locales) o Cloudflare Tunnel (para producción)

---

## Configuración de Meta Cloud API

### 1. Crear app en Meta Developer

1. Ir a [developers.facebook.com/apps](https://developers.facebook.com/apps)
2. Crear app → Tipo: **Business**
3. Agregar producto **WhatsApp** → **Get started**
4. Ir a **API Setup** > **Quickstart**

### 2. Obtener credenciales

| Variable | Dónde obtenerla |
|---|---|
| `WHATSAPP_TOKEN` | En **API Setup**, botón **Generate Token** (token permanente — guardalo, no se muestra de nuevo) |
| `PHONE_NUMBER_ID` | En **API Setup**, campo **Phone number ID** |
| `VERIFY_TOKEN` | Cualquier string que inventes (ej: `mi-token-secreto-123`) |

### 3. Número de teléfono

En **API Setup** te asignan un número de teléfono de prueba para desarrollo gratuito. Los mensajes se envían desde ese número.

---

## Instalación y ejecución

### Local (sin Docker)

```bash
git clone <tu-repo-url>
cd whatsapp-bot-demo
cp .env.example .env
# Editar .env con las credenciales de Meta
npm install
npm start
```

### Con Docker Compose (recomendado)

```bash
git clone <tu-repo-url>
cd whatsapp-bot-demo
cp .env.example .env
# Editar .env con las credenciales de Meta
docker compose up -d
```

El servidor arranca en el puerto configurado en `PORT` (default: 3000).

---

## Exponer el servidor a internet

Meta necesita una URL pública HTTPS para el webhook.

### Opción 1: Ngrok (pruebas locales)

```bash
ngrok http 3000
```

Te da una URL como `https://abc123.ngrok.io`. Usala como **Callback URL**.

### Opción 2: Cloudflare Tunnel (producción)

```bash
cloudflared tunnel run whatsapp-bot
```

O si ya tenés un tunnel configurado que apunte a `localhost:3000`, usá la URL de Cloudflare.

---

## Configurar el webhook en Meta Developer Console

1. En tu app de Meta, ir a **WhatsApp** > **Configuration**
2. En **Webhook**, click **Edit** y completar:
   - **Callback URL**: `https://tu-dominio.ngrok.io/webhook` (o tu URL de Cloudflare)
   - **Verify Token**: El mismo string que pusiste en `VERIFY_TOKEN` del `.env`
3. Click **Verify and Save**
4. Una vez verificado, abajo en **Webhook fields**, suscribirse a **messages**

---

## Cómo editar el comportamiento del bot

Editá `flows.json` en el servidor. Los cambios se reflejan al instante sin reiniciar el contenedor (gracias al volumen montado en Docker).

### Estructura

```json
{
  "start": {
    "message": "Menú principal",
    "options": {
      "1": "precios",
      "2": "soporte"
    }
  },
  "precios": {
    "message": "Precios aquí",
    "options": {
      "0": "start"
    }
  },
  "soporte": {
    "message": "Info de soporte"
  }
}
```

### Reglas

- El nodo de entrada SIEMPRE se llama `"start"`
- Cada nodo tiene `message` (string, soporta `\n`) y `options` (opcional)
- Si el usuario escribe algo no reconocido, reenvía el mensaje del nodo actual
- Si un nodo no tiene `options`, es terminal → cualquier input reinicia al nodo `"start"`
- Las opciones se comparan case-insensitive

---

## Probar el bot

1. Enviar un mensaje al número de WhatsApp configurado desde tu celular
2. Ver los logs con: `docker compose logs -f`
3. Según las opciones del menú, elegir un número para navegar

---

## Archivos

| Archivo | Función |
|---|---|
| `index.js` | Servidor Express con webhook y envío de mensajes |
| `flows.json` | Árbol de decisiones (único archivo que edita el cliente) |
| `sessions.js` | Mapa en memoria de sesiones de usuarios (se reinicia al reiniciar) |
| `Dockerfile` | Imagen Docker para Node 20 Alpine |
| `docker-compose.yml` | Orquestación del contenedor con volumen para flows.json |
| `.env.example` | Template de variables de entorno |
