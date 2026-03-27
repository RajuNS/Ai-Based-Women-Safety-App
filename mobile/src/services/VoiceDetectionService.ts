/**
 * VoiceDetectionService
 * Uses the Web Speech API (SpeechRecognition) to continuously listen
 * to the user's microphone and detect panic keywords in real-time.
 * When keywords are detected, the callback fires with the transcript.
 */

type VoiceCallback = (transcript: string, keywords: string[]) => void;

const PANIC_KEYWORDS = [
  "help", "stop", "save", "please", "somebody", "no",
  "leave me alone", "get off", "bachao", "police",
  "fire", "assault", "attack", "don't touch", "let go",
  "save me", "help me", "scream"
];

class VoiceDetectionService {
  private recognition: any = null;
  private isListening = false;
  private onKeywordDetected: VoiceCallback | null = null;
  private onTranscript: ((text: string) => void) | null = null;
  private restartTimeout: any = null;

  isSupported(): boolean {
    if (typeof window === 'undefined') return false;
    return !!(window as any).SpeechRecognition || !!(window as any).webkitSpeechRecognition;
  }

  start(onKeyword: VoiceCallback, onLiveTranscript?: (text: string) => void) {
    if (!this.isSupported()) {
      console.warn('[VoiceDetection] Web Speech API not supported in this browser.');
      return false;
    }

    if (this.isListening) return true;

    const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    this.recognition = new SpeechRecognition();
    this.recognition.continuous = true;
    this.recognition.interimResults = true;
    this.recognition.lang = 'en-US';
    this.recognition.maxAlternatives = 1;

    this.onKeywordDetected = onKeyword;
    this.onTranscript = onLiveTranscript || null;

    this.recognition.onresult = (event: any) => {
      let finalTranscript = '';
      let interimTranscript = '';

      for (let i = event.resultIndex; i < event.results.length; i++) {
        const transcript = event.results[i][0].transcript;
        if (event.results[i].isFinal) {
          finalTranscript += transcript;
        } else {
          interimTranscript += transcript;
        }
      }

      // Show live text to user
      const liveText = finalTranscript || interimTranscript;
      if (this.onTranscript && liveText) {
        this.onTranscript(liveText.trim());
      }

      // Check final transcript for panic keywords
      if (finalTranscript) {
        const lower = finalTranscript.toLowerCase();
        const detected = PANIC_KEYWORDS.filter(kw => lower.includes(kw));
        if (detected.length > 0 && this.onKeywordDetected) {
          this.onKeywordDetected(finalTranscript.trim(), detected);
        }
      }
    };

    this.recognition.onerror = (event: any) => {
      console.log('[VoiceDetection] Error:', event.error);
      // Auto-restart on common errors (not on 'not-allowed' which means permission denied)
      if (event.error !== 'not-allowed' && event.error !== 'service-not-allowed') {
        this.scheduleRestart();
      }
    };

    this.recognition.onend = () => {
      // Auto-restart if we're supposed to still be listening
      if (this.isListening) {
        this.scheduleRestart();
      }
    };

    try {
      this.recognition.start();
      this.isListening = true;
      console.log('[VoiceDetection] 🎤 Microphone listening started');
      return true;
    } catch (e) {
      console.error('[VoiceDetection] Failed to start:', e);
      return false;
    }
  }

  private scheduleRestart() {
    if (this.restartTimeout) clearTimeout(this.restartTimeout);
    this.restartTimeout = setTimeout(() => {
      if (this.isListening && this.recognition) {
        try {
          this.recognition.start();
        } catch (e) {
          // Already started or other issue
        }
      }
    }, 500);
  }

  stop() {
    this.isListening = false;
    if (this.restartTimeout) clearTimeout(this.restartTimeout);
    if (this.recognition) {
      try {
        this.recognition.stop();
      } catch (e) {}
      this.recognition = null;
    }
    this.onKeywordDetected = null;
    this.onTranscript = null;
    console.log('[VoiceDetection] 🔇 Microphone stopped');
  }

  getIsListening(): boolean {
    return this.isListening;
  }
}

export const voiceDetectionService = new VoiceDetectionService();
