#!/usr/bin/env python3
import json
import os
import sys
import urllib.error
import urllib.request

try:
    import requests
except ImportError:
    requests = None

WAZUH_WEBHOOK_SECRET = os.environ.get("WAZUH_WEBHOOK_SECRET", "change-this-secret-key")
LOG_FILE = "/var/ossec/logs/integrations.log"


def log_msg(message: str) -> None:
    try:
        with open(LOG_FILE, "a", encoding="utf-8") as log_file:
            log_file.write(f"custom-soc: {message}\n")
    except Exception:
        pass


def send_payload(hook_url: str, payload: dict) -> tuple[int, str]:
    body_bytes = json.dumps(payload).encode("utf-8")
    headers = {
        "Content-Type": "application/json",
        "x-wazuh-secret": WAZUH_WEBHOOK_SECRET,
    }

    if requests is not None:
        response = requests.post(hook_url, data=body_bytes, headers=headers, timeout=5)
        response.raise_for_status()
        return response.status_code, response.text[:200]

    req = urllib.request.Request(hook_url, data=body_bytes, headers=headers, method="POST")
    with urllib.request.urlopen(req, timeout=5) as resp:
        resp_body = resp.read().decode("utf-8", errors="replace")[:200]
        return resp.status, resp_body


def main() -> None:
    if len(sys.argv) < 4:
        log_msg(f"Invalid arguments count ({len(sys.argv)}). Expected at least 4.")
        sys.exit(1)

    alert_file_path = sys.argv[1]
    hook_url = sys.argv[3]

    if not hook_url:
        log_msg("Empty hook_url provided in ossec.conf")
        sys.exit(1)

    try:
        with open(alert_file_path, "r", encoding="utf-8") as alert_file:
            alert_data = json.load(alert_file)
    except Exception as exc:
        log_msg(f"Failed reading alert file ({alert_file_path}): {exc}")
        sys.exit(1)

    try:
        status_code, resp_preview = send_payload(hook_url, alert_data)
        log_msg(f"Sent alert to {hook_url} | HTTP {status_code} | Response: {resp_preview}")
    except urllib.error.HTTPError as exc:
        log_msg(f"HTTP error posting to {hook_url}: {exc.code} {exc.reason}")
        sys.exit(1)
    except Exception as exc:
        log_msg(f"Failed posting to {hook_url}: {exc}")
        sys.exit(1)


if __name__ == "__main__":
    main()