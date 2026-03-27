export class AudioService {
    private isRecording = false;
    private timer: any;

    startMockRecording(onSpokenWord: (word: string) => void) {
        if (this.isRecording) return;
        this.isRecording = true;
        
        // Simulating the user occasionally saying something in the background
        this.timer = setInterval(() => {
            const words = ["hello", "hi there", "help me please", "where is the station", "stop it", "leave"];
            const randomPhrase = words[Math.floor(Math.random() * words.length)];
            onSpokenWord(randomPhrase);
        }, 10000);
    }

    stopRecording() {
        this.isRecording = false;
        if(this.timer) clearInterval(this.timer);
    }
}

export const audioService = new AudioService();
