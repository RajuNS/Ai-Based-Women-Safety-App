import os
from twilio.rest import Client
from dotenv import load_dotenv

load_dotenv()

# Twilio Configuration
TWILIO_ACCOUNT_SID = os.getenv('TWILIO_ACCOUNT_SID', '')
TWILIO_AUTH_TOKEN = os.getenv('TWILIO_AUTH_TOKEN', '')
TWILIO_PHONE_NUMBER = os.getenv('TWILIO_PHONE_NUMBER', '')

client = None
if TWILIO_ACCOUNT_SID and TWILIO_AUTH_TOKEN:
    try:
        client = Client(TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN)
    except Exception as e:
        print(f"Failed to initialize Twilio client: {e}")

def send_sms_alert(to_number: str, message: str) -> bool:
    """Sends a real SMS using Twilio."""
    if not client or not TWILIO_PHONE_NUMBER:
        print(f"⚠️ TWILIO NOT CONFIGURED. Would have sent SMS to {to_number}: '{message}'")
        return False
        
    try:
        msg = client.messages.create(
            body=message,
            from_=TWILIO_PHONE_NUMBER,
            to=to_number
        )
        print(f"✅ SMS sent to {to_number}. SID: {msg.sid}")
        return True
    except Exception as e:
        print(f"❌ TWILIO SMS ERROR for {to_number}: {str(e)}")
        return False

def make_voice_call(to_number: str, twiml_message: str) -> bool:
    """Makes a real voice call using Twilio."""
    if not client or not TWILIO_PHONE_NUMBER:
        print(f"⚠️ TWILIO NOT CONFIGURED. Would have called {to_number} with message: '{twiml_message}'")
        return False
        
    try:
        print(f"📡 Attempting Twilio Call to {to_number} from {TWILIO_PHONE_NUMBER}...")
        call = client.calls.create(
            twiml=f'<Response><Say voice="alice">{twiml_message}</Say></Response>',
            to=to_number,
            from_=TWILIO_PHONE_NUMBER
        )
        print(f"✅ Call initiated to {to_number}. SID: {call.sid}")
        return True
    except Exception as e:
        print(f"❌ TWILIO CALL ERROR for {to_number}: {str(e)}")
        # If it's a trial account error, explain it
        if "unverified" in str(e).lower():
            print("💡 TIP: Twilio Trial Accounts can only call verified numbers. Verify +91... in your Twilio Console.")
        return False
