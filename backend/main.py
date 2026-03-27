from fastapi import FastAPI, HTTPException, Depends, Request
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from typing import List, Optional, Dict
from datetime import datetime
import uvicorn
import uuid
import math
import os
import urllib.request
import urllib.parse
import json
import firebase_admin
from firebase_admin import credentials, auth
from twilio_service import send_sms_alert, make_voice_call

# ─── Firebase Initialization ──────────────────────────────────────────
if os.path.exists("firebase-credentials.json"):
    cred = credentials.Certificate("firebase-credentials.json")
    firebase_admin.initialize_app(cred)
    print("✅ Firebase Admin initialized.")
else:
    print("⚠️ WARNING: firebase-credentials.json not found! Backend is running in MOCK AUTH MODE.")

def get_current_user(request: Request):
    # If Firebase Admin credentials are not present, run in mock mode for local dev.
    # In that case, we should not require an Authorization header.
    firebase_enabled = os.path.exists("firebase-credentials.json")
    if not firebase_enabled:
        return {"uid": "mock-user-123", "name": "Mock User"}

    auth_header = request.headers.get("Authorization")
    if not auth_header or not auth_header.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Unauthorized: No Bearer Token")
    token = auth_header.split(" ", 1)[1]

    try:
        return auth.verify_id_token(token)
    except Exception as e:
        raise HTTPException(status_code=401, detail=f"Invalid token: {e}")

# ─── ML Threat Detection Engine ──────────────────────────────────────
class ThreatEngine:
    PANIC_KEYWORDS = {
        "help": 0.6, "stop": 0.5, "please": 0.3, "somebody": 0.5,
        "no": 0.2, "leave me alone": 0.8, "get off": 0.7,
        "save me": 0.9, "let go": 0.6, "don't touch": 0.8,
        "bachao": 0.9, "police": 0.7, "fire": 0.4,
        "assault": 0.9, "attack": 0.8, "scream": 0.5
    }
    MOTION_THRESHOLD = 20.0
    THREAT_CRITICAL = 0.70

    def evaluate_motion(self, x: float, y: float, z: float) -> dict:
        magnitude = math.sqrt(x**2 + y**2 + z**2)
        if magnitude > self.MOTION_THRESHOLD:
            score = min(1.0, (magnitude - self.MOTION_THRESHOLD) / 15.0)
            pattern = "violent_shake" if magnitude > 35 else "sudden_jolt" if magnitude > 25 else "unusual_motion"
            return {"score": score, "magnitude": round(magnitude, 2), "pattern": pattern}
        return {"score": 0.0, "magnitude": round(magnitude, 2), "pattern": "normal"}

    def evaluate_audio(self, text: str) -> dict:
        text_lower = text.lower()
        matched = [k for k in self.PANIC_KEYWORDS if k in text_lower]
        score = sum(self.PANIC_KEYWORDS[k] for k in matched)
        return {"score": min(1.0, score), "keywords_detected": matched, "keyword_count": len(matched)}

    def calculate_threat(self, motion_score: float, nlp_score: float) -> dict:
        combined = (nlp_score * 0.7) + (motion_score * 0.5)
        if nlp_score >= 0.5:
            combined = max(combined, 0.85)
        
        final_score = min(1.0, combined)
        level = "CRITICAL" if final_score >= 0.8 else "HIGH" if final_score >= 0.5 else "MEDIUM" if final_score >= 0.3 else "LOW"
        return {"score": round(final_score, 3), "level": level, "is_critical": final_score >= self.THREAT_CRITICAL}

engine = ThreatEngine()

# ─── Simple File-Based Persistence ────────────────────────────────────
DATA_FILE = os.path.join(os.path.abspath(os.path.dirname(__file__)), "db.json")

def load_db():
    if os.path.exists(DATA_FILE):
        try:
            with open(DATA_FILE, "r") as f:
                return json.load(f)
        except:
            pass
    return {"contacts": {}, "alerts": {}, "evidence": {}}

def save_db(db):
    try:
        with open(DATA_FILE, "w") as f:
            json.dump(db, f, indent=2)
    except Exception as e:
        print(f"❌ Error saving DB: {e}")

# Initial load
_db = load_db()
contacts_db = _db.get("contacts", {})
alerts_db = _db.get("alerts", {})
evidence_db = _db.get("evidence", {})

def sync_db():
    save_db({"contacts": contacts_db, "alerts": alerts_db, "evidence": evidence_db})

# ─── Pydantic Models ────────────────────────────────────────────────
class SensorPayload(BaseModel):
    x: float; y: float; z: float
    timestamp: float; audio_text: str = ""
    latitude: Optional[float] = None; longitude: Optional[float] = None

class SOSRequest(BaseModel):
    latitude: float; longitude: float
    trigger_type: str = "manual"; threat_score: float = 1.0; audio_text: str = ""

