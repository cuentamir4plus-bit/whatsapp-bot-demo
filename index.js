require('dotenv').config();
const express = require('express');
const axios = require('axios');
const fs = require('fs');
const path = require('path');
const sessions = require('./sessions');

const app = express();
app.use(express.json());

// ── Helpers ───────────────────────────────────────────────────────────

function log(msg) {
  console.log(`[${new Date().toISOString()}] ${msg}`);
}

function loadFlows() {
  try {
    const raw = fs.readFileSync(path.join(__dirname, 'flows.json'), 'utf-8');
    return JSON.parse(raw);
  } catch (err) {
    log('Error loading flows.json: ' + err.message);
    return null;
  }
}

async function sendMessage(to, text) {
  try {
    await axios.post(
      `https://graph.facebook.com/v19.0/${process.env.PHONE_NUMBER_ID}/messages`,
      {
        messaging_product: 'whatsapp',
        to,
        type: 'text',
        text: { body: text },
      },
      {
        headers: {
          Authorization: `Bearer ${process.env.WHATSAPP_TOKEN}`,
          'Content-Type': 'application/json',
        },
      }
    );
  } catch (err) {
    log(`Error sending message to ${to}: ${err.response?.data?.error?.message || err.message}`);
  }
}

// ── Webhook Verification (GET) ───────────────────────────────────────

app.get('/webhook', (req, res) => {
  const mode = req.query['hub.mode'];
  const token = req.query['hub.verify_token'];
  const challenge = req.query['hub.challenge'];

  if (mode === 'subscribe' && token === process.env.VERIFY_TOKEN) {
    log('Webhook verified successfully');
    return res.status(200).send(challenge);
  }

  log('Webhook verification failed');
  res.sendStatus(403);
});

// ── Webhook Message Handler (POST) ───────────────────────────────────

app.post('/webhook', async (req, res) => {
  // Meta requires 200 response always, even on errors
  try {
    const entry = req.body?.entry;
    if (!entry || !Array.isArray(entry) || entry.length === 0) {
      return res.sendStatus(200);
    }

    const changes = entry[0]?.changes;
    if (!changes || !Array.isArray(changes) || changes.length === 0) {
      return res.sendStatus(200);
    }

    const messages = changes[0]?.value?.messages;
    if (!messages || !Array.isArray(messages) || messages.length === 0) {
      return res.sendStatus(200);
    }

    const msg = messages[0];
    if (msg.type !== 'text') {
      return res.sendStatus(200);
    }

    const from = msg.from;
    const text = (msg.text?.body || '').trim();
    if (!text) {
      return res.sendStatus(200);
    }

    // Load flows fresh on every request
    const flows = loadFlows();
    if (!flows || !flows.start) {
      log('flows.json missing or invalid');
      return res.sendStatus(200);
    }

    // Get or initialize user session
    if (!sessions.has(from)) {
      sessions.set(from, 'start');
    }
    const currentNodeId = sessions.get(from);
    const currentNode = flows[currentNodeId];

    if (!currentNode) {
      // Node not found, reset to start
      sessions.set(from, 'start');
      await sendMessage(from, flows.start.message);
      return res.sendStatus(200);
    }

    const hasOptions = currentNode.options && Object.keys(currentNode.options).length > 0;

    if (!hasOptions) {
      // Terminal node — reset to start
      sessions.set(from, 'start');
      await sendMessage(from, flows.start.message);
      return res.sendStatus(200);
    }

    // Check if user input matches any option
    let matched = false;
    for (const [key, targetNodeId] of Object.entries(currentNode.options)) {
      if (key.trim().toLowerCase() === text.toLowerCase()) {
        matched = true;
        sessions.set(from, targetNodeId);
        const targetNode = flows[targetNodeId];
        if (targetNode) {
          await sendMessage(from, targetNode.message);
        } else {
          // Target node not found, reset
          sessions.set(from, 'start');
          await sendMessage(from, flows.start.message);
        }
        break;
      }
    }

    if (!matched) {
      // No match — re-send current node message
      await sendMessage(from, currentNode.message);
    }
  } catch (err) {
    log('Unhandled error in POST /webhook: ' + err.message);
  }

  res.sendStatus(200);
});

// ── Health check ─────────────────────────────────────────────────────

app.get('/health', (_req, res) => {
  res.json({ status: 'ok', uptime: process.uptime() });
});

// ── Start ────────────────────────────────────────────────────────────

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  log(`WhatsApp Bot Demo running on port ${PORT}`);
  log(`WHATSAPP_TOKEN set: ${!!process.env.WHATSAPP_TOKEN}`);
  log(`PHONE_NUMBER_ID set: ${!!process.env.PHONE_NUMBER_ID}`);
  log(`VERIFY_TOKEN set: ${!!process.env.VERIFY_TOKEN}`);
});
