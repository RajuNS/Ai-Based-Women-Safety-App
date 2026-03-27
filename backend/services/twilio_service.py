import os
from twilio.rest import Client
from dotenv import load_dotenv

load_dotenv()

class TwilioService:
    def __init__(self):
        self.account_sid = os.getenv('TWILIO_ACCOUNT_SID')
        self.auth_token = os.getenv('TWILIO_AUTH_TOKEN')
        self.from_number = os.getenv('TWILIO_PHONE_NUMBER')
        
        self.client = None
        if self.account_sid and self.auth_token:
            try:
                self.client = Client(self.account_sid, self.auth_token)
                print("[TWILIO] Successfully initialized client")
            except Exception as e:
                print(f"[TWILIO ERROR] Initialization failed: {e}")
        else:
            print("[TWILIO WARNING] Missing credentials in .env. Using mock mode.")

    def trigger_sos_call(self, to_number: str, message: str = "Emergency alert from Virtual Guardian. Immediate assistance required."):
        if not self.client:
            print(f"[TWILIO MOCK] 🚨 Initiating EMERGENCY CALL to {to_number}")
            return False
            
        try:
            twiml = f"<Response><Say>{message}</Say></Response>"
            call = self.client.calls.create(
                twiml=twiml,
                to=to_number,
                from_=self.from_number
            )
            print(f"[TWILIO] 📞 Call initiated to {to_number}. SID: {call.sid}")
            return True
        except Exception as e:
            print(f"[TWILIO ERROR] Call failed: {e}")
            self.trigger_sos_call_mock(to_number)
            return False
            
    def trigger_sos_call_mock(self, to_number: str):
        print(f"[TWILIO MOCK FALLBACK] 🚨 Initiating EMERGENCY CALL to {to_number}")
        return True

    def send_sos_sms(self, to_number: str, message: str):
        if not self.client:
            print(f"[TWILIO MOCK] 📱 Sending SMS to {to_number}: {message}")
            return False
            
        try:
            sms = self.client.messages.create(
                body=message,
                to=to_number,
                from_=self.from_number
            )
            print(f"[TWILIO] 📱 SMS sent to {to_number}. SID: {sms.sid}")
            return True
        except Exception as e:
            print(f"[TWILIO ERROR] SMS failed: {e}")
            self.send_sos_sms_mock(to_number, message)
            return False
            
    def send_sos_sms_mock(self, to_number: str, message: str):
        print(f"[TWILIO MOCK FALLBACK] 📱 Sending SMS to {to_number}: {message}")
        return True

twilio_service = TwilioService()