class ContactCreate(BaseModel):
    name: str; phone: str; relationship: str = "Other"; is_primary: bool = False

class EvidenceRecord(BaseModel):
    type: str; data: str; latitude: Optional[float] = None; longitude: Optional[float] = None

class RouteRequest(BaseModel):
    start_location: str
    end_location: str

# ─── FastAPI App ─────────────────────────────────────────────────────
app = FastAPI(title="Virtual Guardian API", version="2.0.0")

app.add_middleware(
    CORSMiddleware, allow_origins=["*"], allow_credentials=True, allow_methods=["*"], allow_headers=["*"]
)

@app.get("/")
def health():
    return {"status": "operational", "timestamp": datetime.now().isoformat()}

# ─── Threat Evaluation ──────────────────────────────────────────────
@app.post("/api/threat-eval")
def evaluate_threat(payload: SensorPayload, user: dict = Depends(get_current_user)):
    uid = user["uid"]
    motion_result = engine.evaluate_motion(payload.x, payload.y, payload.z)
    nlp_result = engine.evaluate_audio(payload.audio_text) if payload.audio_text else {"score": 0.0, "keywords_detected": [], "keyword_count": 0}
    threat_result = engine.calculate_threat(motion_result["score"], nlp_result["score"])

    response = {"status": "success", "analysis": {"motion": motion_result, "voice": nlp_result, "threat": threat_result}}

    if threat_result["is_critical"]:
        alert_record = {
            "id": str(uuid.uuid4()), "timestamp": datetime.now().isoformat(),
            "threat_score": threat_result["score"], "threat_level": threat_result["level"],
            "keywords": nlp_result["keywords_detected"], "latitude": payload.latitude, "longitude": payload.longitude
        }
        alerts_db.setdefault(uid, []).append(alert_record)
        response.update({"alert_triggered": True, "alert_id": alert_record["id"]})

        location_url = f"https://maps.google.com/?q={payload.latitude},{payload.longitude}" if payload.latitude else "Location unavailable"
        sms_body = f"EMERGENCY! {user.get('name', 'Virtual Guardian User')} is in danger ({threat_result['level']} threat). Location: {location_url}"
        voice_body = f"Emergency alert from Virtual Guardian user {user.get('name', '')}. A critical safety threat has been detected. Please check their location."

        for contact in contacts_db.get(uid, []):
            send_sms_alert(contact['phone'], sms_body)
            if contact.get("is_primary"): make_voice_call(contact['phone'], voice_body)
        
        sync_db()

    return response

# ─── Manual SOS Trigger ─────────────────────────────────────────────
@app.post("/api/sos/trigger")
def trigger_sos(request: SOSRequest, user: dict = Depends(get_current_user)):
    uid = user["uid"]
    alert_record = {
        "id": str(uuid.uuid4()), "timestamp": datetime.now().isoformat(),
        "threat_score": request.threat_score, "threat_level": "CRITICAL",
        "latitude": request.latitude, "longitude": request.longitude, "contacts_notified": []
    }

    location_url = f"https://maps.google.com/?q={request.latitude},{request.longitude}" if request.latitude else "Location unavailable"
    sms_body = f"EMERGENCY SOS Triggered by {user.get('name', 'Virtual Guardian User')}! Location: {location_url}"
    voice_body = f"Emergency SOS button pressed by Virtual Guardian user {user.get('name', '')}. Please check their location immediately."

    for contact in contacts_db.get(uid, []):
        send_sms_alert(contact['phone'], sms_body)
        if contact.get("is_primary"): make_voice_call(contact['phone'], voice_body)
        alert_record["contacts_notified"].append(contact["name"])

    alerts_db.setdefault(uid, []).append(alert_record)
    sync_db()
    return {"status": "sos_triggered", "contacts_notified": len(alert_record["contacts_notified"])}

# ─── Contacts CRUD ──────────────────────────────────────────────────
@app.get("/api/contacts")
def list_contacts(user: dict = Depends(get_current_user)):
    return {"contacts": contacts_db.get(user["uid"], []), "count": len(contacts_db.get(user["uid"], []))}

@app.post("/api/contacts")
def add_contact(contact: ContactCreate, user: dict = Depends(get_current_user)):
    uid = user["uid"]
    new_contact = {
        "id": str(uuid.uuid4()), "name": contact.name, "phone": contact.phone,
        "relationship": contact.relationship, "is_primary": contact.is_primary, "added_at": datetime.now().isoformat()
    }
    contacts_db.setdefault(uid, []).append(new_contact)
    sync_db()
    return {"status": "created", "contact": new_contact}

@app.delete("/api/contacts/{contact_id}")
def delete_contact(contact_id: str, user: dict = Depends(get_current_user)):
    uid = user["uid"]
    if uid in contacts_db:
        contacts_db[uid] = [c for c in contacts_db[uid] if c["id"] != contact_id]
        sync_db()
    return {"status": "deleted"}

