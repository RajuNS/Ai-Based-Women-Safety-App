import math

class ThreatAnomalyModel:
    def __init__(self, movement_threshold=20.0):
        # 9.8 is resting gravity. 20.0 represents a significant jolt or run/fall.
        self.movement_threshold = movement_threshold
        self.panic_keywords = ["help", "stop", "please", "somebody", "no", "leave me alone", "get off"]
        
    def evaluate_motion(self, x: float, y: float, z: float) -> float:
        """ Returns a threat score from 0.0 to 1.0 based on sudden accelerometer spike. """
        magnitude = math.sqrt(x**2 + y**2 + z**2)
        if magnitude > self.movement_threshold:
            return min(1.0, (magnitude - self.movement_threshold) / 15.0)
        return 0.0
        
    def evaluate_audio_nlp(self, text: str) -> float:
        """ Returns a threat score from 0.0 to 1.0 based on keyword frequency. """
        text_lower = text.lower()
        score = 0.0
        for keyword in self.panic_keywords:
            # We add 0.5 per keyword matched. Two distinct keywords -> 1.0 score.
            if keyword in text_lower:
                score += 0.5 
        return min(1.0, score)

    def calculate_overall_threat(self, motion_score: float, nlp_score: float) -> float:
        """ 
        Synthesizes both scores.
        NLP is heavily weighted as it is explicit.
        """
        combined = (nlp_score * 0.8) + (motion_score * 0.4)
        return min(1.0, combined)

# Singleton instance
anomaly_model = ThreatAnomalyModel()
