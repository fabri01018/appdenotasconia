/**
 * Portfolio Excerpt — Real-Time Speech-to-Text WebSocket Client (React Native)
 *
 * Streams live 16kHz PCM (`linear16`) audio to Deepgram's Flux v2 endpoint.
 *
 * Key mobile engineering detail:
 *   React Native's `WebSocket` implementation does not support custom HTTP
 *   headers (like `Authorization: Token ...`). Authentication is instead passed
 *   via the `Sec-WebSocket-Protocol` subprotocol array: `['token', apiKey]`.
 */

const DEEPGRAM_WS_URL = 'wss://api.deepgram.com/v2/listen';
const CONNECTION_TIMEOUT_MS = 10_000;

export class DeepgramFluxClient {
  constructor() {
    this.ws = null;
    this.isConnected = false;
    this.isConnecting = false;
    this.listeners = {
      message: [],
      error: [],
      open: [],
      close: [],
      endOfTurn: [],
      eagerEndOfTurn: [],
    };
  }

  on(event, callback) {
    if (this.listeners[event]) {
      this.listeners[event].push(callback);
    }
    return () => this.off(event, callback);
  }

  off(event, callback) {
    if (!this.listeners[event]) return;
    this.listeners[event] = this.listeners[event].filter((cb) => cb !== callback);
  }

  emit(event, payload) {
    (this.listeners[event] || []).forEach((cb) => cb(payload));
  }

  /**
   * Opens an authenticated WebSocket stream to Deepgram Flux.
   * @param {string} apiKey
   * @param {Record<string, string>} options
   * @returns {Promise<void>}
   */
  async connect(apiKey, options = {}) {
    if (this.isConnecting || this.isConnected) return;
    if (!apiKey) {
      throw new Error('Deepgram API key is required.');
    }

    this.isConnecting = true;

    return new Promise((resolve, reject) => {
      const params = new URLSearchParams({
        model: 'flux-general-en',
        encoding: 'linear16',
        sample_rate: '16000',
        ...options,
      });

      const url = `${DEEPGRAM_WS_URL}?${params.toString()}`;

      // Authenticate via Sec-WebSocket-Protocol (RN WebSocket lacks custom headers)
      this.ws = new WebSocket(url, ['token', apiKey]);

      const timeoutId = setTimeout(() => {
        if (this.ws && this.ws.readyState !== 1 /* WebSocket.OPEN */) {
          this.ws.close();
          this.isConnecting = false;
          const err = new Error('WebSocket connection timed out');
          this.emit('error', err);
          reject(err);
        }
      }, CONNECTION_TIMEOUT_MS);

      this.ws.onopen = () => {
        clearTimeout(timeoutId);
        this.isConnected = true;
        this.isConnecting = false;
        this.emit('open');
        resolve();
      };

      this.ws.onmessage = (event) => {
        try {
          const data = JSON.parse(event.data);
          this.handleTurnMessage(data);
        } catch (parseError) {
          this.emit('error', parseError);
        }
      };

      this.ws.onerror = (event) => {
        clearTimeout(timeoutId);
        this.isConnecting = false;
        this.emit('error', event);
        reject(new Error('WebSocket connection error'));
      };

      this.ws.onclose = (event) => {
        clearTimeout(timeoutId);
        this.isConnected = false;
        this.isConnecting = false;
        this.emit('close', { code: event.code, reason: event.reason });
      };
    });
  }

  handleTurnMessage(data) {
    this.emit('message', data);

    if (data.type === 'TurnInfo') {
      if (data.event === 'EndOfTurn') {
        this.emit('endOfTurn', data);
      } else if (data.event === 'EagerEndOfTurn') {
        this.emit('eagerEndOfTurn', data);
      }
    }
  }

  sendAudioChunk(pcmBuffer) {
    if (!this.isConnected || !this.ws || this.ws.readyState !== 1) return;
    this.ws.send(pcmBuffer);
  }

  disconnect() {
    if (this.ws) {
      this.ws.close(1000, 'Client disconnect');
      this.ws = null;
    }
    this.isConnected = false;
    this.isConnecting = false;
  }
}