# ─── Alert History ──────────────────────────────────────────────────
@app.get("/api/alerts")
def list_alerts(user: dict = Depends(get_current_user)):
    user_alerts = alerts_db.get(user["uid"], [])
    return {"alerts": sorted(user_alerts, key=lambda a: a["timestamp"], reverse=True), "count": len(user_alerts)}

# ─── Safe Routes ────────────────────────────────────────────────────
def geocode_safely(city: str):
    url = "https://nominatim.openstreetmap.org/search?q=" + urllib.parse.quote(city) + "&format=json&limit=1"
    req = urllib.request.Request(url, headers={'User-Agent': 'VirtualGuardianApp/1.0'})
    try:
        with urllib.request.urlopen(req, timeout=3) as response:
            data = json.loads(response.read().decode())
            if data:
                return float(data[0]["lat"]), float(data[0]["lon"])
    except Exception:
        pass
    return None

def get_realistic_route_info(start: str, end: str):
    def haversine(lat1, lon1, lat2, lon2):
        R = 6371 # Earth radius in km
        dLat = math.radians(lat2 - lat1)
        dLon = math.radians(lon2 - lon1)
        a = math.sin(dLat/2)**2 + math.cos(math.radians(lat1)) * math.cos(math.radians(lat2)) * math.sin(dLon/2)**2
        return R * 2 * math.asin(math.sqrt(a))

    coords1 = geocode_safely(start)
    coords2 = geocode_safely(end)
    
    if coords1 and coords2:
        dist = haversine(coords1[0], coords1[1], coords2[0], coords2[1])
        driving_dist = dist * 1.3 # Route factor (curves, roads)
        time_min = (driving_dist / 60.0) * 60 # 60 km/h avg speed
        return max(1.0, driving_dist), max(5.0, time_min)
        
    fallback_dist = (len(start) + len(end)) * 15.0
    return fallback_dist, (fallback_dist / 40.0) * 60

@app.post("/api/safe-routes")
def get_safe_routes(request: RouteRequest, user: dict = Depends(get_current_user)):
    start = request.start_location.title()
    end = request.end_location.title()
    
    # We will use this to pass coords to frontend
    coords1 = geocode_safely(start)
    coords2 = geocode_safely(end)
    
    base_dist, base_time = get_realistic_route_info(start, end)
    
    mock_routes = [
        {
            "id": "1", "name": f"Main Highway via {start}", 
            "safety_score": 92, "distance_km": round(base_dist, 1), 
            "estimated_time_min": round(base_time), 
            "features": ['street_lights', 'cctv_cameras', 'police_station_nearby'], 
            "crowd_density": 'high'
        },
        {
            "id": "2", "name": f"Commercial Route to {end}", 
            "safety_score": 85, "distance_km": round(base_dist * 1.05, 1), 
            "estimated_time_min": round(base_time * 1.1), 
            "features": ['shops_open', 'busy_area', 'street_lights'], 
            "crowd_density": 'medium'
        },
        {
            "id": "3", "name": f"Scenic Shortcut", 
            "safety_score": 58, "distance_km": round(base_dist * 0.9, 1), 
            "estimated_time_min": round(base_time * 0.85), 
            "features": ['residential_area', 'partial_lighting'], 
            "crowd_density": 'low'
        }
    ]
    return {
        "status": "success", 
        "routes": mock_routes, 
        "start_coords": {"lat": coords1[0], "lng": coords1[1]} if coords1 else None,
        "end_coords": {"lat": coords2[0], "lng": coords2[1]} if coords2 else None
    }

# ─── Evidence Collection ────────────────────────────────────────────
@app.post("/api/evidence")
def store_evidence(evidence: EvidenceRecord, user: dict = Depends(get_current_user)):
    uid = user["uid"]
    record = {
        "id": str(uuid.uuid4()), "type": evidence.type, "data": evidence.data[:500],
        "latitude": evidence.latitude, "longitude": evidence.longitude, "timestamp": datetime.now().isoformat()
    }
    evidence_db.setdefault(uid, []).append(record)
    sync_db()
    return {"status": "stored", "record_id": record["id"]}

# ─── Basic Stats ───
@app.get("/api/health")
def health_check():
    return {"status": "operational", "timestamp": datetime.now().isoformat()}

@app.get("/api/stats")
def get_stats(user: dict = Depends(get_current_user)):
    uid = user["uid"]
    return {"active_alerts": len(alerts_db.get(uid, [])), "contacts": len(contacts_db.get(uid, [])), "evidence_files": len(evidence_db.get(uid, []))}

if __name__ == "__main__":
    uvicorn.run("main:app", host="0.0.0.0", port=8000, reload=True)
